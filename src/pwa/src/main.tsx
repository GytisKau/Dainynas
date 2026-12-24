import { StrictMode, useLayoutEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider, Link, Navigate, useLocation } from 'react-router'
import { AppMenu } from './AppMenu.tsx'
import { paths } from './routes.ts'
import { restoreInitialSection, sectionUrl, useSectionHistory } from './sections.ts'
import { useCatalog, usePage, usePersonalCatalog } from './client.ts'
import { useCatalogFeedback } from './messages.ts'
import { MessageCard, ToastProvider } from './Toast.tsx'
import { Browse } from './Browse.tsx'
import { Details } from './Details.tsx'
import { AuthProvider, useAuth } from './AuthProvider.tsx'
import { Editor } from './Editor.tsx'
import { AccountPages, isAccountPage } from './AccountPages.tsx'
import './style.css'
import './accounts.css'
import './personal.css'
import './publication.css'

function Home() {
  const { pathname, search, hash } = useLocation()
  return pathname === '/' ? <Navigate replace to={(search ? paths.songs + search : sectionUrl('songs')) + hash}/> : <App/>
}

function Page({ page, online, personal }: {
  page: ReturnType<typeof usePage>
  personal: ReturnType<typeof usePersonalCatalog>
  online: boolean
}) {
  const { status, user } = useAuth()
  if (page === null) return <p className="wrap notice">Puslapis nerastas. <Link to={sectionUrl('songs')}>Į katalogą</Link></p>
  if (!page) return <h1 className="wrap loading">Ruošiamas dainynas…</h1>
  if (page.type === 'results') return <Browse {...page} personal={user?.role === 'User' && !personal?.failed}/>
  if (page.type === 'editor' || page.pathname.includes('/mano/')) {
    if (status === 'restoring' || (user?.role === 'User' && !page.owner && !personal?.failed)) {
      return <p className="wrap loading" role="status">Ruošiamas asmeninis katalogas…</p>
    }
    if (!page.owner || !online) return <section className="wrap account">
      <Link to={sectionUrl(page.kind)} className="back">Grįžti į katalogą</Link>
      <h1>{!online || status === 'offline' ? 'Reikalingas ryšys' : personal?.failed
        ? 'Asmeninis katalogas nepasiekiamas' : 'Šis puslapis skirtas registruotiems naudotojams.'}</h1>
      {online && !user && <Link className="back" to="/prisijungti">Prisijungti</Link>}
    </section>
  }
  if (page.type === 'editor') return page.records &&
    <Editor key={page.pathname} kind={page.kind} itemId={page.itemId} records={page.records}/>
  return <Details key={page.pathname} detail={page.detail} kind={page.kind} online={online}/>
}

function App() {
  const connection = useCatalog()
  const { sync, online } = connection
  const critical = useCatalogFeedback(connection)
  const personal = usePersonalCatalog()
  const page = usePage(sync.revision, personal)
  const location = useLocation()
  const account = isAccountPage(location.pathname)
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
      </div> : <Page page={page} personal={personal} online={online}/>}
    </main>
  </>
}

restoreInitialSection()
const router = createBrowserRouter([{ path: '*', element: <ToastProvider><AuthProvider><Home/></AuthProvider></ToastProvider> }])
createRoot(document.getElementById('root')!).render(
  <StrictMode><RouterProvider router={router} useTransitions={false}/></StrictMode>,
)
