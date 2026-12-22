import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { ArrowLeft, Eye, EyeOff, Inbox, UserRound } from 'lucide-react'
import { api, ApiError, auth, roles, type User } from './auth.ts'
import { useAuth } from './AuthProvider.tsx'
import { AdminUsers } from './AdminUsers.tsx'
import { useToast } from './Toast.tsx'

export const accountPaths = ['/prisijungti', '/registracija', '/paskyra', '/moderavimas', '/administravimas/naudotojai']

function Password({ id, label, fresh = false, hint = false }: {
  id: string, label: string, fresh?: boolean, hint?: boolean
}) {
  const [shown, show] = useState(false)
  const Icon = shown ? EyeOff : Eye
  return <div>
    <label htmlFor={id}>{label}</label>
    <div className="password-field">
      <input id={id} name={id} type={shown ? 'text' : 'password'} required
        autoComplete={fresh ? 'new-password' : 'current-password'} minLength={fresh ? 15 : undefined}
        maxLength={128} aria-describedby={hint ? 'password-length' : undefined}/>
      <button type="button" aria-label={(shown ? 'Slėpti' : 'Rodyti') + ' lauką „' + label + '“'}
        onClick={() => show(!shown)}><Icon aria-hidden="true" size={19}/></button>
    </div>
    {hint && <small id="password-length">Naudokite nuo 15 iki 128 ženklų.</small>}
  </div>
}

function AccountForm({ account, register }: { account?: User, register: boolean }) {
  const toast = useToast()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const action = account ? 'Pakeisti slaptažodį' : register ? 'Registruotis' : 'Prisijungti'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const value = (name: string) => String(data.get(name) ?? '')
    if ((account || register) && value('newPassword') !== value('confirm')) {
      setError('Įvesti slaptažodžiai nesutampa.')
      event.currentTarget.querySelector<HTMLInputElement>('#confirm')?.focus()
      return
    }
    setError('')
    setBusy(true)
    try {
      if (account) {
        await auth.changePassword(value('password'), value('newPassword'))
        toast.success({ id: 'password', title: 'Slaptažodis pakeistas. Prisijunkite iš naujo.', duration: 6000 })
        navigate('/prisijungti', { replace: true })
      } else {
        await auth.login(register ? 'register' : 'login', value('email').trim(),
          value(register ? 'newPassword' : 'password'))
        navigate('/paskyra', { replace: true })
      }
    } catch (reason) {
      const status = reason instanceof ApiError && reason.status
      setError(status === 409 ? 'Šis el. paštas jau užregistruotas.'
        : status === 429 ? 'Per daug bandymų. Palaukite ir bandykite dar kartą.'
        : status === 401 ? 'Neteisingas el. paštas arba slaptažodis.'
        : status === 400 ? (account ? 'Patikrinkite dabartinį ir naują slaptažodžius.' : 'Patikrinkite įvestus duomenis.')
        : 'Nepavyko susisiekti su serveriu. Bandykite dar kartą.')
    } finally { setBusy(false) }
  }

  return <div className="account-panel">
    <h1>{account ? 'Mano paskyra' : register ? 'Registracija' : 'Prisijungimas'}</h1>
    {account && <>
      <div className="profile"><UserRound aria-hidden="true"/>
        <div><strong>{account.email}</strong><small>{roles[account.role]}</small></div>
      </div>
      <h2>Slaptažodžio keitimas</h2>
      <p>Pakeitus slaptažodį reikės iš naujo prisijungti visuose įrenginiuose.</p>
    </>}
    <form method="post" onSubmit={submit}>
      {account ? <input autoComplete="username" type="hidden" name="email" value={account.email}/>
        : <div><label htmlFor="email">El. paštas</label>
          <input id="email" name="email" type="email" autoComplete="username" autoCapitalize="none"
            spellCheck={false} required maxLength={256}/></div>}
      {!register && <Password id="password" label={account ? 'Dabartinis slaptažodis' : 'Slaptažodis'}/>}
      {(account || register) && <>
        <Password id="newPassword" label={account ? 'Naujas slaptažodis' : 'Slaptažodis'} fresh hint/>
        <Password id="confirm" label="Pakartokite slaptažodį" fresh/>
      </>}
      {error && <p className="notice" role="alert">{error}</p>}
      <button className="primary" type="submit" disabled={busy}>{busy ? 'Palaukite…' : action}</button>
    </form>
    {account ? <button className="secondary" onClick={auth.logout}>Atsijungti</button>
      : <p>{register ? 'Jau turite paskyrą? ' : 'Dar neturite paskyros? '}
        <Link to={register ? '/prisijungti' : '/registracija'}>{register ? 'Prisijungti' : 'Registruotis'}</Link></p>}
  </div>
}

function Moderator() {
  const [status, setStatus] = useState('Tikrinama prieiga…')
  useEffect(() => {
    void api('moderation').then(() => setStatus('Publikavimo prašymų nėra.'))
      .catch(() => setStatus('Nepavyko atverti moderavimo puslapio.'))
  }, [])
  return <div className="account-panel">
    <h1>Moderavimas</h1><h2>Publikavimo prašymai</h2>
    <p className="flex items-center gap-2" role="status"><Inbox aria-hidden="true"/>{status}</p>
  </div>
}

function Content({ online }: { online: boolean }) {
  const { pathname } = useLocation()
  const { user, status } = useAuth()
  if (status === 'signingOut' && online) return <p role="status">Atsijungiama… Laukiama serverio patvirtinimo.</p>
  if (!online || status === 'offline' || status === 'signingOut') return <div className="account-panel">
    <h1>Reikalingas ryšys</h1>
    <p>{status === 'signingOut' ? 'Atsijungta šiame įrenginyje. Prisijungus prie interneto sesija bus užbaigta serveryje.'
      : 'Paskyrai pasiekti reikia interneto ryšio. Viešą katalogą galite naršyti ir be jo.'}</p>
    {online && <button className="secondary" onClick={auth.retry}>Bandyti dar kartą</button>}
  </div>
  if (status === 'restoring') return <p role="status">Atkuriama sesija…</p>
  if (pathname === '/prisijungti' || pathname === '/registracija') {
    return user ? <Navigate to="/paskyra" replace/> : <AccountForm key={pathname} register={pathname === '/registracija'}/>
  }
  if (!user) return <Navigate to="/prisijungti" replace/>
  if (pathname === '/paskyra') return <AccountForm account={user} register={false} key={user.id}/>
  if (pathname === '/moderavimas' && user.role === 'Moderator') return <Moderator/>
  if (pathname === '/administravimas/naudotojai' && user.role === 'Admin') return <AdminUsers key={user.id} self={user.id}/>
  return <h1>Neturite teisės peržiūrėti šio puslapio.</h1>
}

export function AccountPages({ online, back }: { online: boolean, back: string }) {
  return <section className="account wrap">
    <Link className="back" to={back}><ArrowLeft size={17}/>Grįžti į katalogą</Link>
    <Content online={online}/>
  </section>
}
