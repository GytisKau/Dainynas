import { useEffect, useId, useLayoutEffect, useState, ViewTransition } from 'react'
import { Link, useLocation } from 'react-router'
import { ArrowLeft, ExternalLink, ImageOff } from 'lucide-react'
import type { Detail } from './search.ts'
import { singular, type Kind } from './query.ts'
import { Rows } from './Rows.tsx'
import { CatalogTabs } from './CatalogTabs.tsx'
import { detailUrl, returnUrl } from './routes.ts'
import { sectionUrl } from './sections.ts'
import { useToast } from './Toast.tsx'
import { mediaErrors } from './messages.ts'
import { RecordActions } from './RecordActions.tsx'

function ArchiveMedia({ type, src, title }: { type: keyof typeof mediaErrors, src: string, title: string }) {
  const toast = useToast()
  const id = useId()
  const [failed, setFailed] = useState(false)
  const error = mediaErrors[type]
  useLayoutEffect(() => () => toast.dismiss(id), [id, toast])

  function report() {
    setFailed(true)
    toast.error({ id, ...error })
  }

  if (type === 'audio') {
    return <audio controls preload="none" aria-label={title} src={src} onError={report}
      aria-description={failed ? error.title : undefined}
      onCanPlay={() => { setFailed(false); toast.dismiss(id) }}/>
  }
  if (failed) return <ImageOff className="photo-missing" role="img" aria-label={error.title}/>
  return <img className="portrait" src={src} width="220" height="240" alt={title} onError={report}/>
}

export function Details({ kind, detail, online }: { kind: Kind, detail?: Detail, online: boolean }) {
  const { state, search } = useLocation()
  const back: string = state?.back ?? (search ? returnUrl(kind, search) : sectionUrl(kind))
  const title = detail?.kind === 'songs' ? detail.song.title
    : detail?.kind === 'performers' ? detail.performer.name : detail?.album.title
  const id = detail?.kind === 'songs' ? detail.song.id
    : detail?.kind === 'performers' ? detail.performer.id : detail?.album.id

  useEffect(() => {
    document.title = (id && id < 0 ? 'Privatus įrašas' : title ?? 'Katalogas') + ' · Dainynas'
  }, [title, id])

  return <>
    <ViewTransition default="none" enter="catalog-detail" exit="catalog-detail">
      <article className="wrap detail">
        <Link to={back} className="back"><ArrowLeft size={17}/>Grįžti į katalogą</Link>
        {detail ? <>
          <p className="kicker">{singular[kind]}</p>
          <h1>{title}</h1>
          {id && id < 0 && <RecordActions kind={kind} id={id} back={back} title={title!} detail={detail}/>}
          {detail.kind === 'songs' ? <>
            <p className="facts">
              {detail.performer ? <Link to={detailUrl('performers', detail.performer.id, back)} state={{ back }}>
                {detail.performer.name}</Link> : <span>Pateikėjas nepasiekiamas</span>}
              {detail.song.recordingYear && <span>{detail.song.recordingYear} m.</span>}
              <span>{detail.song.recordingPlace}</span>
            </p>
            {detail.song.audioUrl && (online ?
              <ArchiveMedia key={detail.song.audioUrl} type="audio" src={detail.song.audioUrl} title={detail.song.title}/>
              : <p>Įrašo galima klausytis prisijungus prie interneto.</p>)}
            {detail.song.lyrics && <section><h2>Dainos žodžiai</h2><p className="lyrics">{detail.song.lyrics}</p></section>}
            {detail.song.externalArchiveUrl && <a className="back" target="_blank" rel="noreferrer" href={detail.song.externalArchiveUrl}>
              Archyvo šaltinis <ExternalLink size={16}/></a>}
            {detail.albums.length > 0 && <section><h2>Albumai</h2><Rows rows={detail.albums} back={back}/></section>}
          </> : <>
            {detail.kind === 'performers' ? <>
              <p className="facts">
                {detail.performer.birthYear && <span>Gimė {detail.performer.birthYear} m.</span>}
                <span>{detail.performer.residence}</span>
              </p>
              {detail.performer.photoUrl && online &&
                <ArchiveMedia key={detail.performer.photoUrl} type="photo" src={detail.performer.photoUrl} title={detail.performer.name}/>}
            </> : <p className="facts">{detail.album.description}</p>}
            <section>
              <h2>Dainos</h2>
              {detail.songs.length ? <Rows rows={detail.songs} ordered={detail.kind === 'albums'} back={back}/>
                : <p>Dainų nėra.</p>}
            </section>
          </>}
        </> : <h1>Įrašo kataloge nėra</h1>}
      </article>
    </ViewTransition>
    <CatalogTabs kind={kind} back={back}/>
  </>
}
