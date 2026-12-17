import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { supabase, supabaseConfigured } from '../lib/supabase'

export default function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false) })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => data.subscription.unsubscribe()
  }, [])

  const signIn = async (event: FormEvent) => {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError('')
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (authError) setError(authError.message)
    setBusy(false)
  }

  if (!supabaseConfigured) return <div className="auth-screen"><div className="auth-card"><div className="auth-brand">E</div><div className="eyebrow">FIRST-TIME DEPLOYMENT</div><h1>Connect your application database</h1><p>The public Supabase project URL and publishable key must be configured as frontend deployment variables. The privileged service-role key belongs only in Cloudflare Worker secrets.</p><div className="auth-steps"><span>1. Create your Supabase project.</span><span>2. Apply the SQL migration in this repository.</span><span>3. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the frontend deployment settings.</span><span>4. Set the Worker secrets separately using the deployment guide.</span></div><div className="auth-warning"><ShieldCheck size={17}/> Never put a service-role key or Meta App Secret in VITE_ variables.</div></div></div>

  if (loading) return <div className="auth-screen"><div className="auth-card"><div className="spinner"/><p>Checking secure session…</p></div></div>
  if (session) return <>{children}</>

  return <div className="auth-screen"><form className="auth-card" onSubmit={signIn}><div className="auth-brand">E</div><div className="eyebrow">SECURE WORKSPACE ACCESS</div><h1>Welcome back</h1><p>Sign in to your EDDYMAN SOCIAL MANAGER workspace.</p><label className="field"><span>Administrator email</span><input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label><label className="field"><span>Password</span><input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password"/></label>{error&&<div className="auth-error">{error}</div>}<button className="button button-primary full-button" disabled={busy}>{busy?'Signing in…':'Sign in securely'} <LockKeyhole size={15}/></button><small>Public registration is disabled. Create or invite administrators through your Supabase Auth project.</small></form></div>
}
