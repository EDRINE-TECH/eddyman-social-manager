import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2, Eye, EyeOff, LockKeyhole, Save } from 'lucide-react'
import { apiRequest } from '../lib/api'
import { useWorkspace } from './AuthGate'

type Field = { key: string; label: string; placeholder: string; secret?: boolean }
export default function IntegrationCredentialForm({ provider, title, description, fields }: { provider: string; title: string; description: string; fields: Field[] }) {
  const workspace = useWorkspace()
  const [values, setValues] = useState<Record<string,string>>({})
  const [visible, setVisible] = useState<Record<string,boolean>>({})
  const [configured, setConfigured] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!workspace?.id) return
    apiRequest<{configured:boolean}>(`/api/workspaces/${workspace.id}/integrations/${provider}`)
      .then(result => setConfigured(result.configured))
      .catch(err => setError(err instanceof Error ? err.message : 'Unable to check connection.'))
  }, [workspace?.id, provider])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!workspace?.id) { setError('No workspace is selected.'); return }
    if (fields.some(field => !values[field.key]?.trim())) { setError('Please complete all required fields.'); return }
    setBusy(true); setError(''); setMessage('')
    try {
      await apiRequest(`/api/workspaces/${workspace.id}/integrations/${provider}`, {
        method: 'PUT',
        body: JSON.stringify({ displayName: title, credentials: values })
      })
      setConfigured(true); setValues({}); setMessage('Credentials encrypted and saved. Secret values are not displayed again.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to save credentials.') }
    finally { setBusy(false) }
  }

  return <form className="connection-card" onSubmit={submit}>
    <div className="connection-head"><div className="connection-logo cloud"><LockKeyhole size={19}/></div><div><strong>{title}</strong><span>{description}</span></div><span className={configured?'tag tag-success':'connection-status'}>{configured?'Configured':'Not configured'}</span></div>
    <div className="field-grid">{fields.map(field=><label className="field" key={field.key}><span>{field.label}</span><div className={field.secret?'secret-input':''}><input required type={field.secret&&!visible[field.key]?'password':'text'} value={values[field.key]||''} onChange={e=>setValues({...values,[field.key]:e.target.value})} placeholder={field.placeholder}/>{field.secret&&<button type="button" onClick={()=>setVisible({...visible,[field.key]:!visible[field.key]})}>{visible[field.key]?<EyeOff size={14}/>:<Eye size={14}/>}</button>}</div></label>)}</div>
    <div className="inline-note"><LockKeyhole size={15}/> Credentials are encrypted on the server before storage. Existing secret values cannot be read back into the browser.</div>
    {error&&<div className="auth-error">{error}</div>}{message&&<div className="success-message"><CheckCircle2 size={15}/>{message}</div>}
    <button className="button button-outline button-small" disabled={busy}><Save size={14}/>{busy?'Saving securely…':'Save credentials'}</button>
  </form>
}
