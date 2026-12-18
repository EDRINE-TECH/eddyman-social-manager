interface ScheduledController { scheduledTime: number; cron: string }
interface ExecutionContext { waitUntil(promise: Promise<unknown>): void }

export interface Env {
  SUPABASE_URL: string
  SUPABASE_ANON_KEY: string
  SUPABASE_SERVICE_ROLE_KEY: string
  APP_ENCRYPTION_KEY: string
  APP_ALLOWED_ORIGINS?: string
  APP_PUBLIC_URL?: string
  SCHEDULER_ENABLED?: string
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
    const error = data.error as { message?: string; code?: number } | undefined
    const exception = new Error(error?.message || 'Meta Graph API request failed.') as Error & { code?: string }
    exception.code = error?.code ? String(error.code) : undefined
    throw exception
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



// Storage helpers keep media private; only short-lived signed URLs are shared with Meta.
async function storageRequest(env: Env, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('apikey', env.SUPABASE_SERVICE_ROLE_KEY);
  headers.set('Authorization', `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`);
  return fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/storage/v1/${path}`, { ...init, headers });
}
async function signedMediaUrl(env: Env, storagePath: string) {
  const response = await storageRequest(env, `object/sign/workspace-media/${storagePath.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 3600 })
  });
  if (!response.ok) throw new Error('Unable to create a temporary media URL.');
  const data = await response.json() as { signedURL?: string };
  if (!data.signedURL) throw new Error('Storage did not return a signed media URL.');
  const signedPath = data.signedURL.startsWith('http') ? data.signedURL : data.signedURL.startsWith('/storage/v1/') ? data.signedURL : '/storage/v1' + (data.signedURL.startsWith('/') ? data.signedURL : '/' + data.signedURL);
  return new URL(signedPath, env.SUPABASE_URL).toString();
}
async function graphPost(version: string, path: string, params: Record<string, string>) {
  const url = `https://graph.facebook.com/${version}/${path.replace(/^\//, '')}`;
  const body = new URLSearchParams(params);
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok || data.error) {
    const error = data.error as { message?: string; code?: number; error_subcode?: number } | undefined;
    const exception = new Error(error?.message || 'Meta publishing request failed.') as Error & { code?: string };
    exception.code = error?.code ? String(error.code) : undefined;
    throw exception;
  }
  return data;
}
async function loadDestinationContext(env: Env, workspaceId: string, destinationId: string) {
  const response = await supabaseFetch(env, `post_destinations?select=id,post_id,workspace_id,social_account_id,destination,platform_caption,status,retry_count,social_accounts(id,platform,external_account_id,account_name,token_reference),posts(id,content_type,caption,hashtags,status,post_media(position,media_assets(id,storage_path,file_name,mime_type,media_type,file_size)))&workspace_id=eq.${workspaceId}&id=eq.${destinationId}&limit=1`);
  if (!response.ok) throw new Error('Unable to load the selected post destination.');
  const rows = await response.json() as Array<Record<string, any>>;
  if (!rows[0]) throw new Error('Post destination not found in this workspace.');
  return rows[0];
}
async function publishOneDestination(env: Env, workspaceId: string, destinationId: string) {
  const row = await loadDestinationContext(env, workspaceId, destinationId);
  if (row.status === 'published') return { id: destinationId, status: 'published', externalPostId: null };
  if (row.status !== 'publishing') throw new Error('Publishing claim is no longer active. Refresh and try again.');
  const account = Array.isArray(row.social_accounts) ? row.social_accounts[0] : row.social_accounts;
  const post = Array.isArray(row.posts) ? row.posts[0] : row.posts;
  if (!account || !post) throw new Error('Post destination is missing its account or post.');
  const platform = account.platform as string;
  const contentType = post.content_type as string;
  const destination = row.destination as string;
  const mediaRows = (post.post_media || []).slice().sort((a:any,b:any)=>(a.position||0)-(b.position||0));
  const media = mediaRows.map((item:any)=>Array.isArray(item.media_assets)?item.media_assets[0]:item.media_assets).filter(Boolean);
  if(platform==='facebook'&&media.some((item:any)=>item.media_type==='image'&&Number(item.file_size)>10*1024*1024))throw new Error('Facebook Page photos must be 10 MB or smaller.');
  if(platform==='instagram'&&media.some((item:any)=>item.media_type==='image'&&item.mime_type!=='image/jpeg'))throw new Error('Instagram publishing requires JPEG images. Convert PNG, GIF or WebP images to JPEG first.');
  if(media.some((item:any)=>item.media_type==='video'&&item.mime_type==='video/webm'))throw new Error('Meta publishing does not support WebM video files. Upload an MP4 or MOV video.');

  const credentials = await loadMetaIntegration(env, workspaceId);
  const tokens = credentials.account_tokens && typeof credentials.account_tokens === 'object' ? credentials.account_tokens as Record<string,string> : {};
  const token = account.token_reference ? tokens[account.token_reference] : '';
  if (!token) throw new Error('No saved access token. Reconnect this social account.');
  const version = String(credentials.api_version || 'v27.0');
  let result: Record<string, unknown>;
  const caption = row.platform_caption || post.caption || '';
  const urls = await Promise.all(media.map((item:any)=>signedMediaUrl(env,item.storage_path)));
  const waitForInstagram = async (creationId:string) => {
    for (let i=0;i<12;i++) {
      const status = await graphGet(version, creationId, { fields: 'status_code', access_token: token });
      if (status.status_code === 'FINISHED') return;
      if (status.status_code === 'ERROR' || status.status_code === 'EXPIRED') throw new Error('Instagram could not process this media. Check the file format and try again.');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    throw new Error('Instagram is still processing this media. Try publishing again shortly.');
  };
  if (platform === 'facebook') {
    if(destination==='reel'&&contentType==='reel'&&media.length===1&&media[0].media_type==='video'){
      const start=await graphPost(version,account.external_account_id+'/video_reels',{upload_phase:'START',access_token:token});
      const videoId=String(start.video_id||'');
      if(!videoId)throw new Error('Facebook did not return a Reel upload session.');
      const uploadUrl=String(start.upload_url||('https://rupload.facebook.com/video-upload/'+version+'/'+videoId));
      const uploaded=await fetch(uploadUrl,{method:'POST',headers:{Authorization:'OAuth '+token,file_url:urls[0],'User-Agent':'EDDYMAN-SOCIAL-MANAGER'}});
      const uploadData=await uploaded.json() as Record<string,unknown>;
      if(!uploaded.ok||uploadData.success!==true)throw new Error('Facebook could not retrieve the Reel video from secure media storage.');
      result=await graphPost(version,account.external_account_id+'/video_reels',{video_id:videoId,upload_phase:'finish',video_state:'PUBLISHED',description:caption,title:String(post.title||''),access_token:token});
      result.video_id=result.video_id||videoId;
    } else if (destination !== 'feed') throw new Error('Facebook Stories are not supported by this publishing build.');
    else if (contentType === 'text' && media.length === 0) {
      result = await graphPost(version, account.external_account_id + '/feed', { message: caption, access_token: token });
    } else if (contentType === 'image' && media.length === 1 && media[0].media_type === 'image') {
      result = await graphPost(version, account.external_account_id + '/photos', { url: urls[0], caption, published: 'true', access_token: token });
    } else if (contentType === 'carousel' && media.length >= 2 && media.length <= 10 && media.every((item:any)=>item.media_type==='image')) {
      const photoIds:string[]=[];
      for (const imageUrl of urls) {
        const uploaded=await graphPost(version,account.external_account_id + '/photos',{url:imageUrl,published:'false',temporary:'true',access_token:token});
        if(!uploaded.id)throw new Error('Facebook did not return an unpublished photo ID.');
        photoIds.push(String(uploaded.id));
      }
      const params:Record<string,string>={message:caption,access_token:token};
      photoIds.forEach((id,index)=>{params['attached_media['+index+']']=JSON.stringify({media_fbid:id})});
      result=await graphPost(version,account.external_account_id + '/feed',params);
    } else if (contentType === 'video' && media.length === 1 && media[0].media_type === 'video') {
      result=await graphPost(version,account.external_account_id + '/videos',{file_url:urls[0],description:caption,title:String(post.title||''),access_token:token});
    } else {
      throw new Error('Facebook Feed supports text, one image, 2–10 image carousels, or one video in this release.');
    }
  } else if (platform === 'instagram') {
    if (contentType === 'image' && media.length === 1 && media[0].media_type === 'image' && destination === 'feed') {
      const container=await graphPost(version,account.external_account_id + '/media',{image_url:urls[0],caption,access_token:token});
      const creationId=String(container.id||'');if(!creationId)throw new Error('Instagram did not return a media container ID.');
      await waitForInstagram(creationId);
      result=await graphPost(version,account.external_account_id + '/media_publish',{creation_id:creationId,access_token:token});
    } else if (contentType === 'carousel' && destination === 'feed' && media.length>=2 && media.length<=10 && media.every((item:any)=>item.media_type==='image')) {
      const childIds:string[]=[];
      for(const imageUrl of urls){
        const child=await graphPost(version,account.external_account_id + '/media',{image_url:imageUrl,is_carousel_item:'true',access_token:token});
        if(!child.id)throw new Error('Instagram did not return a carousel image container ID.');
        childIds.push(String(child.id));
      }
      const parent=await graphPost(version,account.external_account_id + '/media',{media_type:'CAROUSEL',children:childIds.join(','),caption,access_token:token});
      const creationId=String(parent.id||'');if(!creationId)throw new Error('Instagram did not return a carousel container ID.');
      await waitForInstagram(creationId);
      result=await graphPost(version,account.external_account_id + '/media_publish',{creation_id:creationId,access_token:token});
    } else if ((contentType==='reel'||contentType==='video') && media.length===1 && media[0].media_type==='video' && (destination==='reel'||destination==='feed')) {
      const container=await graphPost(version,account.external_account_id + '/media',{media_type:destination==='reel'?'REELS':'VIDEO',video_url:urls[0],caption,share_to_feed:destination==='feed'?'true':'false',access_token:token});
      const creationId=String(container.id||'');if(!creationId)throw new Error('Instagram did not return a Reel container ID.');
      await waitForInstagram(creationId);
      result=await graphPost(version,account.external_account_id + '/media_publish',{creation_id:creationId,access_token:token});
    } else if (contentType==='story' && media.length===1 && (media[0].media_type==='image'||media[0].media_type==='video') && destination==='story') {
      const params:Record<string,string>={media_type:'STORIES',access_token:token};
      if(media[0].media_type==='image')params.image_url=urls[0];else params.video_url=urls[0];
      const container=await graphPost(version,account.external_account_id + '/media',params);
      const creationId=String(container.id||'');if(!creationId)throw new Error('Instagram did not return a Story container ID.');
      await waitForInstagram(creationId);
      result=await graphPost(version,account.external_account_id + '/media_publish',{creation_id:creationId,access_token:token});
    } else {
      throw new Error('Instagram supports single-image Feed, 2–10 image Feed carousels, video/Reels, and single-image or video Stories in this release.');
    }
  } else throw new Error('Unsupported social platform.');
  const externalPostId = String(result.id || result.post_id || result.video_id || '');
  if (!externalPostId) throw new Error('Meta did not return a published post ID.');
  return { id: destinationId, status: 'published', externalPostId };
}




async function sendFailureEmail(env:Env,workspaceId:string,title:string,message:string){
  try{
    const response=await supabaseFetch(env,`workspace_integrations?select=encrypted_payload,iv&workspace_id=eq.${workspaceId}&provider=eq.email&limit=1`);
    if(!response.ok)return;
    const rows=await response.json() as Array<{encrypted_payload:string;iv:string}>;
    if(!rows[0])return;
    const config=await decryptSecret(env,rows[0].encrypted_payload,rows[0].iv);
    const apiKey=String(config.api_key||''),from=String(config.sender_email||''),to=String(config.recipient_email||'');
    if(!apiKey||!from||!to)return;
    await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({from,to:[to],subject:title,text:message})});
  }catch{/* Optional email must never interrupt publishing. */}
}

