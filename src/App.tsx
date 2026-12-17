import { useMemo, useState } from 'react'
import {
  Activity, BarChart3, Bell, CalendarDays, CheckCircle2, ChevronDown, CircleHelp,
  Clock3, Cloud, FileImage, Gauge, Globe2, Home, Instagram, LayoutGrid, Menu,
  MessageSquareText, Plus, Search, Settings, ShieldCheck, Sparkles, SquarePen,
  Upload, Users, Video, X, Zap, Facebook, Database, HardDrive, PlugZap, LifeBuoy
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
  const [showSecret, setShowSecret] = useState<Record<string, boolean>>({})
  const [businessName, setBusinessName] = useState('EDDYMAN TECHS')
  const [apiVersion, setApiVersion] = useState('v25.0')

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
        {active === 'Dashboard' ? <Dashboard stopPublishing={stopPublishing} setStopPublishing={setStopPublishing} setActive={setActive} notify={notify}/> :
          active === 'Settings' ? <SettingsPage settingsTab={settingsTab} setSettingsTab={setSettingsTab} showSecret={showSecret} setShowSecret={setShowSecret} businessName={businessName} setBusinessName={setBusinessName} apiVersion={apiVersion} setApiVersion={setApiVersion} notify={notify}/> :
          active === 'Create Content' ? <CreatePage notify={notify}/> :
          <ModulePage active={active} setActive={setActive} notify={notify}/>}
      </div>
      {toast && <div className="toast"><CheckCircle2 size={17}/>{toast}</div>}
    </main>
  </div>
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function Dashboard({ stopPublishing, setStopPublishing, setActive, notify }: { stopPublishing: boolean; setStopPublishing: (v:boolean)=>void; setActive:(v:Section)=>void; notify:(v:string)=>void }) {
  return <>
    <PageHeading eyebrow="OVERVIEW" title="Good evening, Administrator" description="Your social publishing workspace at a glance." action={<button className={`button ${stopPublishing ? 'button-danger' : 'button-outline'}`} onClick={() => { setStopPublishing(!stopPublishing); notify(stopPublishing ? 'Automatic publishing stop lifted.' : 'Emergency stop enabled. Automatic publishing is paused.') }}><Zap size={16}/>{stopPublishing ? 'Resume publishing' : 'Emergency stop'}</button>}/>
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
        <SetupItem icon={MailIcon} title="Configure failure email" text="Optional: receive email only when publishing fails." onClick={() => setActive('Settings')}/>
      </section>
      <section className="panel"><div className="panel-heading"><div><h3>Upcoming schedule</h3><p>Your next scheduled content will appear here.</p></div><button className="text-button" onClick={() => setActive('Content Calendar')}>View calendar →</button></div><div className="empty-state"><div className="empty-icon"><CalendarDays size={23}/></div><strong>No scheduled posts yet</strong><span>Create a post and choose a date to see it here.</span><button className="button button-outline button-small" onClick={() => setActive('Create Content')}><Plus size={15}/> Create a post</button></div></section>
    </div>
    <div className="bottom-grid"><div className="panel mini-panel"><div className="mini-icon"><Gauge size={18}/></div><div><strong>System health</strong><span>Live checks become available after backend setup.</span></div><button className="arrow-button" onClick={() => setActive('System Health')}>→</button></div><div className="panel mini-panel"><div className="mini-icon"><HardDrive size={18}/></div><div><strong>Storage monitor</strong><span>Database and media usage will be shown separately.</span></div><button className="arrow-button" onClick={() => setActive('Storage Manager')}>→</button></div></div>
  </>
}
function MailIcon({size=18}:{size?:number}) { return <MessageSquareText size={size}/> }
function Metric({icon:Icon,label,value,note,tone}:{icon:typeof Home;label:string;value:string;note:string;tone:string}) { return <div className="metric-card"><div className={`metric-icon ${tone}`}><Icon size={18}/></div><div className="metric-label">{label}</div><div className="metric-value">{value}</div><div className="metric-note">{note}</div></div> }
function SetupItem({icon:Icon,title,text,onClick}:{icon:typeof Home;title:string;text:string;onClick:()=>void}) { return <button className="setup-item" onClick={onClick}><div className="setup-icon"><Icon size={17}/></div><div><strong>{title}</strong><span>{text}</span></div><span className="setup-arrow">→</span></button> }

const settingTabs = ['Connections','Business profile','Publishing rules','AI providers','Email & alerts','Security','Website widgets','Backups']
function SettingsPage({settingsTab,setSettingsTab,showSecret,setShowSecret,businessName,setBusinessName,apiVersion,setApiVersion,notify}:{settingsTab:string;setSettingsTab:(v:string)=>void;showSecret:Record<string,boolean>;setShowSecret:(v:Record<string,boolean>)=>void;businessName:string;setBusinessName:(v:string)=>void;apiVersion:string;setApiVersion:(v:string)=>void;notify:(v:string)=>void}) {
  const [provider,setProvider] = useState('Gemini')
  const [timezone,setTimezone] = useState('Africa/Kampala')
  const [dailyLimit,setDailyLimit] = useState('3')
  const [maxPerAccount,setMaxPerAccount] = useState('2')
  const [publishingDays,setPublishingDays] = useState(['Mon','Tue','Wed','Thu','Fri'])
  const [mode,setMode] = useState('Approval-first')
  const toggleDay = (d:string) => setPublishingDays(publishingDays.includes(d) ? publishingDays.filter(x=>x!==d) : [...publishingDays,d])
  const secretField = (label:string, hint:string, id:string) => <label className="field"><span>{label}</span><div className="secret-input"><input type={showSecret[id]?'text':'password'} placeholder={hint}/><button type="button" onClick={()=>setShowSecret({...showSecret,[id]:!showSecret[id]})}>{showSecret[id]?'Hide':'Show'}</button></div><small>Stored securely by the backend after server configuration is connected.</small></label>
  return <>
    <PageHeading eyebrow="WORKSPACE CONFIGURATION" title="Settings" description="Configure this workspace without editing application source code."/>
    <div className="settings-layout"><aside className="settings-nav">{settingTabs.map(t=><button key={t} className={settingsTab===t?'selected':''} onClick={()=>setSettingsTab(t)}>{t}</button>)}</aside>
      <div className="settings-content">
        {settingsTab==='Connections' && <>
          <div className="section-title"><div><h2>External connections</h2><p>Manage service credentials securely. Secret values are never returned to the browser.</p></div><span className="tag tag-muted">Not configured</span></div>
          <div className="connection-card"><div className="connection-head"><div className="connection-logo supa"><Database size={20}/></div><div><strong>Supabase</strong><span>Database, authentication and media storage</span></div><span className="connection-status">Not connected</span></div><div className="field-grid"><label className="field"><span>Project URL</span><input placeholder="https://your-project.supabase.co"/></label><label className="field"><span>Publishable / anon key</span><input placeholder="sb_publishable_… or anon key"/></label>{secretField('Secret / service-role key','Paste server-side secret key','supabase-secret')}</div><div className="inline-note"><ShieldCheck size={16}/> Privileged keys must only be stored and used by the server. Browser requests must use RLS-protected access.</div><button className="button button-outline button-small" onClick={()=>notify('Supabase connection testing requires the backend setup.')}>Test connection</button></div>
          <div className="connection-card"><div className="connection-head"><div className="connection-logo meta"><Facebook size={20}/></div><div><strong>Meta developer app</strong><span>Facebook Pages and Instagram publishing</span></div><span className="connection-status">Not connected</span></div><div className="field-grid"><label className="field"><span>Meta App ID</span><input placeholder="Enter Meta App ID"/></label>{secretField('Meta App Secret','Paste Meta App Secret','meta-secret')}<label className="field"><span>Graph API version</span><input value={apiVersion} onChange={e=>setApiVersion(e.target.value)}/></label><label className="field"><span>OAuth redirect URI</span><input placeholder="Provided after deployment"/></label></div><div className="inline-note"><ShieldCheck size={16}/> Each business workspace will have isolated Meta credentials and connected social accounts.</div><button className="button button-outline button-small" onClick={()=>notify('Meta connection testing requires deployed OAuth endpoints.')}>Test configuration</button></div>
          <div className="connection-card"><div className="connection-head"><div className="connection-logo cloud"><Cloud size={20}/></div><div><strong>Cloudflare</strong><span>Hosting and scheduled backend execution</span></div><span className="tag tag-muted">Deployment-level</span></div><p className="card-description">Cloudflare deployment credentials belong in Cloudflare's encrypted environment secrets, not tenant settings. The application does not need a Cloudflare API token at runtime for ordinary publishing.</p></div>
        </>}
        {settingsTab==='Business profile' && <><div className="section-title"><div><h2>Business identity</h2><p>Workspace-specific details. No business identity is compiled into the app.</p></div></div><div className="form-card"><label className="field"><span>Business / workspace name</span><input value={businessName} onChange={e=>setBusinessName(e.target.value)}/></label><label className="field"><span>Business website</span><input placeholder="https://example.com"/></label><div className="field-grid"><label className="field"><span>Business email</span><input placeholder="hello@example.com"/></label><label className="field"><span>Business phone</span><input placeholder="+256 …"/></label></div><label className="field"><span>Timezone</span><select value={timezone} onChange={e=>setTimezone(e.target.value)}><option>Africa/Kampala</option><option>Africa/Nairobi</option><option>UTC</option><option>Europe/London</option></select></label><button className="button button-primary" onClick={()=>notify('Profile form is ready; saving will be enabled with database connection.')}>Save profile</button></div></>}
        {settingsTab==='Publishing rules' && <><div className="section-title"><div><h2>Publishing limits</h2><p>Control queue behaviour without changing source code.</p></div></div><div className="form-card"><div className="field-grid"><label className="field"><span>Shared daily maximum</span><input type="number" min="1" value={dailyLimit} onChange={e=>setDailyLimit(e.target.value)}/></label><label className="field"><span>Maximum per account per day</span><input type="number" min="1" value={maxPerAccount} onChange={e=>setMaxPerAccount(e.target.value)}/></label></div><div className="field"><span>Allowed publishing days</span><div className="day-picker">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><button key={d} className={publishingDays.includes(d)?'day-active':''} onClick={()=>toggleDay(d)}>{d}</button>)}</div></div><label className="field"><span>Timezone</span><select value={timezone} onChange={e=>setTimezone(e.target.value)}><option>Africa/Kampala</option><option>UTC</option></select></label><div className="inline-note"><Clock3 size={16}/> Missed posts will be held for the next permitted slot, not discarded.</div><button className="button button-primary" onClick={()=>notify('Publishing rules will save once the database is connected.')}>Save publishing rules</button></div></>}
        {settingsTab==='AI providers' && <><div className="section-title"><div><h2>AI provider settings</h2><p>AI is optional. Publishing continues when AI is unavailable or out of quota.</p></div></div><div className="form-card"><label className="field"><span>Preferred provider</span><select value={provider} onChange={e=>setProvider(e.target.value)}><option>Gemini</option><option>OpenAI-compatible API</option><option>Custom compatible provider</option></select></label>{secretField('Provider API key','Paste provider API key','ai-key')}<label className="field"><span>Custom API base URL (optional)</span><input placeholder="https://api.example.com/v1"/></label><label className="field"><span>Model name</span><input placeholder="Enter a provider-supported model"/></label><label className="field"><span>AI preparation mode</span><select value={mode} onChange={e=>setMode(e.target.value)}><option>Approval-first</option><option>Automatic preparation</option></select></label><button className="button button-primary" onClick={()=>notify('AI provider testing requires the secure backend adapter.')}>Test provider</button></div></>}
        {settingsTab==='Email & alerts' && <><div className="section-title"><div><h2>Email and notifications</h2><p>Email is reserved for failed publishing only.</p></div></div><div className="form-card"><label className="field"><span>Email provider</span><select><option>Resend</option><option>Other compatible provider</option><option>Disabled</option></select></label>{secretField('Email API key','Paste email provider API key','email-key')}<label className="field"><span>Verified sender email</span><input placeholder="notifications@yourdomain.com"/></label><label className="field"><span>Failure notification recipient</span><input placeholder="you@example.com"/></label><div className="inline-note"><Bell size={16}/> Success emails, routine reminders and queue-empty emails are disabled by design.</div></div></>}
        {settingsTab==='Security' && <><div className="section-title"><div><h2>Security and access</h2><p>Controls for the current administrator and future workspace roles.</p></div></div><div className="form-card"><div className="security-row"><ShieldCheck/><div><strong>Workspace isolation</strong><span>Tenant-scoped data access and row-level security.</span></div><span className="tag tag-muted">Backend required</span></div><div className="security-row"><Database/><div><strong>Credential encryption</strong><span>Server-side encryption using a deployment secret.</span></div><span className="tag tag-muted">Backend required</span></div><div className="security-row"><Users/><div><strong>Role-based access</strong><span>Single administrator now; future workspace roles supported.</span></div><span className="tag tag-muted">Planned</span></div><div className="inline-note">Never share privileged keys in chat, browser code, GitHub commits or public website embeds.</div></div></>}
        {settingsTab==='Website widgets' && <><div className="section-title"><div><h2>Website integrations</h2><p>Publish selected posts on owned websites and embed authorised management access.</p></div></div><div className="form-card"><label className="field"><span>Allowed website domains</span><textarea placeholder="example.com&#10;www.example.com"/></label><div className="inline-note"><Globe2 size={16}/> Public feed keys are revocable and restricted by allowed domains. No Meta or AI secrets appear in embed code.</div><button className="button button-outline" onClick={()=>notify('Widget key creation will be enabled with the backend.')}>Create public feed widget</button></div></>}
        {settingsTab==='Backups' && <><div className="section-title"><div><h2>Backup and restore</h2><p>Export workspace data and restore it when needed.</p></div></div><div className="form-card"><div className="inline-note"><ShieldCheck size={16}/> Backups exclude raw Meta tokens and API secrets. External connections must be re-authorised or securely restored.</div><button className="button button-outline" onClick={()=>notify('Backup export requires database and storage connections.')}>Create backup</button><button className="button button-outline" onClick={()=>notify('Choose a verified backup file after backend setup.')}>Restore from backup</button></div></>}
      </div>
    </div>
  </>
}

