import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { useToast } from './Toast.tsx'

export function Modal({ title, cancel, children }: { title: string, cancel: () => void, children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const toast = useToast()
  useLayoutEffect(() => {
    const node = ref.current!
    node.showModal()
    toast.setModalOpen(true)
    return () => { node.close(); toast.setModalOpen(false) }
  }, [toast])
  return <dialog ref={ref} className="account-panel confirm" aria-labelledby={heading}
    onCancel={event => { event.preventDefault(); cancel() }}>
    <h2 id={heading}>{title}</h2>
    {children}
  </dialog>
}