async function nextAttemptNumber(env: Env, destinationId: string) {
  const response = await supabaseFetch(env, `publishing_attempts?select=attempt_number&destination_id=eq.${destinationId}&order=attempt_number.desc&limit=1`);
  if (!response.ok) return 1;
  const rows = await response.json() as Array<{attempt_number:number}>;
  return (rows[0]?.attempt_number || 0) + 1;
}

async function updateParentPostStatus(env: Env, workspaceId: string, postId: string) {
  const parentResponse = await supabaseFetch(env, `posts?select=status,queue_position&workspace_id=eq.${workspaceId}&id=eq.${postId}&limit=1`);
  if (!parentResponse.ok) return;
  const parentRows = await parentResponse.json() as Array<{status:string;queue_position:number|null}>;
  if (!parentRows[0]) return;
  const response = await supabaseFetch(env, `post_destinations?select=status&workspace_id=eq.${workspaceId}&post_id=eq.${postId}`);
  if (!response.ok) return;
  const rows = await response.json() as Array<{status:string}>;
  if (!rows.length) return;
  const statuses = rows.map(row=>row.status);
  let status = parentRows[0].queue_position === null ? 'scheduled' : 'queued';
  if (statuses.every(value=>value==='published')) status='published';
  else if (statuses.every(value=>['failed','unsupported','skipped'].includes(value))) status='failed';
  else if (statuses.every(value=>['published','failed','unsupported','skipped'].includes(value))) status=statuses.includes('published')?'partial_failure':'failed';
  await supabaseFetch(env, `posts?id=eq.${postId}&workspace_id=eq.${workspaceId}`, { method:'PATCH', headers:{Prefer:'return=minimal'}, body:JSON.stringify({status,updated_at:new Date().toISOString()}) });
}

