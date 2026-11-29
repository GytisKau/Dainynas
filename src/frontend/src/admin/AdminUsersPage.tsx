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

  const sessionsDialog = useRef<HTMLDialogElement>(null)
  const [sessionsTarget, setSessionsTarget] = useState<AdminUser | null>(null)

  const roleDialog = useRef<HTMLDialogElement>(null)
  const [roleTarget, setRoleTarget] = useState<AdminUser | null>(null)
  const [selectedRole, setSelectedRole] = useState<AdminUser['role']>('User')
  const [roleError, setRoleError] = useState('')

  function openSessionsDialog(user: AdminUser) {
    if (saving.current || currentUserId === null || String(user.id) === currentUserId) {
      return
    }

    setSessionsTarget(user)
    sessionsDialog.current?.showModal()
  }

  async function revokeSessions() {
    if (!sessionsTarget || saving.current || currentUserId === null ||
        String(sessionsTarget.id) === currentUserId) {
      return
    }

    saving.current = true
    setBusy(true)

    try {
      const response = await fetch(`/api/admin/users/${sessionsTarget.id}/revoke-sessions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      })

      if (response.status === 204) {
        notify('success', `Paskyros „${sessionsTarget.email}“ sesijos atšauktos.`)
        retry()
      } else if (response.status === 404) {
        notify('error', 'Naudotojo paskyra nerasta.')
        retry()
      } else if (response.status === 401) {
        notify('error', 'Tavo sesija baigėsi. Prisijunk iš naujo.')
      } else if (response.status === 403) {
        notify('error', 'Neturi teisės atšaukti šios paskyros sesijų.')
      } else {
        notify('error', `Sesijų atšaukti nepavyko (HTTP ${response.status}).`)
      }
    } catch {
      notify('error', 'Nepavyko gauti serverio atsakymo. Patikrink aktyvių sesijų skaičių.')
      retry()
    } finally {
      sessionsDialog.current?.close()
      saving.current = false
      setBusy(false)
    }
  }

  function openRoleDialog(user: AdminUser) {
    if (saving.current || currentUserId === null || String(user.id) === currentUserId) {
      return
    }

    setRoleTarget(user)
    setSelectedRole(user.role)
    setRoleError('')
    roleDialog.current?.showModal()
  }

  async function saveRole(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()

    if (
      !roleTarget || saving.current || selectedRole === roleTarget.role ||
      currentUserId === null || String(roleTarget.id) === currentUserId
    ) {
      return
    }

    saving.current = true
    setBusy(true)
    setRoleError('')

    try {
      const response = await fetch(`/api/admin/users/${roleTarget.id}/role`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ role: selectedRole }),
      })

      if (response.status === 204) {
        roleDialog.current?.close()
        notify('success', `Paskyrai „${roleTarget.email}“ nustatyta rolė „${roleLabels[selectedRole]}“.`)
        retry()
        return
      }

      if (response.status === 404 || response.status === 409) {
        const problem = await response.json().catch(() => null)
        let message = 'Paskyros duomenys tuo pat metu pasikeitė. Patikrink atnaujintą sąrašą.'

        if (response.status === 404) {
          message = 'Naudotojo paskyra nerasta.'
        } else if (problem?.message === 'Cannot remove the last active administrator.') {
          message = 'Paskutinio aktyvaus administratoriaus rolės pakeisti negalima.'
        }

        roleDialog.current?.close()
        notify('error', message)
        retry()
        return
      }

      switch (response.status) {
        case 400:
          setRoleError('Pasirinkta rolė netinkama.')
          break
        case 401:
          setRoleError('Sesija baigėsi. Prisijunk iš naujo.')
          break
        case 403:
          setRoleError('Neturi teisės keisti šios paskyros rolės.')
          break
        default:
          setRoleError(`Rolės pakeisti nepavyko (HTTP ${response.status}).`)
      }
    } catch {
      roleDialog.current?.close()
      notify('error', 'Nepavyko gauti serverio atsakymo. Patikrink paskyros rolę sąraše.')
      retry()
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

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
                              icon: 'edit',
                              label: 'Keisti rolę…',
                              onSelect: () => openRoleDialog(user),
                            },
                            {
                              icon: user.isBlocked ? 'unblock' : 'block',
                              label: user.isBlocked ? 'Atblokuoti paskyrą' : 'Blokuoti paskyrą',
                              onSelect: () => void changeBlockedStatus(user),
                            },
                            ...(Number(user.activeSessions) > 0 ? [{
                              icon: 'revokeSessions' as const,
                              label: 'Atšaukti sesijas…',
                              onSelect: () => openSessionsDialog(user),
                            }] : []),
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

      <dialog
        ref={roleDialog}
        aria-labelledby="change-role-title"
        aria-describedby="change-role-account"
        onCancel={(event) => {
          if (saving.current) event.preventDefault()
        }}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md
                  overflow-y-auto rounded-xl border border-line bg-surface p-5
                  text-ink backdrop:bg-black/60 md:p-7"
      >
        <h2 id="change-role-title" className="text-xl font-semibold">
          Keisti paskyros rolę
        </h2>
        <p id="change-role-account" className="mt-2 wrap-anywhere font-medium">
          {roleTarget?.email}
        </p>

        <form onSubmit={saveRole} className="mt-5">
          <label>
            Rolė
            <select
              autoFocus
              value={selectedRole}
              disabled={busy}
              onChange={(event) => setSelectedRole(event.target.value as AdminUser['role'])}
              className={fieldClass}
            >
              {Object.entries(roleLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>

          <p className="mt-3 text-sm text-muted">
            Pakeitus rolę, naudotojas turės prisijungti iš naujo.
          </p>

          {roleError && <p role="alert" className="mt-3 text-sm">{roleError}</p>}

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => roleDialog.current?.close()}
              className="min-h-11 cursor-pointer rounded-lg border border-field-border
                        px-4 hover:bg-hover disabled:opacity-60"
            >
              Atšaukti
            </button>
            <button
              type="submit"
              disabled={busy || !roleTarget || selectedRole === roleTarget.role}
              className="min-h-11 cursor-pointer rounded-lg bg-accent px-4 font-semibold
                        text-on-accent enabled:hover:bg-accent-hover
                        disabled:cursor-default disabled:opacity-50"
            >
              {busy ? 'Išsaugoma…' : 'Išsaugoti'}
            </button>
          </div>
        </form>
      </dialog>
      <dialog
        ref={sessionsDialog}
        aria-labelledby="revoke-sessions-title"
        aria-describedby="revoke-sessions-description"
        onCancel={(event) => {
          if (saving.current) event.preventDefault()
        }}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl
                  border border-line bg-surface p-5 text-ink backdrop:bg-black/60 md:p-7"
      >
        <h2 id="revoke-sessions-title" className="text-xl font-semibold">
          Atšaukti visas sesijas?
        </h2>
        <p id="revoke-sessions-description" className="mt-3 wrap-anywhere">
          Paskyros <strong>{sessionsTarget?.email}</strong> naudotojui visuose
          įrenginiuose reikės prisijungti iš naujo.
        </p>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={() => sessionsDialog.current?.close()}
            className="min-h-11 cursor-pointer rounded-lg border border-field-border
                      px-4 hover:bg-hover disabled:opacity-60"
          >
            Grįžti
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void revokeSessions()}
            className="min-h-11 cursor-pointer rounded-lg bg-accent px-4 font-semibold
                      text-on-accent enabled:hover:bg-accent-hover disabled:opacity-60"
          >
            {busy ? 'Atšaukiama…' : 'Atšaukti sesijas'}
          </button>
        </div>
      </dialog>
    </main>
  )
}