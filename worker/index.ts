interface ScheduledController { scheduledTime: number; cron: string }
interface ExecutionContext { waitUntil(promise: Promise<unknown>): void }

export interface Env {
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  SUPABASE_SERVICE_ROLE_KEY: string
  APP_ENCRYPTION_KEY: string
  APP_ALLOWED_ORIGINS?: string
  APP_PUBLIC_URL?: string
}

const allowedProviders = new Set(['meta', 'supabase_tenant', 'ai_gemini', 'ai_openai_compatible', 'email'])
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
})
const fail = (message: string, status = 400) => json({ error: message }, status)

function cors(request: Request, env: Env, response: Response) {
  const origin = request.headers.get('Origin') || ''
  const allowed = (env.APP_ALLOWED_ORIGINS || '').split(',').map(v => v.trim()).filter(Boolean)
  const headers = new Headers(response.headers)
  if (allowed.includes(origin)) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Vary', 'Origin')
    headers.set('Access-Control-Allow-Credentials', 'true')
  }
  headers.set('Access-Control-Allow-Headers', 'authorization, content-type, apikey')
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  return new Response(response.body, { status: response.status, headers })
}

async function supabaseFetch(env: Env, path: string, init: RequestInit = {}) {
  const base = env.SUPABASE_URL.replace(/\/$/, '')
  const headers = new Headers(init.headers)
  headers.set('apikey', env.SUPABASE_SERVICE_ROLE_KEY)
  headers.set('Authorization', `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`)
  headers.set('Content-Type', 'application/json')
  return fetch(`${base}/rest/v1/${path}`, { ...init, headers })
}

