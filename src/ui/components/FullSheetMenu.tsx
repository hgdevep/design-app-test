import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'reicon-react'

type FullSheetMenuProps = {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
}

export function FullSheetMenu({ title, description, onClose, children }: FullSheetMenuProps) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-30 bg-ink/40" role="presentation" onClick={onClose}>
      <section className="sheet-enter flex h-dvh min-h-0 w-full flex-col overflow-hidden bg-paper px-5 pb-6 pt-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="full-sheet-menu-title" onClick={(event) => event.stopPropagation()}>
        <header className="flex items-start justify-between">
          <div>
            <h2 id="full-sheet-menu-title" className="text-xl font-bold tracking-[-0.03em]">{title}</h2>
            {description && <p className="mt-2 text-sm text-muted">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral" aria-label="Cerrar">
            <X size={21} weight="Outline" aria-hidden />
          </button>
        </header>
        {children}
      </section>
    </div>,
    document.body,
  )
}
