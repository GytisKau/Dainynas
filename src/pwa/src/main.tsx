import { StrictMode, useLayoutEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link } from 'react-router'
import { CheckCheck, CloudOff, RefreshCw, WifiOff } from 'lucide-react'
import { refresh, useCatalog, usePage } from './client.ts'
import { Browse } from './Browse.tsx'
import { Details } from './Details.tsx'
import './style.css'

function Header({ sync, online, shell, crashed }: ReturnType<typeof useCatalog>) {
  const busy = !crashed && sync.phase !== 'ready' && sync.phase !== 'failed'
  const checked = sync.checked && new Date(sync.checked)
  const message = crashed ? 'Katalogo klaida'
    : !online ? 'Be interneto'
    : sync.phase === 'failed' ? 'Atnaujinti nepavyko'
    : sync.phase === 'downloading' ? 'Atsiunčiamas katalogas…'
    : busy ? 'Tikrinamas katalogas…'
    : sync.saved && shell ? 'Pasiekiama be interneto' : 'Pasiekiama tik dabar'
  const StatusIcon = !online ? WifiOff : !sync.saved || sync.phase === 'failed' ? CloudOff : CheckCheck
  return <header className="top">
    <div className="wrap flex items-center justify-between gap-3">
      <Link to="/" className="brand flex items-center gap-3">
        <img src="/icons/dainynas-192.png" width="38" height="38" alt="" />Dainynas
      </Link>
      <div className="flex items-center gap-2 sm:gap-4">
        <div className="sync">
          <div className="flex items-center justify-end gap-1">
            {busy ? <progress aria-label={message}/> : <StatusIcon size={16} aria-hidden="true"/>}
            {message}
          </div>
          {checked && <small>Tikrinta <time dateTime={checked.toISOString()}>
            <span className="date">{checked.toLocaleDateString('lt-LT')} </span>
            {checked.toLocaleTimeString('lt-LT', { timeStyle: 'short' })}
          </time></small>}
        </div>
        <button className="refresh" title="Atnaujinti katalogą" aria-label="Atnaujinti katalogą"
          disabled={busy} onClick={crashed ? () => location.reload() : refresh}>
          <RefreshCw size={17} aria-hidden="true" />
        </button>
      </div>
    </div>
  </header>
}

function Page({ page, online, failed }: {
  page: ReturnType<typeof usePage>
  online: boolean
  failed: boolean
}) {
  if (page === null) return <p className="wrap notice">Puslapis nerastas. <Link to="/">Į katalogą</Link></p>
  if (!page) return failed ? null : <h1 className="wrap loading">Ruošiamas dainynas…</h1>
  if (page.type === 'results') return <Browse kind={page.kind} results={page.results}/>
  return <Details key={page.pathname} detail={page.detail} kind={page.kind} online={online}/>
}

function App() {
  const connection = useCatalog()
  const { sync, online, crashed } = connection
  const page = usePage(sync.revision)
  const main = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [page?.pathname])
  return <>
    <Header {...connection}/>
    <main ref={main} tabIndex={-1}>
      {crashed || sync.phase === 'failed' ? <div className="wrap notice" role="alert">
        {crashed ? 'Nepavyko paleisti katalogo.' : sync.revision
          ? 'Nepavyko atnaujinti katalogo. Rodoma išsaugota versija.'
          : 'Nepavyko atsisiųsti katalogo. Pirmą kartą reikalingas interneto ryšys.'}
        <button onClick={crashed ? () => location.reload() : refresh}>Bandyti dar kartą</button>
      </div> : null}
      {!sync.saved && sync.revision && <p className="wrap notice">Nepavyko išsaugoti katalogo. Atlaisvinkite vietos įrenginyje.</p>}
      {!crashed && <Page page={page} online={online} failed={sync.phase === 'failed'}/>}
    </main>
  </>
}

// Input values are read from the URL. Deferred updates can drop rapid keystrokes.
createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter useTransitions={false}><App/></BrowserRouter></StrictMode>)