async function recoverStalePublishing(env:Env){
  const cutoff=new Date(Date.now()-15*60*1000).toISOString();
  const response=await supabaseFetch(env,`post_destinations?select=id,workspace_id,post_id&status=eq.publishing&updated_at=lt.${encodeURIComponent(cutoff)}&limit=50`);
  if(!response.ok)return;
  const rows=await response.json() as Array<{id:string;workspace_id:string;post_id:string}>;
  for(const item of rows){
    const message='Publishing was interrupted and Meta may or may not have accepted the post. Check the destination on Facebook or Instagram before manually retrying.';
    const recovered=await supabaseFetch(env,`post_destinations?id=eq.${item.id}&workspace_id=eq.${item.workspace_id}&status=eq.publishing`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({status:'failed',next_attempt_at:null,error_code:'unknown_outcome',error_message:message,updated_at:new Date().toISOString()})});
    if(!recovered.ok||(await recovered.json() as unknown[]).length===0)continue;
    await supabaseFetch(env,'publishing_attempts',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({destination_id:item.id,workspace_id:item.workspace_id,attempt_number:await nextAttemptNumber(env,item.id),outcome:'permanent_failure',error_code:'unknown_outcome',error_message:message})});
    const title='Publishing outcome needs checking';
    await supabaseFetch(env,'notification_events',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({workspace_id:item.workspace_id,kind:'publishing_uncertain',title,message})});
    await sendFailureEmail(env,item.workspace_id,title,message);
    await updateParentPostStatus(env,item.workspace_id,item.post_id);
  }
}

