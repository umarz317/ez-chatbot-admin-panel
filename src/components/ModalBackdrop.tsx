import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function ModalBackdrop({ children }: { children: ReactNode }) {
  return createPortal(
    <div className="fixed inset-0 z-50 m-0 flex items-center justify-center bg-black/40 p-4">
      {children}
    </div>,
    document.body,
  )
}
