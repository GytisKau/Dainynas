import { StrictMode, useLayoutEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, useLocation } from 'react-router'
import { AppMenu } from './AppMenu.tsx'
import { paths } from './routes.ts'
import { restoreInitialSection, sectionUrl, useSectionHistory } from './sections.ts'
import { useCatalog, usePage } from './client.ts'
import { useCatalogFeedback } from './messages.ts'
import { MessageCard, ToastProvider } from './Toast.tsx'
import { Browse } from './Browse.tsx'
import { Details } from './Details.tsx'
import { AuthProvider } from './AuthProvider.tsx'
import { AccountPages, accountPaths } from './AccountPages.tsx'
import './style.css'
import './accounts.css'

function Home() {
  const { pathname, search, hash } = useLocation()
  return pathname === '/' ? <Navigate replace to={(search ? paths.songs + search : sectionUrl('songs')) + hash}/> : <App/>
}

function Page({ page, online }: {
  page: ReturnType<typeof usePage>
  online: boolean
}) {
  if (page === null) return <p className="wrap notice">Puslapis nerastas. <Link to={sectionUrl('songs')}>Į katalogą</Link></p>
  if (!page) return <h1 className="wrap loading">Ruošiamas dainynas…</h1>
  if (page.type === 'results') return <Browse {...page}/>
  return <Details key={page.pathname} detail={page.detail} kind={page.kind} online={online}/>
}

function App() {
  const connection = useCatalog()
  const { sync, online } = connection
  const critical = useCatalogFeedback(connection)
  const page = usePage(sync.revision)
  const location = useLocation()
  const account = accountPaths.includes(location.pathname)
  useSectionHistory(account ? location.key : page?.entryKey)
  const back = useRef(sectionUrl('songs'))
  const main = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (!account && Object.values(paths).some(path => location.pathname === path || location.pathname.startsWith(path + '/'))) {
      back.current = location.pathname + location.search
    }
  }, [account, location])
  useLayoutEffect(() => {
    main.current?.focus({ preventScroll: true })
  }, [account ? location.pathname : page?.pathname])
  return <>
    <header className="top">
      <div className="wrap flex items-center">
        <Link to={sectionUrl('songs', location)} className="brand flex items-center gap-3">
          <img src="/icons/dainynas-192.png" width="38" height="38" alt="" />Dainynas
        </Link>
        <AppMenu {...connection}/>
      </div>
    </header>
    <main ref={main} tabIndex={-1}>
      {account ? <AccountPages online={online} back={back.current}/> : critical ? <div className="wrap critical" role="alert">
        <MessageCard kind="error" {...critical}/>
      </div> : <Page page={page} online={online}/>}
    </main>
  </>
}

restoreInitialSection()
createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter useTransitions={false}>
    <ToastProvider><AuthProvider><Home/></AuthProvider></ToastProvider>
  </BrowserRouter></StrictMode>,
)
