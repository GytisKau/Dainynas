import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { api, auth, roles, type Role, type User } from './auth.ts'
import { useToast } from './Toast.tsx'

type ManagedUser = User & { isBlocked: boolean, activeSessions: number }
type Page = { items: ManagedUser[], page: number, pageSize: number, total: number }
type Change = { user: ManagedUser, action: 'role' | 'block' | 'unblock' | 'revoke-sessions', role?: Role }
const labels = {
  role: 'Keisti vaidmenį', block: 'Blokuoti', unblock: 'Atblokuoti', 'revoke-sessions': 'Baigti visas sesijas',
}
const options = Object.entries(roles).map(([value, name]) => <option key={value} value={value}>{name}</option>)

function Confirmation({ change, done }: { change: Change, done: (saved: boolean) => void }) {
  const panel = useRef<HTMLDialogElement>(null)
  const { setModalOpen } = useToast()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const { user, role, action } = change
  useLayoutEffect(() => {
    const dialog = panel.current!
    dialog.showModal()
    setModalOpen(true)
    return () => {
      dialog.close()
      setModalOpen(false)
    }
  }, [setModalOpen])

  async function submit() {
    setBusy(true)
    setFailed(false)
    try {
      await api('admin/users/' + user.id + '/' + action, role ? 'PUT' : 'POST', role ? { role } : undefined)
      done(true)
    } catch {
      setBusy(false)
      setFailed(true)
    }
  }

  return <dialog ref={panel} className="account-panel confirm" aria-labelledby="confirm-title"
    onCancel={event => { event.preventDefault(); if (!busy) done(false) }}>
    <h2 id="confirm-title">{labels[action]}?</h2>
    <p><strong>{user.email}</strong></p>
    {role && <p>{roles[user.role]} → {roles[role]}</p>}
    <p>{action === 'unblock' ? 'Naudotojas vėl galės prisijungti.' : 'Visos šio naudotojo sesijos bus užbaigtos.'}</p>
    {failed && <p role="alert" className="notice">Pakeitimo išsaugoti nepavyko. Atnaujinkite sąrašą.</p>}
    <div className="flex flex-wrap gap-2">
      <button className="secondary" disabled={busy} onClick={() => done(false)}>Atšaukti</button>
      <button className="primary" disabled={busy} onClick={submit}>{labels[action]}</button>
    </div>
  </dialog>
}

export function AdminUsers({ self }: { self: number }) {
  const toast = useToast()
  const [change, setChange] = useState<Change>()
  const [query, setQuery] = useState({ filters: '', page: 1 })
  const [page, setPage] = useState<Page>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let current = true
    setFailed(false)
    setPage(undefined)
    void api<Page>('admin/users?page=' + query.page + '&' + query.filters)
      .then(result => {
        if (!current) return
        if (!result.items.length && query.page > 1) setQuery({ ...query, page: query.page - 1 })
        else setPage(result)
      })
      .catch(() => { if (current) setFailed(true) })
    return () => { current = false }
  }, [query])

  return <div className="admin">
    <h1>Naudotojai</h1>
    <form className="directory-search" role="search" aria-label="Naudotojai" onSubmit={event => {
      event.preventDefault()
      const filters = new URLSearchParams()
      for (const [name, value] of new FormData(event.currentTarget)) {
        if (typeof value === 'string' && value.trim()) filters.set(name, value.trim())
      }
      setQuery({ filters: filters.toString(), page: 1 })
    }}>
      <div><label htmlFor="find-email">El. paštas</label>
        <input id="find-email" type="search" name="email" autoComplete="off" placeholder="Ieškoti pagal el. paštą"/></div>
      <div><label htmlFor="find-role">Vaidmuo</label>
        <select id="find-role" name="role"><option value="">Visi</option>{options}</select></div>
      <div><label htmlFor="find-status">Būsena</label>
        <select id="find-status" name="isBlocked">
          <option value="">Visi</option><option value="false">Aktyvūs</option><option value="true">Užblokuoti</option>
        </select></div>
      <button className="primary" type="submit"><Search size={18} aria-hidden="true"/>Ieškoti</button>
    </form>
    {failed ? <p className="notice" role="alert">Nepavyko gauti naudotojų sąrašo. Bandykite dar kartą.</p>
      : !page ? <p role="status">Įkeliamas sąrašas…</p>
      : !page.total ? <p role="status">Naudotojų nerasta.</p>
      : <>
        <div className="directory" role="region" tabIndex={0} aria-label="Naudotojų sąrašas">
          <table>
            <thead><tr>{['El. paštas', 'Vaidmuo', 'Būsena', 'Aktyvios sesijos', 'Veiksmai'].map(label =>
              <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{page.items.map(user => <tr key={user.id}>
              <th scope="row">{user.email}{self === user.id && <small>Jūsų paskyra</small>}</th>
              <td data-label="Vaidmuo">{self === user.id ? roles[user.role] :
                <select aria-label={'Vaidmuo – ' + user.email} value={user.role} onChange={event => {
                  setChange({ user, action: 'role', role: event.target.value as Role })
                }}>{options}</select>}</td>
              <td data-label="Būsena" className={user.isBlocked ? 'blocked' : 'active'}>
                {user.isBlocked ? 'Užblokuotas' : 'Aktyvus'}</td>
              <td data-label="Aktyvios sesijos">{user.activeSessions}</td>
              <td data-label="Veiksmai"><div className="flex flex-wrap gap-2">
                {self !== user.id && <button className="secondary" onClick={() =>
                  setChange({ user, action: user.isBlocked ? 'unblock' : 'block' })}>
                  {user.isBlocked ? labels.unblock : labels.block}</button>}
                {user.activeSessions > 0 && <button className="secondary" onClick={() =>
                  setChange({ user, action: 'revoke-sessions' })}>{labels['revoke-sessions']}</button>}
                {self === user.id && !user.activeSessions && '–'}
              </div></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="pages">
          <button className="secondary" aria-label="Ankstesnis puslapis" disabled={page.page === 1}
            onClick={() => setQuery({ ...query, page: page.page - 1 })}><ChevronLeft/></button>
          <span>{page.page} / {Math.ceil(page.total / page.pageSize)}</span>
          <button className="secondary" aria-label="Kitas puslapis" disabled={page.page * page.pageSize >= page.total}
            onClick={() => setQuery({ ...query, page: page.page + 1 })}><ChevronRight/></button>
        </div>
      </>}
    {change && <Confirmation change={change} done={saved => {
      setChange(undefined)
      if (saved) {
        if (change.user.id === self) return auth.logout()
        setQuery({ ...query })
        toast.success({ id: 'managed', title: 'Pakeitimai išsaugoti.', duration: 3000 })
      }
    }}/>}
  </div>
}
