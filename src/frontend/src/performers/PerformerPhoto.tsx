import { useEffect, useState } from 'react'
import { ArchiveMedia } from '../songs/ArchiveMedia'

type Props = {
  photoMediaId?: string | null
  photoUrl?: string | null
  label: string
  token?: string
}

export default function PerformerPhoto({ photoMediaId, photoUrl, label, token }: Props) {
  if (photoMediaId) {
    return (
      <UploadedPhoto
        key={`${photoMediaId}:${token ?? ''}`}
        id={photoMediaId}
        token={token}
        label={label}
      />
    )
  }

  return photoUrl
    ? <ArchiveMedia key={photoUrl} kind="photo" src={photoUrl} label={label} />
    : null
}

function UploadedPhoto({ id, token, label }: {
  id: string
  token?: string
  label: string
}) {
  const [src, setSrc] = useState('')
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl = ''

    async function load() {
      try {
        const response = await fetch(`/api/performer-photos/${encodeURIComponent(id)}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          signal: controller.signal,
        })

        if (!response.ok) throw new Error()

        const blob = await response.blob()
        if (controller.signal.aborted) return

        objectUrl = URL.createObjectURL(blob)
        setSrc(objectUrl)
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }

    void load()

    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id, token, attempt])

  if (failed) {
    return (
      <div className="space-y-2">
        <p role="alert" className="text-muted">Nuotraukos įkelti nepavyko.</p>
        <button
          type="button"
          className="cursor-pointer underline underline-offset-4"
          onClick={() => {
            setFailed(false)
            setAttempt((value) => value + 1)
          }}
        >
          Bandyti dar kartą
        </button>
      </div>
    )
  }

  return src
    ? <ArchiveMedia kind="photo" src={src} label={label} />
    : <p role="status" className="text-muted">Įkeliama nuotrauka…</p>
}