async function authenticate(request: Request, env: Env) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const response = await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` }
  })
  if (!response.ok) return null
  return await response.json() as { id: string; email?: string }
}

async function isWorkspaceAdmin(env: Env, workspaceId: string, userId: string) {
  const query = `workspace_members?select=role&workspace_id=eq.${encodeURIComponent(workspaceId)}&user_id=eq.${encodeURIComponent(userId)}&limit=1`
  const response = await supabaseFetch(env, query)
  if (!response.ok) return false
  const rows = await response.json() as Array<{ role: string }>
  return rows.some(row => row.role === 'owner' || row.role === 'admin')
}


async function isWorkspaceEditor(env: Env, workspaceId: string, userId: string) {
  const query = `workspace_members?select=role&workspace_id=eq.${encodeURIComponent(workspaceId)}&user_id=eq.${encodeURIComponent(userId)}&limit=1`
  const response = await supabaseFetch(env, query)
  if (!response.ok) return false
  const rows = await response.json() as Array<{ role: string }>
  return rows.some(row => ['owner', 'admin', 'editor'].includes(row.role))
}

function decodeKey(value: string) {
  const normalized = value.trim()
  const bytes = /^[0-9a-f]{64}$/i.test(normalized)
    ? new Uint8Array(normalized.match(/.{2}/g)!.map(x => parseInt(x, 16)))
    : Uint8Array.from(atob(normalized), c => c.charCodeAt(0))
  if (bytes.length !== 32) throw new Error('APP_ENCRYPTION_KEY must decode to exactly 32 bytes.')
  return bytes
}
const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
async function encryptSecret(env: Env, value: unknown) {
  const key = await crypto.subtle.importKey('raw', decodeKey(env.APP_ENCRYPTION_KEY), 'AES-GCM', false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoded = new TextEncoder().encode(JSON.stringify(value))
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded)
  return { ciphertext: toBase64(new Uint8Array(cipher)), iv: toBase64(iv), version: 1 }
}


async function decryptSecret(env: Env, ciphertext: string, iv: string) {
  const key = await crypto.subtle.importKey('raw', decodeKey(env.APP_ENCRYPTION_KEY), 'AES-GCM', false, ['decrypt'])
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Uint8Array.from(atob(iv), c => c.charCodeAt(0)) }, key, Uint8Array.from(atob(ciphertext), c => c.charCodeAt(0)))
  return JSON.parse(new TextDecoder().decode(plain)) as Record<string, unknown>
}
async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}
async function loadMetaIntegration(env: Env, workspaceId: string) {
  const response = await supabaseFetch(env, `workspace_integrations?select=encrypted_payload,iv&workspace_id=eq.${workspaceId}&provider=eq.meta&limit=1`)
  if (!response.ok) throw new Error('Unable to load Meta integration settings.')
  const rows = await response.json() as Array<{ encrypted_payload: string; iv: string }>
  if (!rows[0]) throw new Error('Configure your Meta App ID, App Secret and OAuth redirect URI in Settings first.')
  return await decryptSecret(env, rows[0].encrypted_payload, rows[0].iv)
}
async function graphGet(version: string, path: string, params: Record<string, string>) {
  const url = new URL(`https://graph.facebook.com/${version}/${path.replace(/^\//, '')}`)
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value)
  const response = await fetch(url.toString())
  const data = await response.json() as Record<string, unknown>
  if (!response.ok || data.error) {
    const error = data.error as { message?: string } | undefined
    throw new Error(error?.message || 'Meta Graph API request failed.')
  }
  return data
}
async function handleMetaCallback(request: Request, env: Env) {
  const url = new URL(request.url)
  const state = url.searchParams.get('state') || ''
  const code = url.searchParams.get('code') || ''
  const publicUrl = (env.APP_PUBLIC_URL || '').replace(/\/$/, '')
  const finish = (result: string) => Response.redirect(`${publicUrl || url.origin}/?meta_connection=${encodeURIComponent(result)}`, 302)
  if (!state || !code) return finish('failed')
  const stateHash = await sha256(state)
  const claim = await supabaseFetch(env, `meta_oauth_states?select=id,workspace_id,user_id,redirect_uri,expires_at&state_hash=eq.${stateHash}&expires_at=gt.${encodeURIComponent(new Date().toISOString())}`, {
    method: 'DELETE', headers: { Prefer: 'return=representation' }
  })
  if (!claim.ok) return finish('failed')
  const rows = await claim.json() as Array<{id:string;workspace_id:string;user_id:string;redirect_uri:string;expires_at:string}>
  const record = rows[0]
  if (!record) return finish('expired')
  try {
    const credentials = await loadMetaIntegration(env, record.workspace_id)
    const appId = String(credentials.app_id || '')
    const appSecret = String(credentials.app_secret || '')
    const version = String(credentials.api_version || 'v27.0')
    if (!appId || !appSecret || !/^v\d+\.\d+$/.test(version)) throw new Error('Meta App settings are incomplete.')
    const tokenData = await graphGet(version, 'oauth/access_token', { client_id: appId, client_secret: appSecret, redirect_uri: record.redirect_uri, code })
    const shortToken = String(tokenData.access_token || '')
    if (!shortToken) throw new Error('Meta did not return an access token.')
    const longData = await graphGet(version, 'oauth/access_token', { grant_type: 'fb_exchange_token', client_id: appId, client_secret: appSecret, fb_exchange_token: shortToken })
    const userToken = String(longData.access_token || shortToken)
    const pagesData = await graphGet(version, 'me/accounts', { fields: 'id,name,access_token,tasks,instagram_business_account{id,username}', limit: '100', access_token: userToken })
    const pages = Array.isArray(pagesData.data) ? pagesData.data as Array<Record<string, unknown>> : []
    const accountTokens: Record<string, string> = {}
    const accounts: Array<Record<string, unknown>> = []
    for (const page of pages) {
      const pageId = String(page.id || '')
      const pageName = String(page.name || 'Facebook Page')
      const pageToken = String(page.access_token || '')
      if (!pageId || !pageToken) continue
      accountTokens[`facebook:${pageId}`] = pageToken
      accounts.push({ workspace_id: record.workspace_id, platform: 'facebook', external_account_id: pageId, account_name: pageName, account_type: 'page', status: 'connected', token_reference: `facebook:${pageId}`, metadata: { tasks: page.tasks || [] } })
      const ig = page.instagram_business_account as Record<string, unknown> | undefined
      if (ig?.id) {
        const igId = String(ig.id)
        accountTokens[`instagram:${igId}`] = pageToken
        accounts.push({ workspace_id: record.workspace_id, platform: 'instagram', external_account_id: igId, account_name: String(ig.username || pageName), account_type: 'professional', status: 'connected', token_reference: `instagram:${igId}`, metadata: { linked_page_id: pageId } })
      }
    }
    if (accounts.length) {
      const saved = await supabaseFetch(env, 'social_accounts?on_conflict=workspace_id,platform,external_account_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(accounts) })
      if (!saved.ok) throw new Error('Meta accounts were found but could not be saved.')
    }
    const encrypted = await encryptSecret(env, { ...credentials, user_access_token: userToken, account_tokens: accountTokens, connected_at: new Date().toISOString() })
    const update = await supabaseFetch(env, 'workspace_integrations?workspace_id=eq.' + record.workspace_id + '&provider=eq.meta', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ encrypted_payload: encrypted.ciphertext, iv: encrypted.iv, encryption_version: encrypted.version, updated_at: new Date().toISOString() }) })
    if (!update.ok) throw new Error('Meta tokens could not be securely stored.')
    return finish(accounts.length ? 'connected' : 'no_accounts')
  } catch {
    return finish('failed')
  }
}

