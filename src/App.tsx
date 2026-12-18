import { useEffect, useMemo, useState, type ReactNode } from 'react'
import IntegrationCredentialForm from './components/IntegrationCredentialForm'
import { apiRequest } from './lib/api'
import { useWorkspace } from './components/AuthGate'
import {
  Activity, BarChart3, Bell, CalendarDays, CheckCircle2, ChevronDown, CircleHelp,
  Clock3, FileImage, Gauge, Globe2, Home, Instagram, Mail, Menu,
  MessageSquareText, Plus, Settings, ShieldCheck, Sparkles, SquarePen,
  Upload, Users, X, Zap, Facebook, Database, HardDrive
} from 'lucide-react'

type Section = 'Dashboard' | 'Create Content' | 'Social Accounts' | 'AI Assistant' | 'Content Calendar' | 'Publishing Queue' | 'Media Library' | 'Publishing History' | 'Analytics & Reports' | 'Notifications' | 'Website Integration' | 'Storage Manager' | 'System Health' | 'Backup & Restore' | 'Settings'

const navigation: { label: Section; icon: typeof Home; group: string }[] = [
  { label: 'Dashboard', icon: Home, group: 'Workspace' },
  { label: 'Create Content', icon: SquarePen, group: 'Workspace' },
  { label: 'Social Accounts', icon: Users, group: 'Workspace' },
  { label: 'AI Assistant', icon: Sparkles, group: 'Workspace' },
  { label: 'Content Calendar', icon: CalendarDays, group: 'Publishing' },
  { label: 'Publishing Queue', icon: Clock3, group: 'Publishing' },
  { label: 'Media Library', icon: FileImage, group: 'Publishing' },
  { label: 'Publishing History', icon: Activity, group: 'Insights' },
  { label: 'Analytics & Reports', icon: BarChart3, group: 'Insights' },
  { label: 'Notifications', icon: Bell, group: 'Manage' },
  { label: 'Website Integration', icon: Globe2, group: 'Manage' },
  { label: 'Storage Manager', icon: HardDrive, group: 'Manage' },
  { label: 'System Health', icon: Gauge, group: 'Manage' },
  { label: 'Backup & Restore', icon: ShieldCheck, group: 'Manage' },
  { label: 'Settings', icon: Settings, group: 'Manage' },
]