async function processScheduledQueue(env: Env) {
  await recoverStalePublishing(env);
  // Claim one at a time; the database function locks workspace quotas and destination rows.
  for (let i=0;i<5;i++) {
    const claim = await supabaseFetch(env, 'rpc/claim_due_destinations', { method:'POST', body:JSON.stringify({batch_size:1}) });
    if (!claim.ok) break;
    const claimed = await claim.json() as Array<{id:string;workspace_id:string;post_id:string;retry_count:number}>;
    const item = claimed[0];
    if (!item) break;
    const attemptNumber = await nextAttemptNumber(env,item.id);
    try {
      const result = await publishOneDestination(env,item.workspace_id,item.id);
      await supabaseFetch(env,`post_destinations?id=eq.${item.id}&workspace_id=eq.${item.workspace_id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'published',external_post_id:result.externalPostId,published_at:new Date().toISOString(),retry_count:item.retry_count,error_code:null,error_message:null,updated_at:new Date().toISOString()})});
      await supabaseFetch(env,'publishing_attempts',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({destination_id:item.id,workspace_id:item.workspace_id,attempt_number:attemptNumber,outcome:'success'})});
    } catch(error) {
      const message=error instanceof Error?error.message:'Publishing failed.';
      const code=(error as Error & {code?:string}).code || '';
      const uncertain=error instanceof TypeError||/timeout|network|fetch failed|connection reset/i.test(message);
      const permanent=uncertain||['10','100','190','200','368','551'].includes(code)||/not enabled|requires one image|supports Facebook|unsupported|no saved access token|not found|missing its account/i.test(message);
      const retryCount=permanent?item.retry_count:Math.min(item.retry_count+1,3);
      const outcome=permanent?'permanent_failure':'temporary_failure';
      const nextAttemptAt=permanent||retryCount>=3?null:new Date(Date.now()+Math.min(5*Math.pow(3,retryCount-1),60)*60*1000).toISOString();
      await supabaseFetch(env,`post_destinations?id=eq.${item.id}&workspace_id=eq.${item.workspace_id}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({status:'failed',retry_count:retryCount,next_attempt_at:nextAttemptAt,error_code:code||(uncertain?'unknown_outcome':permanent?'permanent':'temporary'),error_message:message.slice(0,1000),updated_at:new Date().toISOString()})});
      await supabaseFetch(env,'publishing_attempts',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({destination_id:item.id,workspace_id:item.workspace_id,attempt_number:attemptNumber,outcome,error_code:code||(uncertain?'unknown_outcome':permanent?'permanent':'temporary'),error_message:message.slice(0,1000)})});
      if(permanent||retryCount>=3){const title='Post could not be published';await supabaseFetch(env,'notification_events',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({workspace_id:item.workspace_id,kind:'publishing_failed',title,message:message.slice(0,500)})});await sendFailureEmail(env,item.workspace_id,title,message);}
    }
    await updateParentPostStatus(env,item.workspace_id,item.post_id);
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




  const notificationsRoute=url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/notifications$/i);
  if(notificationsRoute&&request.method==='GET'){
    const workspaceId=notificationsRoute[1];
    const member=await supabaseFetch(env,`workspace_members?select=workspace_id&workspace_id=eq.${workspaceId}&user_id=eq.${encodeURIComponent(user.id)}&limit=1`);
    if(!member.ok||(await member.json() as unknown[]).length===0)return fail('Workspace access required.',403);
    const response=await supabaseFetch(env,`notification_events?select=id,kind,title,message,read_at,created_at&workspace_id=eq.${workspaceId}&order=created_at.desc&limit=100`);
    if(!response.ok)return fail('Unable to load notifications.',502);
    return json(await response.json());
  }
  const readNotification=url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/notifications\/([0-9a-f-]+)$/i);
  if(readNotification&&request.method==='PATCH'){
    const [,workspaceId,notificationId]=readNotification;
    const member=await supabaseFetch(env,`workspace_members?select=workspace_id&workspace_id=eq.${workspaceId}&user_id=eq.${encodeURIComponent(user.id)}&limit=1`);
    if(!member.ok||(await member.json() as unknown[]).length===0)return fail('Workspace access required.',403);
    const response=await supabaseFetch(env,`notification_events?id=eq.${notificationId}&workspace_id=eq.${workspaceId}`,{method:'PATCH',headers:{Prefer:'return=minimal'},body:JSON.stringify({read_at:new Date().toISOString()})});
    if(!response.ok)return fail('Unable to mark notification as read.',502);
    return json({read:true});
  }

  const queueSettingsRoute = url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/queue-settings$/i);
  if (queueSettingsRoute) {
    const workspaceId=queueSettingsRoute[1];
    if(request.method==='GET'){
      const member=await supabaseFetch(env,`workspace_members?select=workspace_id&workspace_id=eq.${workspaceId}&user_id=eq.${encodeURIComponent(user.id)}&limit=1`);
      if(!member.ok||(await member.json() as unknown[]).length===0)return fail('Workspace access required.',403);
      const response=await supabaseFetch(env,`queue_settings?workspace_id=eq.${workspaceId}&limit=1`);
      if(!response.ok)return fail('Unable to load queue settings.',502);
      const rows=await response.json() as Array<Record<string,unknown>>;
      return json(rows[0]||{automatic_enabled:false,emergency_stop:false,shared_daily_limit:3,per_account_daily_limit:2,publishing_days:[1,2,3,4,5],timezone:'Africa/Kampala'});
    }
    if(request.method==='PUT'){
      if(!await isWorkspaceAdmin(env,workspaceId,user.id))return fail('Workspace administrator access required.',403);
      let body:Record<string,unknown>;
      try{body=await request.json() as Record<string,unknown>}catch{return fail('Invalid JSON body.')}
      const shared=Number(body.shared_daily_limit),perAccount=Number(body.per_account_daily_limit);
      const days=Array.isArray(body.publishing_days)?body.publishing_days.map(Number):[1,2,3,4,5];
      const timezone=String(body.timezone||'Africa/Kampala');
      if(!Number.isInteger(shared)||shared<1||shared>100||!Number.isInteger(perAccount)||perAccount<1||perAccount>50)return fail('Daily limits must be valid positive whole numbers.');
      if(!days.length||days.some(day=>!Number.isInteger(day)||day<1||day>7))return fail('Choose at least one valid publishing day.');
      try{new Intl.DateTimeFormat('en',{timeZone:timezone})}catch{return fail('Choose a valid timezone.')}
      const response=await supabaseFetch(env,`queue_settings?workspace_id=eq.${workspaceId}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({automatic_enabled:body.automatic_enabled===true,emergency_stop:body.emergency_stop===true,shared_daily_limit:shared,per_account_daily_limit:perAccount,publishing_days:[...new Set(days)],timezone,updated_at:new Date().toISOString()})});
      if(!response.ok)return fail('Unable to save queue settings.',502);
      return json((await response.json() as Array<Record<string,unknown>>)[0]||{saved:true});
    }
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
      const offset = Math.max(0, Math.min(100000, Number.parseInt(url.searchParams.get('offset') || '0', 10) || 0))
      const response = await supabaseFetch(env, `posts?select=*,post_destinations(id,social_account_id,destination,status,platform_caption,error_message,error_code,external_post_id,published_at,retry_count,social_accounts(platform,account_name))&workspace_id=eq.${workspaceId}&order=created_at.desc&limit=100&offset=${offset}`)
      if (!response.ok) return fail('Unable to load workspace posts.', 502)
      return json(await response.json())
    }
    if (resourceName === 'posts' && request.method === 'POST') {
      if (!await isWorkspaceEditor(env, workspaceId, user.id)) return fail('Workspace editor access required.', 403)
      let body: {
        title?: string; contentType?: string; caption?: string; hashtags?: string[];
        category?: string; status?: string; scheduledAt?: string | null;
        destinations?: Array<{ socialAccountId: string; destination: string; caption?: string }>; mediaIds?: string[]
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
      const mediaIds = Array.isArray(body.mediaIds) ? [...new Set(body.mediaIds)].slice(0, 10) : []
      if (mediaIds.length) {
        const owned = await supabaseFetch(env, `media_assets?select=id&workspace_id=eq.${workspaceId}&id=in.(${mediaIds.map(encodeURIComponent).join(',')})`)
        if (!owned.ok || (await owned.json() as unknown[]).length !== mediaIds.length) {
          await supabaseFetch(env, `posts?id=eq.${postId}&workspace_id=eq.${workspaceId}`, { method: 'DELETE' })
          return fail('One or more selected media files do not belong to this workspace.', 400)
        }
        const links = await supabaseFetch(env, 'post_media', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(mediaIds.map((mediaId, position) => ({ post_id: postId, media_id: mediaId, position }))) })
        if (!links.ok) {
          await supabaseFetch(env, `posts?id=eq.${postId}&workspace_id=eq.${workspaceId}`, { method: 'DELETE' })
          return fail('Unable to attach selected media to the post.', 502)
        }
      }
      const destinationRows = await supabaseFetch(env, `post_destinations?select=id&post_id=eq.${postId}&workspace_id=eq.${workspaceId}&order=created_at.asc`)
      const destinationIds = destinationRows.ok ? (await destinationRows.json() as Array<{id:string}>).map(item => item.id) : []
      return json({ saved: true, postId, status, destinationIds }, 201)
    }
  }




  const mediaRoute = url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/media$/i);
  if (mediaRoute) {
    const workspaceId = mediaRoute[1];
    if (request.method === 'GET') {
      const member = await supabaseFetch(env, `workspace_members?select=workspace_id&workspace_id=eq.${workspaceId}&user_id=eq.${encodeURIComponent(user.id)}&limit=1`);
      if (!member.ok || (await member.json() as unknown[]).length === 0) return fail('Workspace access required.', 403);
      const items = await supabaseFetch(env, `media_assets?select=id,file_name,mime_type,file_size,media_type,category,created_at,storage_path&workspace_id=eq.${workspaceId}&order=created_at.desc&limit=200`);
      if (!items.ok) return fail('Unable to load media library.', 502);
      const mediaRows = await items.json() as Array<Record<string,any>>;
      const withPreviews = await Promise.all(mediaRows.map(async item => {let previewUrl:string|null=null;if(item.media_type==='image'){try{previewUrl=await signedMediaUrl(env,String(item.storage_path))}catch{previewUrl=null}}return {...item,preview_url:previewUrl}}));
      return json(withPreviews);
    }
    if (request.method === 'POST') {
      if (!await isWorkspaceEditor(env, workspaceId, user.id)) return fail('Workspace editor access required.', 403);
      let form: FormData;
      try { form = await request.formData(); } catch { return fail('Upload form is invalid.'); }
      const file = form.get('file');
      if (!(file instanceof File)) return fail('Choose a media file to upload.');
      const allowed = new Set(['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/quicktime']);
      if (!allowed.has(file.type)) return fail('This file type is not supported.');
      if (file.size <= 0 || file.size > 50 * 1024 * 1024) return fail('Media files must be smaller than 50 MB.');
      const mediaType = file.type.startsWith('image/') ? 'image' : 'video';
      const safeName = file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'-').slice(-100) || 'upload';
      const storagePath = `${workspaceId}/${crypto.randomUUID()}-${safeName}`;
      const uploaded = await storageRequest(env, `object/workspace-media/${storagePath.split('/').map(encodeURIComponent).join('/')}`, {
        method: 'POST', headers: { 'Content-Type': file.type, 'x-upsert': 'false' }, body: file
      });
      if (!uploaded.ok) return fail('Storage upload failed. Check the Supabase workspace-media bucket and file limits.', 502);
      const saved = await supabaseFetch(env, 'media_assets', {
        method: 'POST', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ workspace_id: workspaceId, storage_path: storagePath, file_name: file.name.slice(0,255), mime_type: file.type, file_size: file.size, media_type: mediaType, category: String(form.get('category') || '').slice(0,80) })
      });
      if (!saved.ok) {
        await storageRequest(env, `object/workspace-media/${storagePath.split('/').map(encodeURIComponent).join('/')}`, { method: 'DELETE' });
        return fail('Media metadata could not be saved. The uploaded file was cleaned up.', 502);
      }
      const rows = await saved.json() as Array<Record<string,unknown>>;
      let previewUrl:string|null=null;if(mediaType==='image'){try{previewUrl=await signedMediaUrl(env,storagePath)}catch{previewUrl=null}}
      return json({...rows[0],preview_url:previewUrl}, 201);
    }
  }


  const deleteMedia = url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/media\/([0-9a-f-]+)$/i);
  if (deleteMedia && request.method === 'DELETE') {
    const [, workspaceId, mediaId] = deleteMedia;
    if (!await isWorkspaceEditor(env, workspaceId, user.id)) return fail('Workspace editor access required.', 403);
    const found = await supabaseFetch(env, `media_assets?select=id,storage_path&workspace_id=eq.${workspaceId}&id=eq.${mediaId}&limit=1`);
    if (!found.ok) return fail('Unable to find this media file.', 502);
    const files = await found.json() as Array<{id:string;storage_path:string}>;
    if (!files[0]) return fail('Media file not found.', 404);
    const references = await supabaseFetch(env, `post_media?select=post_id&media_id=eq.${mediaId}`);
    if (!references.ok) return fail('Unable to check media usage.', 502);
    if ((await references.json() as unknown[]).length > 0) return fail('This media is attached to one or more posts. Remove those post references first; shared media is protected.', 409);
    const removed = await storageRequest(env, `object/workspace-media/${files[0].storage_path.split('/').map(encodeURIComponent).join('/')}`, { method:'DELETE' });
    if (!removed.ok && removed.status !== 404) return fail('Unable to delete the stored media file.', 502);
    const record = await supabaseFetch(env, `media_assets?id=eq.${mediaId}&workspace_id=eq.${workspaceId}`, { method:'DELETE', headers:{Prefer:'return=minimal'} });
    if (!record.ok) return fail('File was removed from storage but its media record could not be deleted.', 502);
    return json({deleted:true});
  }

  const publishRoute = url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/destinations\/([0-9a-f-]+)\/publish$/i);
  if (publishRoute && request.method === 'POST') {
    const [, workspaceId, destinationId] = publishRoute;
    if (!await isWorkspaceEditor(env, workspaceId, user.id)) return fail('Workspace editor access required.', 403);
    const lookup = await supabaseFetch(env, `post_destinations?select=id,status,retry_count,post_id&workspace_id=eq.${workspaceId}&id=eq.${destinationId}&limit=1`);
    if (!lookup.ok) return fail('Unable to load publishing destination.', 502);
    const rows = await lookup.json() as Array<{id:string;status:string;retry_count:number;post_id:string}>;
    const item = rows[0];
    if (!item) return fail('Destination not found.', 404);
    if (item.status === 'published' || item.status === 'publishing') return fail('This destination has already been published or is currently publishing.', 409);
    const claimed = await supabaseFetch(env, `post_destinations?id=eq.${destinationId}&workspace_id=eq.${workspaceId}&status=eq.${item.status}`, { method:'PATCH', headers:{Prefer:'return=representation'}, body:JSON.stringify({status:'publishing',updated_at:new Date().toISOString()}) });
    if (!claimed.ok || (await claimed.json() as unknown[]).length === 0) return fail('This destination was claimed by another publishing request. Refresh and try again.', 409);
    const attemptNumber = await nextAttemptNumber(env,destinationId);
    try {
      const published = await publishOneDestination(env, workspaceId, destinationId);
      const updated = await supabaseFetch(env, `post_destinations?id=eq.${destinationId}&workspace_id=eq.${workspaceId}`, { method:'PATCH', headers:{Prefer:'return=minimal'}, body:JSON.stringify({status:'published',external_post_id:published.externalPostId,published_at:new Date().toISOString(),error_code:null,error_message:null,retry_count:item.retry_count,updated_at:new Date().toISOString()}) });
      await supabaseFetch(env, 'publishing_attempts', { method:'POST', headers:{Prefer:'return=minimal'}, body:JSON.stringify({destination_id:destinationId,workspace_id:workspaceId,attempt_number:attemptNumber,outcome:'success'}) });
      await updateParentPostStatus(env,workspaceId,item.post_id);
      if (!updated.ok) return fail('The post was published, but its result could not be saved. Do not retry until you check the Page or Instagram account.', 502);
      return json({published:true,externalPostId:published.externalPostId});
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Publishing failed.';
      const uncertain = error instanceof TypeError || /timeout|network|fetch failed|connection reset/i.test(message);
      const permanent = uncertain || ['10','100','190','200','368','551'].includes((error as Error & {code?:string}).code||'') || /not enabled|requires one image|supports Facebook|unsupported|no saved access token|not found|missing its account/i.test(message);
      const retryCount = permanent ? item.retry_count : Math.min(item.retry_count + 1, 3);
      const outcome = permanent ? 'permanent_failure' : 'temporary_failure';
      const nextAttemptAt = permanent || retryCount >= 3 ? null : new Date(Date.now() + Math.min(5 * 3 ** (retryCount-1), 60) * 60 * 1000).toISOString();
      await supabaseFetch(env, `post_destinations?id=eq.${destinationId}&workspace_id=eq.${workspaceId}`, { method:'PATCH', headers:{Prefer:'return=minimal'}, body:JSON.stringify({status:'failed',retry_count:retryCount,next_attempt_at:nextAttemptAt,error_message:message.slice(0,1000),error_code:uncertain?'unknown_outcome':permanent?'permanent':'temporary',updated_at:new Date().toISOString()}) });
      await supabaseFetch(env, 'publishing_attempts', { method:'POST', headers:{Prefer:'return=minimal'}, body:JSON.stringify({destination_id:destinationId,workspace_id:workspaceId,attempt_number:attemptNumber,outcome,error_message:message.slice(0,1000),error_code:uncertain?'unknown_outcome':permanent?'permanent':'temporary'}) });
      await updateParentPostStatus(env,workspaceId,item.post_id);
      if(permanent||retryCount>=3){const title='Post could not be published';await supabaseFetch(env,'notification_events',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({workspace_id:workspaceId,kind:'publishing_failed',title,message:message.slice(0,500)})});await sendFailureEmail(env,workspaceId,title,message);}
      return json({published:false,error:message,retryable:!permanent&&retryCount<3}, permanent?422:502);
    }
  }



  const schedulePost=url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/posts\/([0-9a-f-]+)\/schedule$/i);
  if(schedulePost&&request.method==='PATCH'){
    const [,workspaceId,postId]=schedulePost;
    if(!await isWorkspaceEditor(env,workspaceId,user.id))return fail('Workspace editor access required.',403);
    let body:Record<string,unknown>;try{body=await request.json() as Record<string,unknown>}catch{return fail('Invalid JSON body.')}
    const found=await supabaseFetch(env,`posts?select=id,status,scheduled_at,queue_position&workspace_id=eq.${workspaceId}&id=eq.${postId}&limit=1`);
    if(!found.ok)return fail('Unable to load this post.',502);
    const rows=await found.json() as Array<{id:string;status:string;scheduled_at:string|null;queue_position:number|null}>;
    const post=rows[0];if(!post)return fail('Post not found.',404);
    if(['published','publishing'].includes(post.status))return fail('A post that is already publishing or published cannot be changed.',409);
    const action=String(body.action||'');
    let patch:Record<string,unknown>;
    if(action==='reschedule'){
      const scheduledAt=String(body.scheduled_at||'');
      if(!scheduledAt||!Number.isFinite(Date.parse(scheduledAt))||Date.parse(scheduledAt)<=Date.now())return fail('Choose a future schedule date and time.');
      patch={status:'scheduled',scheduled_at:new Date(scheduledAt).toISOString(),queue_position:null,updated_at:new Date().toISOString()};
    }else if(action==='cancel'){
      patch={status:'draft',scheduled_at:null,queue_position:null,updated_at:new Date().toISOString()};
    }else if(action==='queue'){
      const position=await supabaseFetch(env,`posts?select=queue_position&workspace_id=eq.${workspaceId}&queue_position=not.is.null&order=queue_position.desc&limit=1`);
      const positions=position.ok?await position.json() as Array<{queue_position:number}>:[];
      patch={status:'queued',scheduled_at:null,queue_position:(positions[0]?.queue_position||0)+1,updated_at:new Date().toISOString()};
    }else return fail('Unsupported schedule action.');
    const updated=await supabaseFetch(env,`posts?id=eq.${postId}&workspace_id=eq.${workspaceId}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(patch)});
    if(!updated.ok)return fail('Unable to update the post schedule.',502);
    return json((await updated.json() as Array<Record<string,unknown>>)[0]||{updated:true});
  }

  const bulkDeletePosts = url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/posts$/i);
  if (bulkDeletePosts && request.method === 'DELETE') {
    const workspaceId = bulkDeletePosts[1];
    if (!await isWorkspaceAdmin(env, workspaceId, user.id)) return fail('Workspace administrator access required.', 403);
    let body: { ids?: unknown };
    try { body = await request.json() as typeof body; } catch { return fail('Invalid JSON body.'); }
    const ids = Array.isArray(body.ids) ? [...new Set(body.ids.filter((id): id is string => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 100) : [];
    if (!ids.length || ids.length !== (Array.isArray(body.ids) ? new Set(body.ids).size : 0)) return fail('Select between 1 and 100 valid post records.');
    const response = await supabaseFetch(env, `posts?workspace_id=eq.${workspaceId}&id=in.(${ids.map(encodeURIComponent).join(',')})`, { method: 'DELETE', headers: { Prefer: 'return=representation' } });
    if (!response.ok) return fail('Unable to delete the selected history records.', 502);
    const deleted = await response.json() as unknown[];
    return json({ deleted: deleted.length, mediaRetained: true });
  }

  const deletePost = url.pathname.match(/^\/api\/workspaces\/([0-9a-f-]+)\/posts\/([0-9a-f-]+)$/i);
  if (deletePost && request.method === 'DELETE') {
    const [, workspaceId, postId] = deletePost;
    if (!await isWorkspaceAdmin(env, workspaceId, user.id)) return fail('Workspace administrator access required.', 403);
    const removed = await supabaseFetch(env, `posts?id=eq.${postId}&workspace_id=eq.${workspaceId}`, { method:'DELETE', headers:{Prefer:'return=minimal'} });
    if (!removed.ok) return fail('Unable to delete this post history record.', 502);
    return json({deleted:true,mediaRetained:true});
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
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    if (env.SCHEDULER_ENABLED !== 'true') return;
    ctx.waitUntil(processScheduledQueue(env));
  }
}
