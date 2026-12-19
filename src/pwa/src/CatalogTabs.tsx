import { Disc3, LayoutGrid, Music2, Users } from 'lucide-react'
import { Link } from 'react-router'
import { kinds, names, type Kind } from './query.ts'
import { catalogUrl } from './routes.ts'

const icons = { songs: Music2, performers: Users, albums: Disc3 }

export function CatalogTabs({ kind, params, detail = false }: {
  kind?: Kind
  params: URLSearchParams
  detail?: boolean
}) {
  return <nav className="catalog-tabs" aria-label="Katalogas">
    {[undefined, ...kinds].map(k => {
      const Icon = k ? icons[k] : LayoutGrid
      return <Link key={k ?? 'all'} to={catalogUrl(params, k)}
        aria-current={k === kind ? (detail ? 'location' : 'page') : undefined}>
        <Icon size={20} aria-hidden="true"/>
        {k ? names[k] : 'Visi'}
      </Link>
    })}
  </nav>
}
