import { useEffect } from 'react'
import { refresh, type useCatalog } from './client.ts'
import { useToast } from './Toast.tsx'

const retry = { label: 'Bandyti dar kartą', onClick: refresh }

const messages = {
  worker: {
    title: 'Katalogas neveikia',
    message: 'Įkelkite dainyną iš naujo.',
    action: { label: 'Įkelti iš naujo', onClick: () => location.reload() },
  },
  download: {
    title: 'Nepavyko atsisiųsti katalogo',
    message: 'Pirmą kartą reikalingas interneto ryšys. Patikrinkite ryšį ir bandykite dar kartą.',
  },
  update: {
    title: 'Nepavyko atnaujinti katalogo',
    message: 'Rodoma ankstesnė katalogo versija.',
  },
  storage: {
    title: 'Nepavyko išsaugoti katalogo',
    message: 'Katalogas pasiekiamas tik šiame skirtuke. Patikrinkite, ar įrenginyje pakanka vietos.',
  },
  storageUpdate: {
    title: 'Nepavyko išsaugoti atnaujinimo',
    message: 'Rodoma anksčiau išsaugota versija. Patikrinkite, ar įrenginyje pakanka vietos.',
  },
}

export const mediaErrors = {
  audio: { title: 'Nepavyko įkelti garso įrašo', duration: 6000 },
  photo: { title: 'Nepavyko įkelti nuotraukos', duration: 6000 },
}

export function useCatalogFeedback({ sync, crashed }: ReturnType<typeof useCatalog>) {
  const toast = useToast()
  const busy = sync.phase === 'checking' || sync.phase === 'downloading'

  useEffect(() => {
    const id = 'catalog'
    if (crashed || !sync.revision || !sync.failure) {
      toast.dismiss(id)
    } else if (!busy) {
      const notify = sync.failure === 'storage' ? toast.warning : toast.error
      const content = sync.failure === 'download' ? messages.update
        : sync.saved ? messages.storageUpdate : messages.storage
      const retryUpdate = () => {
        notify({ id, ...content, action: { ...retry, busy: true } })
        refresh()
      }
      notify({ id, ...content, action: { ...retry, onClick: retryUpdate } })
    }
  }, [toast, sync, crashed, busy])

  if (crashed) return messages.worker
  if (!sync.revision && sync.failure) return { ...messages.download, action: { ...retry, busy } }
}