function CreatePage({notify}:{notify:(v:string)=>void}) {
  const [type,setType] = useState('Single image')
  const [caption,setCaption] = useState('')
  const [targets,setTargets] = useState(['Facebook Feed'])
  const types = ['Text-only','Single image','Carousel','Video','Instagram Reel','Facebook Reel','Story']
  const destinations = ['Facebook Feed','Facebook Story','Facebook Reel','Instagram Feed','Instagram Story','Instagram Reel']
  const toggle = (v:string) => setTargets(targets.includes(v)?targets.filter(x=>x!==v):[...targets,v])
  return <><PageHeading eyebrow="CONTENT STUDIO" title="Create content" description="Prepare a post, choose each destination yourself, then preview and schedule it." action={<button className="button button-outline" onClick={()=>notify('Draft saving will be connected to Supabase.')}>Save draft</button>}/>
    <div className="composer-grid"><section className="panel composer-panel"><h3>1. Choose content type</h3><div className="type-grid">{types.map(t=><button key={t} className={type===t?'type-option type-selected':'type-option'} onClick={()=>setType(t)}>{t==='Video'||t.includes('Reel')?<Video size={18}/>:t==='Text-only'?<MessageSquareText size={18}/>:<FileImage size={18}/>}<span>{t}</span></button>)}</div><div className="composer-divider"/><h3>2. Add your media</h3><button className="upload-area" onClick={()=>notify('Media upload will be enabled after Supabase Storage is connected.')}><Upload size={23}/><strong>Click to upload or choose from library</strong><span>Images and videos · File validation will depend on destination requirements</span></button><div className="composer-divider"/><div className="field"><span>Caption</span><textarea rows={6} value={caption} onChange={e=>setCaption(e.target.value)} placeholder="Write your caption here…"/></div><div className="field"><span>Hashtags</span><input placeholder="#YourBrand #YourTopic"/></div><div className="ai-suggest"><Sparkles size={17}/><div><strong>AI caption assistant</strong><span>Generate, rewrite or suggest hashtags using your configured provider.</span></div><button onClick={()=>notify('Connect an AI provider in Settings to use this assistant.')}>Use AI</button></div></section>
    <section className="panel destination-panel"><h3>3. Select destinations</h3><p className="helper-text">You choose the platform and destination. AI cannot select these for you.</p><div className="destination-list">{destinations.map(d=><button key={d} className={targets.includes(d)?'destination selected-destination':'destination'} onClick={()=>toggle(d)}><span className={d.startsWith('Facebook')?'destination-icon fb-small':'destination-icon ig-small'}>{d.startsWith('Facebook')?<Facebook size={17}/>:<Instagram size={17}/>}</span><span>{d}</span><span className="checkmark">{targets.includes(d)?'✓':'+'}</span></button>)}</div><div className="composer-divider"/><h3>4. Publishing option</h3><button className="schedule-choice selected-choice"><Clock3 size={17}/><span><strong>Schedule for later</strong><small>Choose a date and time in the calendar.</small></span></button><button className="schedule-choice" onClick={()=>notify('Queue insertion will be enabled with the publishing backend.')}><Zap size={17}/><span><strong>Add to automatic queue</strong><small>Use your configured queue limits.</small></span></button><button className="button button-primary full-button" onClick={()=>notify(targets.length?'Post preview and scheduling will be enabled after backend setup.':'Select at least one destination.')}>Preview post <span>→</span></button><p className="fine-print">Platform format checks will run separately for each selected destination.</p></section></div>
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
