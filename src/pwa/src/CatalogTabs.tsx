import { memo } from 'react'
import { Disc3, Music2, Users } from 'lucide-react'
import { Link } from 'react-router'
import { kinds, names, type Kind } from './query.ts'
import { paths } from './routes.ts'

const icons = { songs: Music2, performers: Users, albums: Disc3 }

export const CatalogTabs = memo(function CatalogTabs({ kind, back }: { kind: Kind, back?: string }) {
  const restore = back && back.split('?')[0] === paths[kind]
  return <nav className="catalog-tabs" aria-label="Katalogas">
    {kinds.map(k => {
      const Icon = icons[k]
      return <Link key={k} to={k === kind && restore ? back : paths[k]}
        aria-current={k === kind ? (back ? 'location' : 'page') : undefined}>
        <Icon size={20} aria-hidden="true"/>
        {names[k]}
      </Link>
    })}
  </nav>
})