async function handle(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 })
  const url = new URL(request.url)
  if (url.pathname === '/api/health' && request.method === 'GET') {
    const configured = Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY && env.SUPABASE_SERVICE_ROLE_KEY && env.APP_ENCRYPTION_KEY)
    return json({ ok: true, service: 'eddyman-social-manager-api', configuration: configured ? 'configured' : 'needs-bootstrap', timestamp: new Date().toISOString() })
  }
  if (url.pathname === '/api/meta/callback' && request.method === 'GET') return await handleMetaCallback(request, env)
  if (!url.pathname.startsWith('/api/')) return fail('Not found', 404)
  const user = await authenticate(request, env)
  if (!user) return fail('Authentication required.', 401)

  if (url.pathname === '/api/me' && request.method === 'GET') return json({ id: user.id, email: user.email || null })

  if (url.pathname === '/api/workspaces' && request.method === 'GET') {
    const response = await supabaseFetch(env, `workspace_members?select=workspace_id,role,workspaces(id,name,slug,timezone)&user_id=eq.${encodeURIComponent(user.id)}`)
    if (!response.ok) return fail('Unable to load workspaces.', 502)
    return json(await response.json())
  }
  if (url.pathname === '/api/workspaces' && request.method === 'POST') {
    let body: { name?: string }
    try { body = await request.json() as typeof body } catch { return fail('Invalid JSON body.') }
    const name = (body.name || '').trim().slice(0, 100)
    if (!name) return fail('Workspace name is required.')
    const slugBase = name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'workspace'
    const slug = `${slugBase}-${crypto.randomUUID().slice(0, 8)}`
    const created = await supabaseFetch(env, 'workspaces', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ name, slug, timezone: 'Africa/Kampala' }) })
    if (!created.ok) return fail('Unable to create workspace.', 502)
    const rows = await created.json() as Array<{ id: string; name: string; slug: string; timezone: string }>
    const workspace = rows[0]
    const membership = await supabaseFetch(env, 'workspace_members', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ workspace_id: workspace.id, user_id: user.id, role: 'owner' }) })
    if (!membership.ok) {
      await supabaseFetch(env, `workspaces?id=eq.${workspace.id}`, { method: 'DELETE' })
      return fail('Workspace was created but owner membership could not be assigned.', 502)
    }
    const queue = await supabaseFetch(env, 'queue_settings', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ workspace_id: workspace.id, timezone: 'Africa/Kampala', automatic_enabled: false, emergency_stop: false, shared_daily_limit: 3, per_account_daily_limit: 2 }) })
    if (!queue.ok) {
      await supabaseFetch(env, `workspaces?id=eq.${workspace.id}`, { method: 'DELETE' })
      return fail('Workspace was created but default publishing settings could not be created.', 502)
    }
    return json({ workspace_id: workspace.id, role: 'owner', workspaces: workspace }, 201)
  }


  const workspaceResource = url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/(social-accounts|posts)$/i)
  if (workspaceResource) {
    const [, workspaceId, resourceName] = workspaceResource
    if (request.method === 'GET') {
      const membership = await supabaseFetch(env, `workspace_members?select=workspace_id&workspace_id=eq.${workspaceId}&user_id=eq.${encodeURIComponent(user.id)}&limit=1`)
      if (!membership.ok || (await membership.json() as unknown[]).length === 0) return fail('Workspace access required.', 403)
      if (resourceName === 'social-accounts') {
        const response = await supabaseFetch(env, `social_accounts?select=id,platform,external_account_id,account_name,account_type,status,created_at&workspace_id=eq.${workspaceId}&order=platform.asc,account_name.asc`)
        if (!response.ok) return fail('Unable to load connected social accounts.', 502)
        return json(await response.json())
      }
      const response = await supabaseFetch(env, `posts?select=*,post_destinations(id,social_account_id,destination,status,platform_caption,error_message,published_at)&workspace_id=eq.${workspaceId}&order=created_at.desc&limit=100`)
      if (!response.ok) return fail('Unable to load workspace posts.', 502)
      return json(await response.json())
    }
    if (resourceName === 'posts' && request.method === 'POST') {
      if (!await isWorkspaceEditor(env, workspaceId, user.id)) return fail('Workspace editor access required.', 403)
      let body: {
        title?: string; contentType?: string; caption?: string; hashtags?: string[];
        category?: string; status?: string; scheduledAt?: string | null;
        destinations?: Array<{ socialAccountId: string; destination: string; caption?: string }>
      }
      try { body = await request.json() as typeof body } catch { return fail('Invalid JSON body.') }
      const contentType = body.contentType || 'text'
      const status = body.status || 'draft'
      const allowedTypes = ['text','image','carousel','video','reel','story']
      const allowedStatuses = ['draft','scheduled','queued']
      if (!allowedTypes.includes(contentType)) return fail('Unsupported content type.')
      if (!allowedStatuses.includes(status)) return fail('Posts can only be created as drafts, scheduled posts or queued posts.')
      if (typeof body.caption !== 'string' || body.caption.length > 2200) return fail('Caption is required and must be 2,200 characters or fewer.')
      const destinations = Array.isArray(body.destinations) ? body.destinations : []
      if (destinations.length > 20) return fail('A post can have at most 20 destinations.')
      if (status !== 'draft' && destinations.length === 0) return fail('Select at least one destination before scheduling or queueing.')
      if (status === 'scheduled' && (!body.scheduledAt || !Number.isFinite(Date.parse(body.scheduledAt)))) return fail('Choose a valid scheduled date and time.')
      if (destinations.some(d => !d.socialAccountId || !['feed','story','reel'].includes(d.destination))) return fail('One or more destinations are invalid.')
      const response = await supabaseFetch(env, 'rpc/create_workspace_post', {
        method: 'POST',
        body: JSON.stringify({
          p_workspace_id: workspaceId, p_user_id: user.id, p_title: body.title || '',
          p_content_type: contentType, p_caption: body.caption, p_hashtags: Array.isArray(body.hashtags) ? body.hashtags.slice(0,30) : [],
          p_category: body.category || '', p_status: status, p_scheduled_at: body.scheduledAt || null,
          p_destinations: destinations.map(d => ({ social_account_id: d.socialAccountId, destination: d.destination, caption: d.caption || null }))
        })
      })
      if (!response.ok) {
        const detail = await response.text()
        return fail(detail.includes('selected social account') ? 'A selected social account is disconnected or does not belong to this workspace.' : 'Unable to save this post. Check the selected destinations and database migration.', 400)
      }
      const postId = await response.json() as string
      return json({ saved: true, postId, status }, 201)
    }
  }



  const disconnectAccount = url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/social-accounts\/([0-9a-f-]+)$/i)
  if (disconnectAccount && request.method === 'DELETE') {
    const [, workspaceId, accountId] = disconnectAccount
    if (!await isWorkspaceAdmin(env, workspaceId, user.id)) return fail('Workspace administrator access required.', 403)
    const lookup = await supabaseFetch(env, `social_accounts?select=id,token_reference&workspace_id=eq.${workspaceId}&id=eq.${accountId}&limit=1`)
    if (!lookup.ok) return fail('Unable to find this social account.', 502)
    const rows = await lookup.json() as Array<{id:string;token_reference:string|null}>
    if (!rows[0]) return fail('Social account was not found.', 404)
    try {
      const credentials = await loadMetaIntegration(env, workspaceId)
      const tokens = credentials.account_tokens && typeof credentials.account_tokens === 'object' ? { ...(credentials.account_tokens as Record<string,string>) } : {}
      if (rows[0].token_reference) delete tokens[rows[0].token_reference]
      const encrypted = await encryptSecret(env, { ...credentials, account_tokens: tokens })
      const saved = await supabaseFetch(env, `workspace_integrations?workspace_id=eq.${workspaceId}&provider=eq.meta`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ encrypted_payload: encrypted.ciphertext, iv: encrypted.iv, encryption_version: encrypted.version, updated_at: new Date().toISOString() }) })
      if (!saved.ok) return fail('Unable to update encrypted account credentials.', 502)
    } catch {
      return fail('Unable to update encrypted Meta credentials. The account was not disconnected.', 502)
    }
    const removed = await supabaseFetch(env, `social_accounts?workspace_id=eq.${workspaceId}&id=eq.${accountId}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
    if (!removed.ok) return fail('Unable to disconnect this social account.', 502)
    return json({ disconnected: true })
  }

  const metaConnect = url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/meta\/connect$/i)
  if (metaConnect && request.method === 'POST') {
    const workspaceId = metaConnect[1]
    if (!await isWorkspaceAdmin(env, workspaceId, user.id)) return fail('Workspace administrator access required.', 403)
    let credentials: Record<string, unknown>
    try { credentials = await loadMetaIntegration(env, workspaceId) } catch (error) { return fail(error instanceof Error ? error.message : 'Meta is not configured.', 400) }
    const appId = String(credentials.app_id || '')
    const redirectUri = String(credentials.redirect_uri || '')
    if (!env.APP_PUBLIC_URL || !/^https:\/\//.test(env.APP_PUBLIC_URL)) return fail('Set APP_PUBLIC_URL to your deployed HTTPS frontend URL in Cloudflare Worker variables first.')
    const version = String(credentials.api_version || 'v27.0')
    if (!appId || !String(credentials.app_secret || '') || !redirectUri || !/^https:\/\//.test(redirectUri)) return fail('Save the Meta App ID, App Secret and exact HTTPS OAuth callback URL in Settings first.')
    if (!/^v\d+\.\d+$/.test(version)) return fail('Use a valid Meta Graph API version such as v27.0.')
    await supabaseFetch(env, `meta_oauth_states?expires_at=lt.${encodeURIComponent(new Date().toISOString())}`, { method: 'DELETE' })
    const state = `${crypto.randomUUID()}.${crypto.randomUUID()}`
    const stored = await supabaseFetch(env, 'meta_oauth_states', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ state_hash: await sha256(state), workspace_id: workspaceId, user_id: user.id, redirect_uri: redirectUri, expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString() }) })
    if (!stored.ok) return fail('Unable to start secure Meta authorization.', 502)
    const authUrl = new URL('https://www.facebook.com/' + version + '/dialog/oauth')
    authUrl.searchParams.set('client_id', appId)
    authUrl.searchParams.set('redirect_uri', redirectUri)
    authUrl.searchParams.set('state', state)
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set('scope', 'pages_show_list,pages_read_engagement,pages_manage_posts,instagram_basic,instagram_content_publish')
    return json({ authorizationUrl: authUrl.toString(), expiresInSeconds: 600 })
  }

  const metaTest = url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/meta\/test$/i)
  if (metaTest && request.method === 'POST') {
    const workspaceId = metaTest[1]
    if (!await isWorkspaceAdmin(env, workspaceId, user.id)) return fail('Workspace administrator access required.', 403)
    let credentials: Record<string, unknown>
    try { credentials = await loadMetaIntegration(env, workspaceId) }
    catch (error) { return fail(error instanceof Error ? error.message : 'Meta is not configured.', 400) }
    const version = String(credentials.api_version || 'v27.0')
    const tokens = credentials.account_tokens && typeof credentials.account_tokens === 'object' ? credentials.account_tokens as Record<string, string> : {}
    const accountResponse = await supabaseFetch(env, `social_accounts?select=id,platform,external_account_id,account_name,token_reference&workspace_id=eq.${workspaceId}&status=eq.connected&order=platform.asc,account_name.asc`)
    if (!accountResponse.ok) return fail('Unable to load connected accounts for testing.', 502)
    const accounts = await accountResponse.json() as Array<{id:string;platform:string;external_account_id:string;account_name:string;token_reference:string|null}>
    if (!accounts.length) return fail('Connect a Facebook Page or Instagram professional account first.', 400)
    const results = await Promise.all(accounts.map(async account => {
      const token = account.token_reference ? tokens[account.token_reference] : ''
      if (!token) return { id: account.id, platform: account.platform, name: account.account_name, ok: false, error: 'No saved access token. Reconnect this account.' }
      try {
        const fields = account.platform === 'instagram' ? 'id,username' : 'id,name'
        await graphGet(version, account.external_account_id, { fields, access_token: token })
        return { id: account.id, platform: account.platform, name: account.account_name, ok: true, error: null }
      } catch (error) {
        return { id: account.id, platform: account.platform, name: account.account_name, ok: false, error: error instanceof Error ? error.message : 'Meta check failed.' }
      }
    }))
    return json({ tested: results.length, passed: results.filter(item => item.ok).length, failed: results.filter(item => !item.ok).length, results })
  }
  const match = url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/integrations\/([a-z0-9_-]+)$/i)
  if (match) {
    const [, workspaceId, provider] = match
    if (!allowedProviders.has(provider)) return fail('Unsupported integration provider.')
    if (!await isWorkspaceAdmin(env, workspaceId, user.id)) return fail('Workspace administrator access required.', 403)
    const resource = `workspace_integrations?select=id,provider,display_name,updated_at,encrypted_payload,iv&workspace_id=eq.${workspaceId}&provider=eq.${provider}&limit=1`
    if (request.method === 'GET') {
      const response = await supabaseFetch(env, resource)
      if (!response.ok) return fail('Unable to read integration settings.', 502)
      const rows = await response.json() as Array<{id:string;provider:string;display_name:string|null;updated_at:string;encrypted_payload:string;iv:string}>
      const row = rows[0]
      return json({ provider, configured: Boolean(row), displayName: row?.display_name || null, updatedAt: row?.updated_at || null, secretsStored: Boolean(row?.encrypted_payload) })
    }
    if (request.method === 'PUT') {
      let body: { displayName?: string; credentials?: Record<string, unknown> }
      try { body = await request.json() as typeof body } catch { return fail('Invalid JSON body.') }
      if (!body.credentials || typeof body.credentials !== 'object' || Array.isArray(body.credentials)) return fail('Credentials object is required.')
      const keys = Object.keys(body.credentials)
      if (keys.length === 0 || keys.length > 30) return fail('Provide valid integration credentials.')
      try {
        const encrypted = await encryptSecret(env, body.credentials)
        const payload = { workspace_id: workspaceId, provider, display_name: body.displayName || provider, encrypted_payload: encrypted.ciphertext, iv: encrypted.iv, encryption_version: encrypted.version, updated_by: user.id, updated_at: new Date().toISOString() }
        const save = await supabaseFetch(env, 'workspace_integrations?on_conflict=workspace_id,provider', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(payload) })
        if (!save.ok) return fail('Unable to save encrypted integration credentials.', 502)
        return json({ saved: true, provider, secretsReturned: false })
      } catch (error) { return fail(error instanceof Error ? error.message : 'Credential encryption failed.', 500) }
    }
    if (request.method === 'DELETE') {
      const response = await supabaseFetch(env, resource, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
      if (!response.ok) return fail('Unable to remove integration.', 502)
      return json({ removed: true, provider })
    }
  }

  return fail('Not found', 404)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try { return cors(request, env, await handle(request, env)) }
    catch { return cors(request, env, fail('Unexpected server error.', 500)) }
  },
  async scheduled(_event: ScheduledController, _env: Env, _ctx: ExecutionContext) {
    // The durable queue processor will claim due jobs in small, idempotent batches.
    // Publishing is intentionally disabled until Meta OAuth and publishing adapters are configured.
  }
}