function App() {
  const [active, setActive] = useState<Section>('Dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [stopPublishing, setStopPublishing] = useState(false)
  const [toast, setToast] = useState('')
  const [settingsTab, setSettingsTab] = useState('Connections')
  const workspace = useWorkspace()
  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get('meta_connection')
    if (!result) return
    notify(result === 'connected' ? 'Meta connected. Your Facebook Pages and linked Instagram accounts are ready.' : result === 'no_accounts' ? 'Meta authorization succeeded, but no eligible Facebook Pages were found.' : 'Meta connection did not complete. Check your Meta app settings and try again.')
    const cleanUrl = new URL(window.location.href); cleanUrl.searchParams.delete('meta_connection'); window.history.replaceState({}, '', cleanUrl.toString())
  }, [])
  const [businessName, setBusinessName] = useState(workspace?.name || 'My workspace')

  const groups = useMemo(() => [...new Set(navigation.map(n => n.group))], [])
  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }

  return <div className="app-shell">
    <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <div className="brand">
        <div className="brand-mark">E</div>
        <div><strong>EDDYMAN</strong><span>SOCIAL MANAGER</span></div>
        <button className="icon-button mobile-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={18}/></button>
      </div>
      <div className="workspace-switch">
        <div className="workspace-avatar">ET</div>
        <div className="workspace-label"><strong>{businessName}</strong><span>Current workspace</span></div>
        <ChevronDown size={15}/>
      </div>
      <nav className="nav">
        {groups.map(group => <div className="nav-group" key={group}>
          <div className="nav-caption">{group}</div>
          {navigation.filter(n => n.group === group).map(item => {
            const Icon = item.icon
            return <button key={item.label} className={`nav-item ${active === item.label ? 'active' : ''}`} onClick={() => { setActive(item.label); setSidebarOpen(false) }}>
              <Icon size={17}/><span>{item.label}</span>
              {item.label === 'Notifications' && <i className="nav-dot"/>}
            </button>
          })}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="plan-card"><div className="plan-icon"><Zap size={15}/></div><strong>Free-tier mode</strong><p>Usage-aware controls are planned to prevent unexpected charges.</p><span className="plan-status"><i/> No paid upgrades</span></div>
        <button className="profile-row" onClick={() => setActive('Settings')}><div className="profile-avatar">E</div><div><strong>Administrator</strong><span>Workspace owner</span></div><Settings size={16}/></button>
      </div>
    </aside>

    <main className="main-area">
      <header className="topbar">
        <div className="top-left"><button className="icon-button menu-button" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu/></button><div className="breadcrumb">Workspace <span>/</span> <strong>{active}</strong></div></div>
        <div className="top-actions"><div className="status-pill"><span/> Setup in progress</div><button className="icon-button" aria-label="Help" onClick={() => notify('Setup guidance will appear here.')}><CircleHelp size={18}/></button><button className="icon-button notification-button" aria-label="Notifications" onClick={() => setActive('Notifications')}><Bell size={18}/></button><div className="top-avatar">E</div></div>
      </header>

      <div className="page-content">
        {active === 'Dashboard' ? <Dashboard workspaceId={workspace?.id||''} stopPublishing={stopPublishing} setStopPublishing={setStopPublishing} setActive={setActive} notify={notify}/> :
          active === 'Settings' ? <SettingsPage workspaceId={workspace?.id||""} settingsTab={settingsTab} setSettingsTab={setSettingsTab} businessName={businessName} setBusinessName={setBusinessName} notify={notify}/> :
          active === 'Create Content' && workspace ? <CreatePage workspaceId={workspace.id} notify={notify}/> :
          active === 'Social Accounts' && workspace ? <SocialAccountsPage workspaceId={workspace.id} notify={notify}/> :
          active === 'Publishing History' && workspace ? <PublishingHistoryPage workspaceId={workspace.id} notify={notify}/> :
          active === 'Media Library' && workspace ? <MediaLibraryPage workspaceId={workspace.id} notify={notify}/> :
          active === 'Notifications' && workspace ? <NotificationsPage workspaceId={workspace.id}/> :
          active === 'Publishing Queue' && workspace ? <PublishingQueuePage workspaceId={workspace.id} notify={notify}/> :
          <ModulePage active={active} setActive={setActive} notify={notify}/>}
      </div>
      {toast && <div className="toast"><CheckCircle2 size={17}/>{toast}</div>}
    </main>
  </div>
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function Dashboard({ workspaceId, stopPublishing, setStopPublishing, setActive, notify }: { workspaceId:string; stopPublishing: boolean; setStopPublishing: (v:boolean)=>void; setActive:(v:Section)=>void; notify:(v:string)=>void }) {
  const [queue,setQueue]=useState<{automatic_enabled:boolean;emergency_stop:boolean;shared_daily_limit:number;per_account_daily_limit:number;publishing_days:number[];timezone:string}>({automatic_enabled:false,emergency_stop:false,shared_daily_limit:3,per_account_daily_limit:2,publishing_days:[1,2,3,4,5],timezone:'Africa/Kampala'})
  useEffect(()=>{if(!workspaceId)return;void apiRequest<typeof queue>('/api/workspaces/'+workspaceId+'/queue-settings').then(value=>{setQueue(value);setStopPublishing(value.emergency_stop)}).catch(()=>{})},[workspaceId])
  const toggleEmergency=async()=>{const next=!stopPublishing;const updated={...queue,emergency_stop:next};setQueue(updated);setStopPublishing(next);try{await apiRequest('/api/workspaces/'+workspaceId+'/queue-settings',{method:'PUT',body:JSON.stringify(updated)});notify(next?'Emergency stop enabled. Automatic publishing is paused.':'Emergency stop lifted. Automatic publishing may resume.')}catch(e){setQueue(queue);setStopPublishing(!next);notify(e instanceof Error?e.message:'Unable to update emergency stop.')}}
  return <>
    <PageHeading eyebrow="OVERVIEW" title="Good evening, Administrator" description="Your social publishing workspace at a glance." action={<button className={`button ${stopPublishing ? 'button-danger' : 'button-outline'}`} onClick={()=>void toggleEmergency()}><Zap size={16}/>{stopPublishing ? 'Resume publishing' : 'Emergency stop'}</button>}/>
    <div className="welcome-banner"><div className="welcome-copy"><div className="banner-kicker"><Sparkles size={14}/> YOUR SOCIAL WORKSPACE</div><h2>Plan smarter. Publish consistently.</h2><p>Connect your social accounts and complete setup to start managing your content from one place.</p><button className="button button-white" onClick={() => setActive('Social Accounts')}>Connect social accounts <span>→</span></button></div><div className="banner-art"><div className="art-ring ring-one"/><div className="art-ring ring-two"/><div className="social-orb fb"><Facebook size={27}/></div><div className="social-orb ig"><Instagram size={27}/></div><div className="social-orb spark"><Sparkles size={23}/></div></div></div>
    {stopPublishing && <div className="warning-strip"><Zap size={17}/><div><strong>Emergency stop is active</strong><span>Automatic queue publishing is paused. Your scheduled posts remain saved.</span></div></div>}
    <div className="metric-grid">
      <Metric icon={CalendarDays} label="Scheduled posts" value="—" note="Connect services to begin" tone="blue"/>
      <Metric icon={Clock3} label="In publishing queue" value="—" note="No queue data yet" tone="purple"/>
      <Metric icon={CheckCircle2} label="Published today" value="—" note="Waiting for connection" tone="green"/>
      <Metric icon={Activity} label="Needs attention" value="—" note="No live status available" tone="orange"/>
    </div>
    <div className="dashboard-grid">
      <section className="panel setup-panel"><div className="panel-heading"><div><h3>Get your workspace ready</h3><p>Complete these connections before publishing.</p></div><span className="muted-count">0 / 4</span></div>
        <SetupItem icon={Database} title="Connect Supabase" text="Configure the secure application database." onClick={() => setActive('Settings')}/>
        <SetupItem icon={Facebook} title="Connect Meta" text="Add Meta app credentials and authorise accounts." onClick={() => setActive('Social Accounts')}/>
        <SetupItem icon={Sparkles} title="Configure an AI provider" text="Optional: add Gemini or another supported key." onClick={() => setActive('Settings')}/>
        <SetupItem icon={Mail} title="Configure failure email" text="Optional: receive email only when publishing fails." onClick={() => setActive('Settings')}/>
      </section>
      <section className="panel"><div className="panel-heading"><div><h3>Upcoming schedule</h3><p>Your next scheduled content will appear here.</p></div><button className="text-button" onClick={() => setActive('Content Calendar')}>View calendar →</button></div><div className="empty-state"><div className="empty-icon"><CalendarDays size={23}/></div><strong>No scheduled posts yet</strong><span>Create a post and choose a date to see it here.</span><button className="button button-outline button-small" onClick={() => setActive('Create Content')}><Plus size={15}/> Create a post</button></div></section>
    </div>
    <div className="bottom-grid"><div className="panel mini-panel"><div className="mini-icon"><Gauge size={18}/></div><div><strong>System health</strong><span>Live checks become available after backend setup.</span></div><button className="arrow-button" onClick={() => setActive('System Health')}>→</button></div><div className="panel mini-panel"><div className="mini-icon"><HardDrive size={18}/></div><div><strong>Storage monitor</strong><span>Database and media usage will be shown separately.</span></div><button className="arrow-button" onClick={() => setActive('Storage Manager')}>→</button></div></div>
  </>
}
function Metric({icon:Icon,label,value,note,tone}:{icon:typeof Home;label:string;value:string;note:string;tone:string}) { return <div className="metric-card"><div className={`metric-icon ${tone}`}><Icon size={18}/></div><div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-note">{note}</div></div> }
function SetupItem({icon:Icon,title,text,onClick}:{icon:typeof Home;title:string;text:string;onClick:()=>void}) { return <button className="setup-item" onClick={onClick}><div className="setup-icon"><Icon size={17}/></div><div><strong>{title}</strong><span>{text}</span></div><span className="setup-arrow">→</span></button> }

const settingTabs = ['Connections','Business profile','Publishing rules','AI providers','Email & alerts','Security','Website widgets','Backups']
function SettingsPage({workspaceId,settingsTab,setSettingsTab,businessName,setBusinessName,notify}:{workspaceId:string;settingsTab:string;setSettingsTab:(v:string)=>void;businessName:string;setBusinessName:(v:string)=>void;notify:(v:string)=>void}) {
  const [timezone,setTimezone] = useState('Africa/Kampala')
  const [dailyLimit,setDailyLimit] = useState('3')
  const [maxPerAccount,setMaxPerAccount] = useState('2')
  const [publishingDays,setPublishingDays] = useState(['Mon','Tue','Wed','Thu','Fri'])
  const [automaticEnabled,setAutomaticEnabled] = useState(false)
  const [emergencyStop,setEmergencyStop] = useState(false)
  useEffect(()=>{if(!workspaceId)return;void apiRequest<{timezone:string;shared_daily_limit:number;per_account_daily_limit:number;publishing_days:number[];automatic_enabled:boolean;emergency_stop:boolean}>('/api/workspaces/'+workspaceId+'/queue-settings').then(q=>{setTimezone(q.timezone);setDailyLimit(String(q.shared_daily_limit));setMaxPerAccount(String(q.per_account_daily_limit));setPublishingDays(q.publishing_days.map(d=>['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][d-1]||'Mon'));setAutomaticEnabled(q.automatic_enabled);setEmergencyStop(q.emergency_stop)}).catch(()=>{})},[workspaceId])
  const toggleDay = (d:string) => setPublishingDays(publishingDays.includes(d) ? publishingDays.filter(x=>x!==d) : [...publishingDays,d])
  const saveQueue=async()=>{try{await apiRequest('/api/workspaces/'+workspaceId+'/queue-settings',{method:'PUT',body:JSON.stringify({automatic_enabled:automaticEnabled,emergency_stop:emergencyStop,shared_daily_limit:Number(dailyLimit),per_account_daily_limit:Number(maxPerAccount),publishing_days:publishingDays.map(d=>['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(d)+1),timezone})});notify('Publishing rules saved securely.')}catch(e){notify(e instanceof Error?e.message:'Unable to save publishing rules.')}}
  return <>
    <PageHeading eyebrow="WORKSPACE CONFIGURATION" title="Settings" description="Configure this workspace without editing application source code."/>
    <div className="settings-layout"><aside className="settings-nav">{settingTabs.map(t=><button key={t} className={settingsTab===t?'selected':''} onClick={()=>setSettingsTab(t)}>{t}</button>)}</aside>
      <div className="settings-content">
        {settingsTab==='Connections' && <>
          <div className="section-title"><div><h2>External connections</h2><p>Each workspace manages its own provider credentials. Values are encrypted by the backend and never returned to the browser.</p></div></div>
          <div className="connection-card"><div className="connection-head"><div className="connection-logo supa"><Database size={20}/></div><div><strong>Platform Supabase bootstrap</strong><span>Core application database used to load the dashboard and tenant settings</span></div><span className="tag tag-muted">Deployment-level</span></div><p className="card-description">The platform project's URL, browser-safe publishable key, service-role key and encryption key are provisioned during installation. The service-role and encryption keys belong only in Cloudflare Worker secrets. Changing the core project requires a controlled data migration and redeployment; it cannot be safely changed by editing a setting stored in that same database.</p></div>
          <IntegrationCredentialForm provider="supabase_tenant" title="Business Supabase connection" description="Optional separate Supabase project for this business workspace." fields={[{key:"project_url",label:"Supabase Project URL",placeholder:"https://your-project.supabase.co"},{key:"publishable_key",label:"Publishable / anon key",placeholder:"sb_publishable_… or anon key"},{key:"service_role_key",label:"Service-role / secret key",placeholder:"Paste server-side secret key",secret:true}]}/>
          <IntegrationCredentialForm provider="meta" title="Meta developer app" description="Facebook Pages and Instagram publishing credentials. Set the callback to your Worker URL ending in /api/meta/callback." fields={[{key:"app_id",label:"Meta App ID",placeholder:"Enter Meta App ID"},{key:"app_secret",label:"Meta App Secret",placeholder:"Paste Meta App Secret",secret:true},{key:"api_version",label:"Graph API version",placeholder:"v27.0"},{key:"redirect_uri",label:"OAuth redirect URI",placeholder:"https://your-worker.workers.dev/api/meta/callback"}]}/>
          <div className="inline-note"><ShieldCheck size={16}/> The callback URL must exactly match the URL registered in your Meta Developer app. After saving these settings, use Social Accounts → Connect Meta account to authorize Facebook Pages and linked Instagram professional accounts.</div>
        </>}{settingsTab==='Business profile' && <><div className="section-title"><div><h2>Business identity</h2><p>Workspace-specific details. No business identity is compiled into the app.</p></div></div><div className="form-card"><label className="field"><span>Business / workspace name</span><input value={businessName} onChange={e=>setBusinessName(e.target.value)}/></label><label className="field"><span>Business website</span><input placeholder="https://example.com"/></label><div className="field-grid"><label className="field"><span>Business email</span><input placeholder="hello@example.com"/></label><label className="field"><span>Business phone</span><input placeholder="+256 …"/></label></div><label className="field"><span>Timezone</span><select value={timezone} onChange={e=>setTimezone(e.target.value)}><option>Africa/Kampala</option><option>Africa/Nairobi</option><option>UTC</option><option>Europe/London</option></select></label><button className="button button-primary" onClick={()=>notify('Profile form is ready; saving will be enabled with database connection.')}>Save profile</button></div></>}
        {settingsTab==='Publishing rules' && <><div className="section-title"><div><h2>Publishing limits</h2><p>Control queue behaviour without changing source code.</p></div></div><div className="form-card"><div className="field-grid"><label className="field"><span>Shared daily maximum</span><input type="number" min="1" value={dailyLimit} onChange={e=>setDailyLimit(e.target.value)}/></label><label className="field"><span>Maximum per account per day</span><input type="number" min="1" value={maxPerAccount} onChange={e=>setMaxPerAccount(e.target.value)}/></label></div><div className="field"><span>Allowed publishing days</span><div className="day-picker">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><button key={d} className={publishingDays.includes(d)?'day-active':''} onClick={()=>toggleDay(d)}>{d}</button>)}</div></div><label className="field"><span>Timezone</span><select value={timezone} onChange={e=>setTimezone(e.target.value)}><option>Africa/Kampala</option><option>UTC</option></select></label><label className="security-row"><input type="checkbox" checked={automaticEnabled} onChange={e=>setAutomaticEnabled(e.target.checked)}/><div><strong>Enable automatic queue publishing</strong><span>Scheduled posts and queued posts are processed by the Worker Cron. The deployment scheduler flag must also be enabled after live tests.</span></div></label><div className="inline-note"><Clock3 size={16}/> Missed posts will be held for the next permitted slot, not discarded. Emergency stop: {emergencyStop?'ON':'OFF'}.</div><button className="button button-primary" onClick={()=>void saveQueue()}>Save publishing rules</button></div></>}
        {settingsTab==='AI providers' && <>
          <div className="section-title"><div><h2>AI provider settings</h2><p>AI is optional. Publishing continues when AI is unavailable or out of quota.</p></div></div>
          <IntegrationCredentialForm provider="ai_gemini" title="Google Gemini" description="Gemini API key and preferred model." fields={[{key:"api_key",label:"Gemini API key",placeholder:"Paste Gemini API key",secret:true},{key:"model",label:"Model name",placeholder:"Enter a supported Gemini model"}]}/>
          <IntegrationCredentialForm provider="ai_openai_compatible" title="OpenAI-compatible provider" description="Optional alternative provider with a compatible API." fields={[{key:"api_key",label:"Provider API key",placeholder:"Paste provider API key",secret:true},{key:"base_url",label:"API base URL",placeholder:"https://api.example.com/v1"},{key:"model",label:"Model name",placeholder:"Provider-supported model"}]}/>
          <div className="inline-note"><Sparkles size={16}/> Provider availability, free quotas and model access depend on the provider. Fallbacks and usage limits will be configured in AI preferences.</div>
        </>}{settingsTab==='Email & alerts' && <>
          <div className="section-title"><div><h2>Email and notifications</h2><p>Email is reserved for failed publishing only.</p></div></div>
          <IntegrationCredentialForm provider="email" title="Resend email alerts" description="Optional Resend API connection for failure-only email alerts." fields={[{key:"api_key",label:"Resend API key",placeholder:"re_…",secret:true},{key:"sender_email",label:"Verified sender email",placeholder:"notifications@yourdomain.com"},{key:"recipient_email",label:"Failure notification recipient",placeholder:"you@example.com"}]}/>
          <div className="inline-note"><Bell size={16}/> Success emails, routine reminders and queue-empty emails are disabled by design. Email delivery may require sender-domain verification and is optional.</div>
        </>}{settingsTab==='Security' && <><div className="section-title"><div><h2>Security and access</h2><p>Controls for the current administrator and future workspace roles.</p></div></div><div className="form-card"><div className="security-row"><ShieldCheck/><div><strong>Workspace isolation</strong><span>Tenant-scoped data access and row-level security.</span></div><span className="tag tag-muted">Backend required</span></div><div className="security-row"><Database/><div><strong>Credential encryption</strong><span>Server-side encryption using a deployment secret.</span></div><span className="tag tag-muted">Backend required</span></div><div className="security-row"><Users/><div><strong>Role-based access</strong><span>Single administrator now; future workspace roles supported.</span></div><span className="tag tag-muted">Planned</span></div><div className="inline-note">Never share privileged keys in chat, browser code, GitHub commits or public website embeds.</div></div></>}
        {settingsTab==='Website widgets' && <><div className="section-title"><div><h2>Website integrations</h2><p>Publish selected posts on owned websites and embed authorised management access.</p></div></div><div className="form-card"><label className="field"><span>Allowed website domains</span><textarea placeholder="example.com&#10;www.example.com"/></label><div className="inline-note"><Globe2 size={16}/> Public feed keys are revocable and restricted by allowed domains. No Meta or AI secrets appear in embed code.</div><button className="button button-outline" onClick={()=>notify('Widget key creation will be enabled with the backend.')}>Create public feed widget</button></div></>}
        {settingsTab==='Backups' && <><div className="section-title"><div><h2>Backup and restore</h2><p>Export workspace data and restore it when needed.</p></div></div><div className="form-card"><div className="inline-note"><ShieldCheck size={16}/> Backups exclude raw Meta tokens and API secrets. External connections must be re-authorised or securely restored.</div><button className="button button-outline" onClick={()=>notify('Backup export requires database and storage connections.')}>Create backup</button><button className="button button-outline" onClick={()=>notify('Choose a verified backup file after backend setup.')}>Restore from backup</button></div></>}
      </div>
    </div>
  </>
}

function CreatePage({workspaceId,notify}:{workspaceId:string;notify:(v:string)=>void}) {
  const [type,setType] = useState('Text-only')
  const [caption,setCaption] = useState('')
  const [title,setTitle] = useState('')
  const [category,setCategory] = useState('General Marketing')
  const [accounts,setAccounts] = useState<Array<{id:string;platform:string;account_name:string;status:string}>>([])
  const [selected,setSelected] = useState<string[]>([])
  const [media,setMedia] = useState<Array<{id:string;file_name:string;mime_type:string;media_type:string;file_size:number;preview_url?:string}>>([])
  const [selectedMedia,setSelectedMedia] = useState<string[]>([])
  const [scheduledAt,setScheduledAt] = useState('')
  const [busy,setBusy] = useState(false)
  const [showPreview,setShowPreview] = useState(false)
  const [error,setError] = useState('')
  useEffect(()=>{ void Promise.all([
    apiRequest<typeof accounts>('/api/workspaces/'+workspaceId+'/social-accounts'),
    apiRequest<typeof media>('/api/workspaces/'+workspaceId+'/media')
  ]).then(([a,m])=>{setAccounts(a.filter(x=>x.status==='connected'));setMedia(m)}).catch(e=>setError(e instanceof Error?e.message:'Unable to load publishing setup.')) },[workspaceId])
  const upload = async (file?:File) => {
    if(!file)return
    setBusy(true);setError('')
    try {
      const form=new FormData();form.append('file',file);form.append('category',category)
      const item=await apiRequest<typeof media[number]>('/api/workspaces/'+workspaceId+'/media',{method:'POST',body:form})
      setMedia(old=>[item,...old]);setSelectedMedia(old=>[...old,item.id]);setType('Single image')
      notify('Media uploaded securely.')
    } catch(e){setError(e instanceof Error?e.message:'Media upload failed.')}
    finally{setBusy(false)}
  }
  const toggle=(id:string)=>setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])
  const toggleMedia=(id:string)=>setSelectedMedia(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id])
  const publish = async (mode:'now'|'schedule'|'queue'|'draft') => {
    setBusy(true);setError('')
    try {
      if(mode!=='draft' && selected.length===0) throw new Error('Select at least one Facebook Page or Instagram account.')
      const chosenMedia=selectedMedia.map(id=>media.find(item=>item.id===id)).filter(Boolean)
      if(type==='Single image' && (chosenMedia.length!==1||chosenMedia[0]?.media_type!=='image')) throw new Error('Select exactly one image.')
      if(type==='Carousel' && (chosenMedia.length<2||chosenMedia.length>10||chosenMedia.some(item=>item?.media_type!=='image'))) throw new Error('Choose 2–10 images for a carousel.')
      if(['Video','Instagram Reel','Facebook Reel','Instagram Story'].includes(type) && (chosenMedia.length!==1||((type==='Instagram Story')?false:chosenMedia[0]?.media_type!=='video'))) throw new Error(type==='Instagram Story'?'Choose one image or video for the Story.':'Choose one video file.')
      if(type==='Text-only' && selected.some(id=>accounts.find(a=>a.id===id)?.platform==='instagram')) throw new Error('Instagram requires media. Remove Instagram or choose an image, carousel or video.')
      if(type==='Instagram Reel' && selected.some(id=>accounts.find(a=>a.id===id)?.platform!=='instagram')) throw new Error('Instagram Reels can only be sent to Instagram accounts.')
      if(type==='Facebook Reel' && selected.some(id=>accounts.find(a=>a.id===id)?.platform!=='facebook')) throw new Error('Facebook Reels can only be sent to Facebook Pages.')
      if(type==='Instagram Story' && selected.some(id=>accounts.find(a=>a.id===id)?.platform!=='instagram')) throw new Error('Instagram Stories can only be sent to Instagram accounts.')
      const destinations=selected.map(id=>({socialAccountId:id,destination:type==='Instagram Reel'||type==='Facebook Reel'?'reel':type==='Instagram Story'?'story':'feed'}))
      const when=mode==='now'?new Date().toISOString():mode==='schedule'?new Date(scheduledAt).toISOString():null
      if(mode==='schedule'&&(!scheduledAt||!Number.isFinite(Date.parse(scheduledAt))||Date.parse(scheduledAt)<=Date.now())) throw new Error('Choose a future date and time.')
      const created=await apiRequest<{postId:string;destinationIds:string[]}>('/api/workspaces/'+workspaceId+'/posts',{method:'POST',body:JSON.stringify({title,contentType:type==='Text-only'?'text':type==='Single image'?'image':type==='Carousel'?'carousel':type==='Instagram Reel'||type==='Facebook Reel'?'reel':type==='Instagram Story'?'story':'video',caption,category,status:mode==='draft'?'draft':mode==='queue'?'queued':'scheduled',scheduledAt:when,destinations,mediaIds:selectedMedia})})
      if(mode==='now'){
        const results=[]
        for(const id of created.destinationIds){
          try{results.push(await apiRequest<{published:boolean;error?:string}>('/api/workspaces/'+workspaceId+'/destinations/'+id+'/publish',{method:'POST'}))}
          catch(e){results.push({published:false,error:e instanceof Error?e.message:'Publishing failed.'})}
        }
        const success=results.filter(x=>x.published).length
        notify(success+' destination(s) published; '+(results.length-success)+' need attention.')
      } else notify(mode==='draft'?'Draft saved.':mode==='queue'?'Added to the automatic publishing queue.':'Post scheduled in the workspace.')
      setCaption('');setTitle('');setSelectedMedia([]);setShowPreview(false)
    } catch(e){setError(e instanceof Error?e.message:'Unable to save this post.')}
    finally{setBusy(false)}
  }
  const allowedForType=accounts.filter(a=>type==='Text-only'?a.platform==='facebook':type==='Instagram Reel'||type==='Instagram Story'?a.platform==='instagram':type==='Facebook Reel'?a.platform==='facebook':true)
  return <>
    <PageHeading eyebrow="CONTENT STUDIO" title="Create content" description="Choose your own accounts and media format. Available publishing formats are validated separately for each platform."/>
    <div className="composer-grid"><section className="panel composer-panel">
      <h3>1. Content format</h3><div className="type-grid">
        {['Text-only','Single image','Carousel','Video','Facebook Reel','Instagram Reel','Instagram Story'].map(t=><button key={t} className={type===t?'type-option type-selected':'type-option'} onClick={()=>setType(t)}>{t==='Text-only'?<MessageSquareText size={18}/>:<FileImage size={18}/>}<span>{t}</span></button>)}
      </div><div className="composer-divider"/>
      <h3>2. Media library</h3>
      <label className="upload-area"><Upload size={23}/><strong>{busy?'Working…':'Choose media to upload'}</strong><span>JPEG/PNG/WebP/GIF images and MP4/MOV videos · maximum 50 MB each</span><input type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime" multiple hidden disabled={busy} onChange={e=>{const files=Array.from(e.target.files||[]);void (async()=>{for(const file of files)await upload(file)})()}}/></label>
      {media.length>0&&<div className="destination-list">{media.map(m=><button type="button" key={m.id} className={selectedMedia.includes(m.id)?'destination selected-destination':'destination'} onClick={()=>toggleMedia(m.id)}>{m.preview_url&&m.media_type==='image'?<img src={m.preview_url} alt={m.file_name} style={{width:44,height:44,objectFit:'cover',borderRadius:8}}/>:<span className="destination-icon"><FileImage size={17}/></span>}<span>{m.file_name}<small>{m.media_type==='video'?'Video':'Image'} · {m.mime_type}</small></span><small>{(m.file_size/1024/1024).toFixed(2)} MB</small><span>{selectedMedia.includes(m.id)?'✓':'Select'}</span></button>)}</div>}
      <div className="composer-divider"/><label className="field"><span>Post title (optional)</span><input value={title} onChange={e=>setTitle(e.target.value)} maxLength={160}/></label>
      <label className="field"><span>Caption</span><textarea rows={6} value={caption} onChange={e=>setCaption(e.target.value)} maxLength={2200} placeholder="Write your caption here…"/></label>
      <label className="field"><span>Category</span><select value={category} onChange={e=>setCategory(e.target.value)}>{['Auto Timetable System','School Website Development','Company Updates','Promotions and Offers','Educational Content','General Marketing'].map(x=><option key={x}>{x}</option>)}</select></label>
    </section>
    <section className="panel destination-panel"><h3>3. Select publishing accounts</h3><p className="helper-text">Each account is an independent destination. AI does not select accounts.</p>
      {accounts.length===0?<div className="empty-state"><strong>No connected accounts</strong><span>Connect a Facebook Page or Instagram professional account first.</span></div>:<div className="destination-list">{allowedForType.map(a=><button type="button" key={a.id} className={selected.includes(a.id)?'destination selected-destination':'destination'} onClick={()=>toggle(a.id)}><span className={a.platform==='facebook'?'destination-icon fb-small':'destination-icon ig-small'}>{a.platform==='facebook'?<Facebook size={17}/>:<Instagram size={17}/>}</span><span>{a.account_name}<small>{a.platform==='facebook'?'Facebook Page':'Instagram professional account'} · Feed</small></span><span className="checkmark">{selected.includes(a.id)?'✓':'+'}</span></button>)}</div>}
      <div className="composer-divider"/><h3>4. Save or publish</h3>
      <label className="field"><span>Schedule date and time</span><input type="datetime-local" value={scheduledAt} onChange={e=>setScheduledAt(e.target.value)}/></label>
      {error&&<div className="auth-error">{error}</div>}
      <button className="button button-primary full-button" disabled={busy} onClick={()=>setShowPreview(true)}>Preview post</button>
      <button className="button button-outline full-button" disabled={busy} onClick={()=>void publish('draft')}>Save draft</button>
      {showPreview&&<div className="form-card" style={{marginTop:16}}>
        <div className="section-title"><div><h3>Post preview</h3><p>Review the content and selected destinations before publishing.</p></div></div>
        <strong>{title||'Untitled post'}</strong><div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:10}}>{selectedMedia.map(id=>media.find(m=>m.id===id)).filter(m=>m?.preview_url).map(m=><img key={m!.id} src={m!.preview_url} alt={m!.file_name} style={{width:96,height:96,objectFit:'cover',borderRadius:8}}/>)}</div><p style={{whiteSpace:'pre-wrap'}}>{caption||'No caption added.'}</p>
        <small>Format: {type} · Media: {selectedMedia.map(id=>media.find(m=>m.id===id)?.file_name).filter(Boolean).join(', ')||'None'}</small>
        <div className="destination-list" style={{marginTop:10}}>{selected.map(id=>accounts.find(a=>a.id===id)).filter(Boolean).map(a=><div className="destination" key={a!.id}><span>{a!.platform==='facebook'?'Facebook':'Instagram'} · {a!.account_name}</span><span>{type==='Instagram Reel'||type==='Facebook Reel'?'Reel':type==='Instagram Story'?'Story':'Feed'}</span></div>)}</div>
        {scheduledAt&&<p><small>Selected schedule: {new Date(scheduledAt).toLocaleString()}</small></p>}
        <button className="button button-primary full-button" disabled={busy} onClick={()=>void publish('now')}>{busy?'Publishing…':'Confirm and publish now'}</button>
        <button className="button button-outline full-button" disabled={busy} onClick={()=>void publish('schedule')}>Confirm and schedule</button>
        <button className="button button-outline full-button" disabled={busy} onClick={()=>void publish('queue')}>Add to automatic queue</button>
        <button className="text-button" onClick={()=>setShowPreview(false)}>Back to edit</button>
      </div>}
      <p className="fine-print">Facebook supports text, image, carousel and video Feed posts, plus Reels. Instagram supports image, carousel, video, Reels and Stories. Facebook Stories are not currently supported.</p>
    </section></div>
  </>
}

function SocialAccountsPage({workspaceId,notify}:{workspaceId:string;notify:(v:string)=>void}) {
  const [accounts,setAccounts] = useState<Array<{id:string;platform:string;external_account_id:string;account_name:string;account_type:string|null;status:string}>>([])
  const [loading,setLoading] = useState(true)
  const [connecting,setConnecting] = useState(false)
  const [testing,setTesting] = useState(false)
  const [testReport,setTestReport] = useState<{tested:number;passed:number;failed:number;results:Array<{id:string;platform:string;name:string;ok:boolean;error:string|null}>}|null>(null)
  const [error,setError] = useState('')
  const refresh = async () => {
    setLoading(true); setError('')
    try { setAccounts(await apiRequest<typeof accounts>(`/api/workspaces/${workspaceId}/social-accounts`)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to load social accounts.') }
    finally { setLoading(false) }
  }
  useEffect(() => { void refresh() }, [workspaceId])
  const connect = async () => {
    setConnecting(true); setError('')
    try {
      const result = await apiRequest<{authorizationUrl:string}>(`/api/workspaces/${workspaceId}/meta/connect`, {method:'POST'})
      window.location.assign(result.authorizationUrl)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unable to start Meta authorization.'
      setError(message); notify(message); setConnecting(false)
    }
  }
  const testConnection = async () => {
    setTesting(true); setError(''); setTestReport(null)
    try {
      const report = await apiRequest<NonNullable<typeof testReport>>(`/api/workspaces/${workspaceId}/meta/test`, {method:'POST'})
      setTestReport(report)
      notify(report.failed===0 ? `Meta connection test passed for ${report.passed} account(s).` : `Meta test: ${report.passed} passed, ${report.failed} need attention.`)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Meta connection test failed.'
      setError(message); notify(message)
    } finally { setTesting(false) }
  }
  const disconnect = async (accountId:string, accountName:string) => {
    if (!window.confirm(`Disconnect ${accountName} from this workspace?`)) return
    try {
      await apiRequest(`/api/workspaces/${workspaceId}/social-accounts/${accountId}`, {method:'DELETE'})
      notify(`${accountName} disconnected.`)
      await refresh()
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unable to disconnect this account.'
      setError(message); notify(message)
    }
  }
  return <>
    <PageHeading eyebrow="CHANNEL CONNECTIONS" title="Social accounts" description="Connect Facebook Pages and Instagram professional accounts you are authorised to publish to." action={<div className="page-actions"><button className="button button-outline" onClick={()=>void testConnection()} disabled={testing||loading||accounts.length===0}>{testing?'Testing…':'Test connection'}</button><button className="button button-primary" onClick={connect} disabled={connecting}><Facebook size={16}/>{connecting?'Connecting…':'Connect Meta account'}</button></div>}/>
    <div className="panel" style={{padding:24}}>
      <div className="panel-heading"><div><h3>Connected destinations</h3><p>Accounts are discovered from the Meta profile you authorise.</p></div><button className="button button-outline button-small" onClick={()=>void refresh()} disabled={loading}>Refresh</button></div>
      {error&&<div className="auth-error">{error}</div>}
      {testReport&&<div className={testReport.failed===0?'success-message':'warning-strip'} style={{margin:'14px 0',padding:14}}>
        <strong>Connection test: {testReport.passed} passed, {testReport.failed} failed</strong>
        <div className="destination-list" style={{marginTop:10}}>{testReport.results.map(item=><div className="destination" key={item.id}>
          <span>{item.platform==='facebook'?'Facebook':'Instagram'} · {item.name}</span>
          <span className={item.ok?'tag tag-success':'tag tag-muted'}>{item.ok?'Connected':'Needs attention'}</span>
          {item.error&&<small>{item.error}</small>}
        </div>)}</div>
      </div>}
      {loading?<div className="empty-state"><div className="spinner"/><span>Loading connected accounts…</span></div>:accounts.length===0?<div className="empty-state"><div className="empty-icon"><Users size={23}/></div><strong>No social accounts connected yet</strong><span>Save your Meta App ID, App Secret and callback URL in Settings, then connect your account.</span><button className="button button-outline button-small" onClick={()=>notify('Open Settings → Connections and save your Meta developer app details.')}>Meta setup guidance</button></div>:
        <div className="destination-list">{accounts.map(account=><div className="destination" key={account.id}><span className={account.platform==='facebook'?'destination-icon fb-small':'destination-icon ig-small'}>{account.platform==='facebook'?<Facebook size={17}/>:<Instagram size={17}/>}</span><span><strong>{account.account_name}</strong><small>{account.platform==='facebook'?'Facebook Page':'Instagram professional account'} · {account.status}</small></span><span className="tag tag-success">{account.status}</span><button className="text-button" onClick={()=>void disconnect(account.id,account.account_name)}>Disconnect</button></div>)}</div>}
    </div>
    <div className="inline-note" style={{marginTop:16}}><ShieldCheck size={16}/> Meta tokens are stored encrypted on the server and are never sent to the browser. Instagram consumer accounts are not supported by this connection method.</div>
  </>
}





function PublishingQueuePage({workspaceId,notify}:{workspaceId:string;notify:(v:string)=>void}) {
  type Post={id:string;title:string|null;caption:string;content_type:string;status:string;created_at:string;scheduled_at:string|null;queue_position:number|null;post_destinations:Array<{id:string;destination:string;status:string;social_accounts?:{platform:string;account_name:string}|null}>}
  const [posts,setPosts]=useState<Post[]>([])
  const [times,setTimes]=useState<Record<string,string>>({})
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const localInput=(value:string|null)=>{if(!value)return '';const date=new Date(value);return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)}
  const refresh=async()=>{setLoading(true);setError('');try{const all=await apiRequest<Post[]>('/api/workspaces/'+workspaceId+'/posts?offset=0');setPosts(all.filter(p=>['scheduled','queued','failed','partial_failure'].includes(p.status)));setTimes(Object.fromEntries(all.filter(p=>p.scheduled_at).map(p=>[p.id,localInput(p.scheduled_at)])))}catch(e){setError(e instanceof Error?e.message:'Unable to load the publishing queue.')}finally{setLoading(false)}}
  useEffect(()=>{void refresh()},[workspaceId])
  const action=async(post:Post,kind:'reschedule'|'cancel'|'queue')=>{try{const body=kind==='reschedule'?{action:kind,scheduled_at:new Date(times[post.id]).toISOString()}:{action:kind};await apiRequest('/api/workspaces/'+workspaceId+'/posts/'+post.id+'/schedule',{method:'PATCH',body:JSON.stringify(body)});notify(kind==='reschedule'?'Post rescheduled.':kind==='queue'?'Post moved to the automatic queue.':'Scheduled post returned to drafts.');await refresh()}catch(e){setError(e instanceof Error?e.message:'Unable to update this post.')} }
  return <>
    <PageHeading eyebrow="SCHEDULE CONTROL" title="Publishing queue" description="Review scheduled and queued posts, change their time, or return them to drafts." action={<button className="button button-outline" onClick={()=>void refresh()}>Refresh queue</button>}/>
    {error&&<div className="auth-error">{error}</div>}
    <div className="panel" style={{padding:22}}>
      {loading?<div className="empty-state"><span>Loading queue…</span></div>:posts.length===0?<div className="empty-state"><strong>No scheduled posts</strong><span>Schedule a post or add one to the automatic queue from Create Content.</span></div>:
      <div className="destination-list">{posts.map(post=><div className="destination" key={post.id} style={{alignItems:'flex-start',flexWrap:'wrap'}}>
        <div style={{flex:'1 1 240px'}}><strong>{post.title||post.caption.slice(0,90)||'Untitled post'}</strong><small>{post.content_type} · {post.status}{post.queue_position!==null?' · Queue #'+post.queue_position:''}</small>
          {(post.post_destinations||[]).map(d=><small key={d.id}>{d.social_accounts?.platform||'Platform'} · {d.social_accounts?.account_name||'Account'} · {d.destination} · {d.status}</small>)}
        </div>
        <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center'}}>{post.status==='scheduled'&&<><input aria-label="New schedule time" type="datetime-local" value={times[post.id]||''} onChange={e=>setTimes(old=>({...old,[post.id]:e.target.value}))}/><button className="button button-outline" onClick={()=>void action(post,'reschedule')}>Reschedule</button><button className="button button-outline" onClick={()=>void action(post,'queue')}>Move to queue</button></>}<button className="text-button" onClick={()=>void action(post,'cancel')}>Return to drafts</button></div>
      </div>)}</div>}
    </div>
    <div className="inline-note" style={{marginTop:14}}>Scheduled posts publish when the Worker scheduler is enabled. Queued posts also require automatic queue publishing to be enabled in Settings. The emergency stop pauses automatic publishing.</div>
  </>
}

function NotificationsPage({workspaceId}:{workspaceId:string}) {
  type Notice={id:string;kind:string;title:string;message:string;read_at:string|null;created_at:string}
  const [items,setItems]=useState<Notice[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const refresh=async()=>{setLoading(true);setError('');try{setItems(await apiRequest<Notice[]>('/api/workspaces/'+workspaceId+'/notifications'))}catch(e){setError(e instanceof Error?e.message:'Unable to load notifications.')}finally{setLoading(false)}}
  useEffect(()=>{void refresh()},[workspaceId])
  const markRead=async(item:Notice)=>{try{await apiRequest('/api/workspaces/'+workspaceId+'/notifications/'+item.id,{method:'PATCH'});setItems(old=>old.map(x=>x.id===item.id?{...x,read_at:new Date().toISOString()}:x))}catch(e){setError(e instanceof Error?e.message:'Unable to update notification.')}}
  return <>
    <PageHeading eyebrow="ALERT CENTRE" title="Notifications" description="Publishing failures appear here after permanent errors or when automatic retries are exhausted." action={<button className="button button-outline" onClick={()=>void refresh()}>Refresh</button>}/>
    {error&&<div className="auth-error">{error}</div>}
    <div className="panel" style={{padding:22}}>
      {loading?<div className="empty-state"><span>Loading notifications…</span></div>:items.length===0?<div className="empty-state"><strong>You are all caught up</strong><span>There are no publishing failure alerts.</span></div>:
      <div className="destination-list">{items.map(item=><div className="destination" key={item.id} style={{alignItems:'flex-start'}}>
        <span className={item.read_at?'tag tag-muted':'tag tag-warning'}>{item.read_at?'Read':'New'}</span><span style={{flex:1}}><strong>{item.title}</strong><small>{item.message}</small><small>{new Date(item.created_at).toLocaleString()}</small></span>{!item.read_at&&<button className="text-button" onClick={()=>void markRead(item)}>Mark read</button>}
      </div>)}</div>}
    </div>
    <div className="inline-note" style={{marginTop:14}}>Email alerts are optional and sent only for permanent failures or after the retry limit is reached. Success and routine emails are disabled.</div>
  </>
}

function MediaLibraryPage({workspaceId,notify}:{workspaceId:string;notify:(v:string)=>void}) {
  type Media={id:string;file_name:string;mime_type:string;file_size:number;media_type:string;category:string|null;created_at:string;preview_url?:string}
  const [items,setItems]=useState<Media[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const refresh=async()=>{setLoading(true);setError('');try{setItems(await apiRequest<Media[]>('/api/workspaces/'+workspaceId+'/media'))}catch(e){setError(e instanceof Error?e.message:'Unable to load media library.')}finally{setLoading(false)}}
  useEffect(()=>{void refresh()},[workspaceId])
  const remove=async(item:Media)=>{if(!window.confirm('Permanently delete '+item.file_name+'?'))return;try{await apiRequest('/api/workspaces/'+workspaceId+'/media/'+item.id,{method:'DELETE'});notify('Media deleted.');await refresh()}catch(e){setError(e instanceof Error?e.message:'Unable to delete media.')}}
  return <>
    <PageHeading eyebrow="CONTENT ASSETS" title="Media library" description="Your uploaded media is private and retained until you manually delete it. Files used by posts are protected." action={<button className="button button-outline" onClick={()=>void refresh()}>Refresh library</button>}/>
    {error&&<div className="auth-error">{error}</div>}
    <div className="panel" style={{padding:22}}>
      {loading?<div className="empty-state"><span>Loading media…</span></div>:items.length===0?<div className="empty-state"><strong>No media uploaded</strong><span>Upload images in Create Content. Uploaded files will be available here for reuse.</span></div>:
      <div className="destination-list">{items.map(item=><div className="destination" key={item.id}>
        {item.preview_url&&item.media_type==='image'?<img src={item.preview_url} alt={item.file_name} style={{width:48,height:48,objectFit:'cover',borderRadius:8}}/>:<span className="destination-icon"><FileImage size={18}/></span>}<span><strong>{item.file_name}</strong><small>{item.mime_type} · {(item.file_size/1024/1024).toFixed(2)} MB · {item.category||'Uncategorised'}</small><small>Uploaded {new Date(item.created_at).toLocaleString()}</small></span>
        <button className="text-button" onClick={()=>void remove(item)}>Delete</button>
      </div>)}</div>}
    </div>
    <div className="inline-note" style={{marginTop:14}}>Files referenced by existing posts cannot be deleted until those post references are removed. Deleting a post's history does not automatically delete its media.</div>
  </>
}

function PublishingHistoryPage({workspaceId,notify}:{workspaceId:string;notify:(v:string)=>void}) {
  type Post={id:string;title:string|null;caption:string;content_type:string;status:string;created_at:string;scheduled_at:string|null;post_destinations:Array<{id:string;destination:string;status:string;platform_caption:string|null;error_message:string|null;external_post_id:string|null;published_at:string|null;social_accounts?:{platform:string;account_name:string}|null}>}
  const [posts,setPosts]=useState<Post[]>([])
  const [selectedIds,setSelectedIds]=useState<string[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const refresh=async()=>{setLoading(true);setError('');try{setPosts(await apiRequest<Post[]>('/api/workspaces/'+workspaceId+'/posts?offset=0'));setSelectedIds([])}catch(e){setError(e instanceof Error?e.message:'Unable to load publishing history.')}finally{setLoading(false)}}
  useEffect(()=>{void refresh()},[workspaceId])
  const loadMore=async()=>{try{const next=await apiRequest<Post[]>('/api/workspaces/'+workspaceId+'/posts?offset='+posts.length);setPosts(old=>[...old,...next])}catch(e){setError(e instanceof Error?e.message:'Unable to load more history.')}}
  const remove=async(post:Post)=>{if(!window.confirm('Delete this post and its publishing history? Uploaded media files will be retained.'))return;try{await apiRequest('/api/workspaces/'+workspaceId+'/posts/'+post.id,{method:'DELETE'});notify('Post history deleted. Media files were retained.');await refresh()}catch(e){setError(e instanceof Error?e.message:'Unable to delete history.')}}
  const removeSelected=async()=>{if(!selectedIds.length||!window.confirm('Delete '+selectedIds.length+' selected post history records? Uploaded media files will be retained.'))return;try{const result=await apiRequest<{deleted:number}>('/api/workspaces/'+workspaceId+'/posts',{method:'DELETE',body:JSON.stringify({ids:selectedIds})});notify(result.deleted+' history record(s) deleted. Media files were retained.');await refresh()}catch(e){setError(e instanceof Error?e.message:'Unable to delete selected history.')}}
  const exportPdf=()=>{const esc=(value:unknown)=>String(value??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');const rows=posts.flatMap(post=>(post.post_destinations||[]).map(d=>'<tr><td>'+esc(post.title||post.caption)+'</td><td>'+esc(d.social_accounts?.platform)+'</td><td>'+esc(d.social_accounts?.account_name)+'</td><td>'+esc(d.destination)+'</td><td>'+esc(d.status)+'</td><td>'+esc(d.error_message)+'</td></tr>')).join('');const w=window.open('','_blank');if(!w){setError('Allow pop-ups to print the PDF report.');return;}w.document.write('<html><head><title>Publishing history</title><style>body{font:12px Arial;padding:24px}h1{font-size:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:7px;text-align:left}th{background:#f3f4f6}</style></head><body><h1>EDDYMAN SOCIAL MANAGER — Publishing history</h1><p>Exported '+esc(new Date().toLocaleString())+'</p><table><thead><tr><th>Post</th><th>Platform</th><th>Account</th><th>Destination</th><th>Status</th><th>Error</th></tr></thead><tbody>'+rows+'</tbody></table></body></html>');w.document.close();w.focus();w.print()}
  const exportCsv=()=>{
    const rows=[['Post','Type','Post status','Account','Platform','Destination','Result','Published at','Error']]
    posts.forEach(post=>(post.post_destinations||[]).forEach(d=>rows.push([post.title||post.caption,post.content_type,post.status,d.social_accounts?.account_name||'',d.social_accounts?.platform||'',d.destination,d.status,d.published_at||'',d.error_message||''])))
    const csv=rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\r\n')
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download='eddyman-publishing-history.csv';link.click();URL.revokeObjectURL(url)
  }
  return <>
    <PageHeading eyebrow="PUBLISHING RECORDS" title="Publishing history" description="Review individual Facebook and Instagram outcomes. Records stay here until you manually delete them." action={<div className="page-actions"><button className="button button-outline" onClick={()=>void refresh()}>Refresh</button><button className="button button-outline" onClick={exportPdf} disabled={posts.length===0}>Export PDF</button><button className="button button-outline" onClick={exportCsv} disabled={posts.length===0}>Export CSV</button><button className="button button-primary" onClick={()=>void removeSelected()} disabled={selectedIds.length===0}>Delete selected ({selectedIds.length})</button></div>}/>
    {error&&<div className="auth-error">{error}</div>}
    <div className="panel" style={{padding:22}}>
      {loading?<div className="empty-state"><span>Loading publishing history…</span></div>:posts.length===0?<div className="empty-state"><strong>No posts yet</strong><span>Your drafts, scheduled posts and publishing results will appear here.</span></div>:
      <div className="destination-list">{posts.map(post=><div className="destination" key={post.id} style={{alignItems:'flex-start',flexWrap:'wrap'}}>
        <input type="checkbox" aria-label={"Select history for "+(post.title||post.caption.slice(0,50))} checked={selectedIds.includes(post.id)} onChange={e=>setSelectedIds(old=>e.target.checked?[...old,post.id]:old.filter(id=>id!==post.id))}/>
        <div style={{flex:'1 1 220px'}}><strong>{post.title||post.caption.slice(0,90)||'Untitled post'}</strong><small>{post.content_type} · {post.status} · {new Date(post.created_at).toLocaleString()}</small>
          {(post.post_destinations||[]).map(d=><div key={d.id} style={{marginTop:8}}><small>{d.social_accounts?.platform||'Platform'} · {d.social_accounts?.account_name||'Account'} · {d.destination} · <strong>{d.status}</strong></small>{d.error_message&&<small>{d.error_message}</small>}{d.published_at&&<small>Published: {new Date(d.published_at).toLocaleString()}</small>}</div>)}
        </div><button className="text-button" onClick={()=>void remove(post)}>Delete history</button>
      </div>)}</div>}{posts.length>0&&posts.length%100===0&&<button className="button button-outline" onClick={()=>void loadMore()}>Load more history</button>}
    </div>
    <div className="inline-note" style={{marginTop:14}}>Deleting a history record does not delete its uploaded media. Media must be deleted separately from the Media Library.</div>
  </>
}

function ModulePage({active,setActive,notify}:{active:Section;setActive:(v:Section)=>void;notify:(v:string)=>void}) {
  const info:Record<string,{eyebrow:string;desc:string;icon:typeof Home;action:string;empty:string}> = {
    'Social Accounts':{eyebrow:'CHANNEL CONNECTIONS',desc:'Connect and manage the Facebook Pages and Instagram professional accounts you are authorised to publish to.',icon:Users,action:'Connect Meta account',empty:'No social accounts connected yet.'},
    'AI Assistant':{eyebrow:'CONTENT INTELLIGENCE',desc:'Generate captions, hashtags, post ideas and content improvements using your configured AI provider.',icon:Sparkles,action:'Configure AI provider',empty:'Connect an AI provider in Settings to begin.'},
    'Content Calendar':{eyebrow:'PUBLISHING PLANNER',desc:'Plan content by day, week or month. Reschedule posts with drag-and-drop once publishing is connected.',icon:CalendarDays,action:'Create a post',empty:'Your calendar is ready for scheduled content.'},
    'Publishing Queue':{eyebrow:'AUTOMATIC PUBLISHING',desc:'Manage queue order, daily limits, publishing days and automatic publishing controls.',icon:Clock3,action:'Open publishing settings',empty:'Your publishing queue is empty.'},
    'Media Library':{eyebrow:'CONTENT ASSETS',desc:'Keep, categorise, filter and reuse uploaded media. Files are never automatically deleted.',icon:FileImage,action:'Upload media',empty:'Your media library is empty.'},
    'Publishing History':{eyebrow:'PUBLISHING RECORDS',desc:'Review platform-specific outcomes. History remains until you manually delete it.',icon:Activity,action:'Export history',empty:'Publishing results will appear here after your first post.'},
    'Analytics & Reports':{eyebrow:'PERFORMANCE',desc:'View available Meta performance metrics and export daily or weekly reports as PDF or CSV.',icon:BarChart3,action:'Configure report settings',empty:'Analytics will appear after accounts are connected and data is available.'},
    'Notifications':{eyebrow:'ALERT CENTRE',desc:'Review important system and publishing notifications. Email is only used for failed posts.',icon:Bell,action:'Notification settings',empty:'You are all caught up.'},
    'Website Integration':{eyebrow:'OWNED-WEBSITE TOOLS',desc:'Create public feed widgets and secure dashboard integrations for authorised domains.',icon:Globe2,action:'Configure widgets',empty:'No website widgets have been created.'},
    'Storage Manager':{eyebrow:'STORAGE CONTROL',desc:'Monitor Supabase database and file storage separately, identify large and unused media, and clean up manually.',icon:HardDrive,action:'Open storage settings',empty:'Connect Supabase to view actual storage usage.'},
    'System Health':{eyebrow:'SERVICE DIAGNOSTICS',desc:'Check database, storage, scheduler, Meta, queue, AI and email service status.',icon:Gauge,action:'Configure connections',empty:'System diagnostics will run after services are connected.'},
    'Backup & Restore':{eyebrow:'DATA PROTECTION',desc:'Export important workspace data and restore it without exporting raw access tokens or API secrets.',icon:ShieldCheck,action:'Create backup',empty:'No backups have been created yet.'},
  }
  const data=info[active] || info['System Health']; const Icon=data.icon
  return <><PageHeading eyebrow={data.eyebrow} title={active} description={data.desc} action={<button className="button button-primary" onClick={()=>active==='Social Accounts'?setActive('Settings'):active==='AI Assistant'?setActive('Settings'):notify('This action will be enabled when the backend is connected.') }><Plus size={16}/>{data.action}</button>}/><div className="module-empty panel"><div className="module-empty-icon"><Icon size={29}/></div><h3>{data.empty}</h3><p>This module is included in the application navigation. Live data and actions will be connected to the secure backend and database.</p>{active==='Social Accounts'&&<button className="button button-outline" onClick={()=>setActive('Settings')}>Open Meta configuration</button>}</div></>
}

export default App
