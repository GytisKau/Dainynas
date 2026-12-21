import { startTransition, useEffect, useEffectEvent, useLayoutEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { pageRequest } from './routes.ts'
import type { Kind } from './query.ts'
import type { Detail, Results } from './search.ts'
import type { Request, Reply } from './data.worker.ts'
import type { SyncState } from './sync.ts'

const worker = new Worker(new URL('./data.worker.ts', import.meta.url), { type: 'module' })

function send(request: Request) {
  worker.postMessage(request)
}

export function refresh() {
  send({ type: 'refresh', force: true })
}

export function useCatalog() {
  const [sync, setSync] = useState<SyncState>({ phase: 'loading', saved: false })
  const [online, setOnline] = useState(navigator.onLine)
  const [shell, setShell] = useState(false)
  const [crashed, setCrashed] = useState(false)

  useEffect(() => {
    const receive = (e: MessageEvent<Reply>) => {
      if (e.data.type === 'state') setSync(e.data.state)
    }
    const check = () => {
      setOnline(navigator.onLine)
      if (!document.hidden) send({ type: 'refresh', force: false })
    }
    const offline = () => setOnline(false)
    const crash = () => setCrashed(true)
    worker.addEventListener('message', receive)
    worker.addEventListener('error', crash)
    window.addEventListener('online', check)
    window.addEventListener('offline', offline)
    document.addEventListener('visibilitychange', check)
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)
        .then(() => setShell(true)).catch(() => setShell(false))
    }
    send({ type: 'refresh', force: false })
    return () => {
      worker.removeEventListener('message', receive)
      worker.removeEventListener('error', crash)
      window.removeEventListener('online', check)
      window.removeEventListener('offline', offline)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])

  return { sync, online, shell, crashed }
}

let sequence = 0
type Page =
  | { type: 'results', pathname: string, kind: Kind, results: Results, search: string }
  | { type: 'detail', pathname: string, kind: Kind, detail?: Detail }

// Keep the old page visible until the worker has filled the destination.
// Only route changes participate in the slide, so typing stays synchronous.
export function usePage(revision?: string) {
  const { pathname, search } = useLocation()
  const [page, setPage] = useState<Page | null>()
  const display = useEffectEvent((next: Page) => {
    if (page && page.pathname !== next.pathname) startTransition(() => setPage(next))
    else setPage(next)
  })
  useLayoutEffect(() => {
    if (!revision) return
    const request = pageRequest(pathname, search)
    if (!request) {
      setPage(null)
      return
    }
    const id = ++sequence
    const receive = ({ data }: MessageEvent<Reply>) => {
      if (data.type === 'state' || data.id !== id) return
      if (request.type === 'search' && data.type === 'results') {
        display({ ...data, pathname, search, kind: request.query.kind })
      } else if (request.type === 'detail' && data.type === 'detail') {
        display({ ...data, pathname, kind: request.kind })
      }
    }
    worker.addEventListener('message', receive)
    send({ ...request, id })
    return () => worker.removeEventListener('message', receive)
  }, [pathname, search, revision])
  return page
}
