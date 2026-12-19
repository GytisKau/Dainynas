import { useEffect, useState, ViewTransition } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { ArrowDownUp, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { kinds, names, type Kind } from './query.ts'
import type { Results } from './search.ts'
import { SearchBox } from './SearchBox.tsx'
import { Rows } from './Rows.tsx'
import { catalogUrl } from './routes.ts'
import { CatalogTabs } from './CatalogTabs.tsx'

export function Browse({ kind, results }: { kind?: Kind, results: Results }) {
  const [params, setParams] = useSearchParams()
  const { pathname, search } = useLocation()
  const q = params.get('q') ?? ''
  const sort = params.get('sort')
  const total = kinds.reduce((sum, k) => sum + results.groups[k].total, 0)
  const count = kind ? results.groups[kind].total : total
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    document.title = (kind ? names[kind] : 'Lietuvių dainų archyvas') + ' · Dainynas'
  }, [kind])
  useEffect(() => {
    const timeout = setTimeout(() => setAnnouncement('Rezultatų skaičius – ' + count), 350)
    return () => clearTimeout(timeout)
  }, [count])

  function update(key: string, value: string) {
    const next = new URLSearchParams(params)
    next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  function group(k: Kind) {
    const data = results.groups[k]
    if (!data.total) return null
    return <section className={'group-list ' + k} key={k}>
      <div className="group-heading">
        <h2>{names[k]} <span>{data.total}</span></h2>
        {!kind && data.pages > 1 && <Link to={catalogUrl(params, k)}>{k === 'songs' ? 'Rodyti visas' : 'Rodyti visus'} <ArrowRight size={16}/></Link>}
      </div>
      <Rows rows={data.rows} back={pathname + search}/>
      {kind && data.pages > 1 && <nav className="pages" aria-label="Puslapiai">
        {data.page > 1 && <Link to={catalogUrl(params, k, data.page - 1)} onClick={() => window.scrollTo(0, 0)}
          aria-label="Ankstesnis puslapis"><ChevronLeft/></Link>}
        <span>{data.page} / {data.pages}</span>
        {data.page < data.pages && <Link to={catalogUrl(params, k, data.page + 1)} onClick={() => window.scrollTo(0, 0)}
          aria-label="Kitas puslapis"><ChevronRight/></Link>}
      </nav>}
    </section>
  }

  return <div className="wrap catalog">
    <div className="tools">
      <h1>Lietuvių dainų archyvas</h1>
      <SearchBox q={q} change={value => update('q', value)} suggestions={results.suggestions}/>
      <CatalogTabs kind={kind} params={params}/>
      <label className="sort">
        <ArrowDownUp size={16} aria-hidden="true"/>
        <span className="sr-only">Rikiuoti</span>
        <select value={sort === 'name' || sort === 'year' ? sort : 'rank'} onChange={e => update('sort', e.target.value)}>
          <option value="rank">{q ? 'Pagal atitikimą' : 'Numatyta tvarka'}</option>
          <option value="name">Pagal abėcėlę</option>
          <option value="year">Pagal metus</option>
        </select>
      </label>
    </div>
    <p className="sr-only" role="status">{announcement}</p>
    <ViewTransition key={kind ?? 'all'} default="none" enter="catalog-list" exit="catalog-list">
      <div>
        {count === 0 ? <div className="empty">
          <h2>Nieko nerasta</h2><p>Pabandykite kitus žodžius arba pašalinkite filtrą.</p>
          <Link to="/">Visas katalogas</Link>
        </div> : kind ? group(kind) :
          <div className={results.groups.songs.total && (results.groups.performers.total || results.groups.albums.total)
            ? 'columns' : 'single'}>
            {group('songs')}
            <div>{group('performers')}{group('albums')}</div>
          </div>}
      </div>
    </ViewTransition>
  </div>
}
