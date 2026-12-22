import { memo } from 'react'
import { Disc3, Music2, Users } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import { kinds, names, type Kind } from './query.ts'
import { paths } from './routes.ts'
import { sectionUrl } from './sections.ts'

const icons = { songs: Music2, performers: Users, albums: Disc3 }

export const CatalogTabs = memo(function CatalogTabs({ kind, back }: { kind: Kind, back?: string }) {
  const location = useLocation()
  return <nav className="catalog-tabs" aria-label="Katalogas">
    {kinds.map(k => {
      const Icon = icons[k]
      const target = back && back.split('?')[0] === paths[k] ? back : sectionUrl(k, location)
      return <Link key={k} to={target}
        aria-current={k === kind ? (back ? 'location' : 'page') : undefined}>
        <Icon size={20} aria-hidden="true"/>
        {names[k]}
      </Link>
    })}
  </nav>
})
