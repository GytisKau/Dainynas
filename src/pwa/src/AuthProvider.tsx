import { createContext, useContext, useEffect, useLayoutEffect, useSyncExternalStore, type ReactNode } from 'react'
import { Link } from 'react-router'
import { LogIn, LogOut, ShieldCheck, UserPlus, UserRound, UsersRound } from 'lucide-react'
import { auth, roles } from './auth.ts'
import { useToast } from './Toast.tsx'

const Context = createContext<ReturnType<typeof auth.snapshot> | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(auth.subscribe, auth.snapshot)
  const role = state.user?.role
  const toast = useToast()
  useLayoutEffect(() => {
    if (!role) return
    document.documentElement.dataset.role = role
    return () => { delete document.documentElement.dataset.role }
  }, [role])
  useEffect(auth.start, [])
  useEffect(() => {
    if (state.status === 'expired') toast.info({
      id: 'expired', title: 'Sesija baigėsi. Prisijunkite iš naujo.', duration: 6000,
    })
    else toast.dismiss('expired')
  }, [state.status, toast])
  return <Context.Provider value={state}>{children}</Context.Provider>
}

export function useAuth() {
  const state = useContext(Context)
  if (!state) throw new Error('AuthProvider missing')
  return state
}

export function AccountMenu() {
  const { status, user } = useAuth()
  const signOut = <button onClick={auth.logout}><LogOut/>Atsijungti</button>
  return <nav className="account-menu" aria-label="Paskyra" onClick={event => {
    if (!(event.target instanceof Element) || !event.target.closest('a,button')) return
    const popup = event.currentTarget.closest<HTMLElement>('[popover]')
    if (popup?.matches(':popover-open')) popup.hidePopover()
    event.currentTarget.closest('dialog')?.close()
  }}>
    {user ? <>
      <div><strong>{user.email}</strong><small>{roles[user.role]}</small></div>
      <Link to="/paskyra"><UserRound/>Mano paskyra</Link>
      {user.role === 'Moderator' && <Link to="/moderavimas"><ShieldCheck/>Moderavimas</Link>}
      {user.role === 'Admin' && <Link to="/administravimas/naudotojai"><UsersRound/>Naudotojai</Link>}
      {signOut}
    </> : status === 'restoring' ? <p>Atkuriama sesija…</p>
      : status === 'offline' ? <><p>Nepavyko patikrinti sesijos.</p>{signOut}</>
      : status === 'signingOut' ? <p>Atsijungta šiame įrenginyje. Laukiama serverio patvirtinimo.</p>
      : <>
        <Link to="/prisijungti"><LogIn/>Prisijungti</Link>
        <Link to="/registracija"><UserPlus/>Registruotis</Link>
      </>}
  </nav>
}
