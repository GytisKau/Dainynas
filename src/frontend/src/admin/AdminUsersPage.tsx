import { useRef, useState, type SubmitEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router'
import Pagination from '../catalog/Pagination'
import { useCatalogResults } from '../catalog/useCatalogResults'
import RowActions from '../components/RowActions'
import { useToast } from '../components/useToast'

const roleLabels = {
  User: 'Naudotojas',
  Moderator: 'Moderatorius',
  Admin: 'Administratorius',
}

type AdminUser = {
  id: number | string
  email: string
  role: keyof typeof roleLabels
  isBlocked: boolean
  activeSessions: number | string
}

type UserList = {
  items: AdminUser[]
  totalItems: number | string
  totalPages: number | string
}

const fieldClass = 'mt-1 block min-h-11 w-full rounded-lg border border-field-border bg-field px-3'
const cellClass = 'px-4 py-3 text-left'

export default function AdminUsersPage({ token }: { token: string }) {
  const [params, setParams] = useSearchParams()

  const email = params.get('email') ?? ''
  const role = params.get('role') ?? ''
  const isBlocked = params.get('isBlocked') ?? ''
  const requestedPage = Number(params.get('page') ?? '1')
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1

  const query = new URLSearchParams({ page: String(page), pageSize: '10' })
  if (email) query.set('email', email)
  if (role) query.set('role', role)
  if (isBlocked) query.set('isBlocked', isBlocked)

  const { catalog, showLoading, retry } = useCatalogResults<UserList>(
    `/api/admin/users?${query}`,
    token,
  )

  const { catalog: account, retry: retryAccount } = useCatalogResults<{
    id: number | string
  }>('/api/Auth/me', token)

  const currentUserId = account.status === 'ready' && account.data
    ? String(account.data.id)
    : null

  const notify = useToast()
  const saving = useRef(false)
  const [busy, setBusy] = useState(false)

  async function changeBlockedStatus(user: AdminUser) {
    if (saving.current || currentUserId === null || String(user.id) === currentUserId) {
      return
    }

    const block = !user.isBlocked
    const action = block ? 'block' : 'unblock'

    saving.current = true
    setBusy(true)

    try {
      const response = await fetch(`/api/admin/users/${user.id}/${action}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })

      if (response.status === 204) {
        notify('success', block
          ? `Paskyra „${user.email}“ užblokuota.`
          : `Paskyra „${user.email}“ atblokuota.`)
        retry()
        return
      }

      if (response.status === 409) {
        const problem = await response.json().catch(() => null)
        const message = problem?.message === 'Cannot block the last active administrator.'
          ? 'Paskutinio aktyvaus administratoriaus užblokuoti negalima.'
          : 'Paskyros duomenys tuo pat metu pasikeitė. Patikrink atnaujintą sąrašą.'

        notify('error', message)
        retry()
        return
      }

      if (response.status === 404) {
        notify('error', 'Naudotojo paskyra nerasta.')
        retry()
        return
      }

      if (response.status === 401 || response.status === 403) {
        notify('error', response.status === 401
          ? 'Sesija baigėsi. Prisijunk iš naujo.'
          : 'Neturi teisės keisti šios paskyros būsenos.')
        return
      }

      notify('error', `Paskyros būsenos pakeisti nepavyko (HTTP ${response.status}).`)
    } catch {
      notify('error', 'Nepavyko gauti serverio atsakymo. Patikrink paskyros būseną sąraše.')
      retry()
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  function search(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    const fields = new FormData(event.currentTarget)
    const next = new URLSearchParams()

    for (const key of ['email', 'role', 'isBlocked']) {
      const value = String(fields.get(key) ?? '').trim()
      if (value) next.set(key, value)
    }

    setParams(next)
  }

  function pageParams(number: number) {
    const next = new URLSearchParams(params)
    if (number === 1) next.delete('page')
    else next.set('page', String(number))
    return next
  }

  const data = catalog.status === 'ready' ? catalog.data : null
  const lastPage = Math.max(1, Number(data?.totalPages ?? 1))

  if (data && page > lastPage) {
    return <Navigate replace to={{ search: pageParams(lastPage).toString() }} />
  }

  return (
    <main className="mx-auto w-full max-w-308 flex-1 px-4 py-8">
      <h1 className="text-3xl font-semibold text-accent">Naudotojai</h1>

      <form
        key={params.toString()}
        onSubmit={search}
        className="my-5 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]"
      >
        <label>
          El. paštas
          <input
            type="search"
            name="email"
            defaultValue={email}
            placeholder="El. paštas arba jo dalis"
            className={fieldClass}
          />
        </label>

        <label>
          Rolė
          <select name="role" defaultValue={role} className={fieldClass}>
            <option value="">Visos rolės</option>
            {Object.entries(roleLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>

        <label>
          Paskyros būsena
          <select name="isBlocked" defaultValue={isBlocked} className={fieldClass}>
            <option value="">Visos būsenos</option>
            <option value="false">Neužblokuota</option>
            <option value="true">Užblokuota</option>
          </select>
        </label>

        <button
          type="submit"
          className="min-h-11 cursor-pointer rounded-lg bg-accent px-4
                    font-semibold text-on-accent transition-colors hover:bg-accent-hover"
        >
          Ieškoti
        </button>
      </form>

      {account.status === 'error' && (
        <div role="alert" className="mb-4">
          <p>Nepavyko nustatyti tavo paskyros. Naudotojų veiksmai laikinai nepasiekiami.</p>
          <button
            type="button"
            onClick={retryAccount}
            className="mt-2 cursor-pointer underline"
          >
            Bandyti dar kartą
          </button>
        </div>
      )}

      {showLoading && <p role="status">Įkeliami naudotojai…</p>}

      {catalog.status === 'error' && (
        <div role="alert">
          <p>Nepavyko įkelti naudotojų sąrašo.</p>
          <button type="button" onClick={retry} className="mt-2 cursor-pointer underline">
            Bandyti dar kartą
          </button>
        </div>
      )}

      {data && (data.items.length === 0 ? (
        <p>Pagal pasirinktus filtrus naudotojų nerasta.</p>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted">Rasta naudotojų: {data.totalItems}</p>

          <div className="overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-xl border-collapse text-sm">
              <caption className="sr-only">Naudotojų sąrašas</caption>
              <thead className="border-b border-line bg-chrome text-muted">
                <tr>
                  <th scope="col" className={cellClass}>El. paštas</th>
                  <th scope="col" className={cellClass}>Rolė</th>
                  <th scope="col" className={cellClass}>Paskyros būsena</th>
                  <th scope="col" className="px-4 py-3 text-right">Aktyvios sesijos</th>
                  <th scope="col" className={cellClass}>Veiksmai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.items.map((user) => (
                  <tr key={user.id}>
                    <th scope="row" className={`${cellClass} wrap-anywhere font-medium`}>
                      {user.email}
                    </th>
                    <td className={cellClass}>{roleLabels[user.role]}</td>
                    <td className={cellClass}>
                      {user.isBlocked ? 'Užblokuota' : 'Neužblokuota'}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {user.activeSessions}
                    </td>
                    <td className={cellClass}>
                      {String(user.id) === currentUserId ? (
                        <span className="text-sm text-muted">Jūsų paskyra</span>
                      ) : (
                        <RowActions
                          label={`Paskyros „${user.email}“ veiksmai`}
                          disabled={busy || currentUserId === null}
                          actions={[
                            {
                              icon: user.isBlocked ? 'unblock' : 'block',
                              label: user.isBlocked ? 'Atblokuoti paskyrą' : 'Blokuoti paskyrą',
                              onSelect: () => void changeBlockedStatus(user),
                            },
                          ]}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination
            page={page}
            totalPages={Number(data.totalPages)}
            onPageChange={(number) => setParams(pageParams(number))}
          />
        </>
      ))}
    </main>
  )
}