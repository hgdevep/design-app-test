import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'reicon-react'

type FullSheetMenuProps = {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
}

export function FullSheetMenu({ title, description, onClose, children }: FullSheetMenuProps) {
  const sheetRef = useRef<HTMLElement>(null)
  const closeRef = useRef(onClose)
  useLayoutEffect(() => { closeRef.current = onClose }, [onClose])
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    document.body.style.overflow = 'hidden'
    const sheet = sheetRef.current
    const controls = () => [...(sheet?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]') ?? [])].filter((node) => node.getClientRects().length > 0)
    const first = controls()[0]
    if (!sheet?.contains(document.activeElement)) first?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeRef.current(); return }
      if (event.key !== 'Tab') return
      const list = controls(), first = list[0], last = list.at(-1)
      if (!first) { event.preventDefault(); sheet?.focus(); return }
      if (event.shiftKey && (document.activeElement === first || !sheet?.contains(document.activeElement))) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && (document.activeElement === last || !sheet?.contains(document.activeElement))) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      // A full sheet can be opened above another sheet. If the parent has
      // already unmounted, do not restore its hidden overflow state forever.
      document.body.style.overflow = document.querySelector('[role="dialog"]')
        ? previousOverflow
        : previousOverflow === 'hidden' ? '' : previousOverflow
      document.removeEventListener('keydown', onKey)
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-30 bg-ink/40" role="presentation" onClick={onClose}>
      <section ref={sheetRef} tabIndex={-1} className="sheet-enter flex h-dvh min-h-0 w-full flex-col overflow-hidden bg-paper px-5 pb-6 pt-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="full-sheet-menu-title" onClick={(event) => event.stopPropagation()}>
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
