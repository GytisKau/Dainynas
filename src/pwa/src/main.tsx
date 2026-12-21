import { StrictMode, useLayoutEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, useLocation } from 'react-router'
import { AppMenu } from './AppMenu.tsx'
import { paths } from './routes.ts'
import { useCatalog, usePage } from './client.ts'
import { useCatalogFeedback } from './messages.ts'
import { MessageCard, ToastProvider } from './Toast.tsx'
import { Browse } from './Browse.tsx'
import { Details } from './Details.tsx'
import './style.css'

function Home() {
  const { pathname, search, hash } = useLocation()
  return pathname === '/' ? <Navigate replace to={{ pathname: paths.songs, search, hash }}/> : <App/>
}

function Page({ page, online }: {
  page: ReturnType<typeof usePage>
  online: boolean
}) {
  if (page === null) return <p className="wrap notice">Puslapis nerastas. <Link to={paths.songs}>Į katalogą</Link></p>
  if (!page) return <h1 className="wrap loading">Ruošiamas dainynas…</h1>
  if (page.type === 'results') return <Browse kind={page.kind} results={page.results} back={page.pathname + page.search}/>
  return <Details key={page.pathname} detail={page.detail} kind={page.kind} online={online}/>
}

function App() {
  const connection = useCatalog()
  const { sync, online } = connection
  const critical = useCatalogFeedback(connection)
  const page = usePage(sync.revision)
  const main = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [page?.pathname])
  return <>
    <header className="top">
      <div className="wrap flex items-center">
        <Link to={paths.songs} className="brand flex items-center gap-3">
          <img src="/icons/dainynas-192.png" width="38" height="38" alt="" />Dainynas
        </Link>
        <AppMenu {...connection}/>
      </div>
    </header>
    <main ref={main} tabIndex={-1}>
      {critical ? <div className="wrap critical" role="alert">
        <MessageCard kind="error" {...critical}/>
      </div> : <Page page={page} online={online}/>}
    </main>
  </>
}

// Input values are read from the URL. Deferred updates can drop rapid keystrokes.
createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter useTransitions={false}>
    <ToastProvider><Home/></ToastProvider>
  </BrowserRouter></StrictMode>,
)
