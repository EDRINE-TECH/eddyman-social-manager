interface ScheduledController { scheduledTime: number; cron: string }
interface ExecutionContext { waitUntil(promise: Promise<unknown>): void }

export interface Env {
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  SUPABASE_SERVICE_ROLE_KEY: string
  APP_ENCRYPTION_KEY: string
  APP_ALLOWED_ORIGINS?: string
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
  return JSON.parse(new TextDecoder().decode(plain))
}

async function handle(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 })
  const url = new URL(request.url)
  if (url.pathname === '/api/health' && request.method === 'GET') {
    const configured = Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY && env.SUPABASE_SERVICE_ROLE_KEY && env.APP_ENCRYPTION_KEY)
    return json({ ok: true, service: 'eddyman-social-manager-api', configuration: configured ? 'configured' : 'needs-bootstrap', timestamp: new Date().toISOString() })
  }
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
    const slugBase = name.toLowerCase().normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'workspace'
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
