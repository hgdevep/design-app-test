import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'

type Drag = { id: string; scope: string; pointerId: number; startY: number; y: number; moved: boolean; handle: HTMLButtonElement }
type Options = {
  container: RefObject<HTMLDivElement | null>
  disabled: boolean
  onStart: () => void
  onMove: (scope: string, id: string, targetId: string) => void
  onFinish: (cancelled: boolean) => void
}

/** One pointer session for nested categories/items. Native scrolling is disabled only on handles. */
export function useInventorySort(options: Options) {
  const callbacks = useRef(options)
  useLayoutEffect(() => { callbacks.current = options })
  const active = useRef<Drag | null>(null)
  const frame = useRef(0)
  const [draggingId, setDraggingId] = useState<string | null>(null)

  useEffect(() => {
    const tick = () => {
      const drag = active.current
      const container = callbacks.current.container.current
      if (!drag || !container) return
      if (drag.moved) {
        const bounds = container.getBoundingClientRect()
        const edge = Math.min(56, bounds.height / 4)
        const velocity = drag.y < bounds.top + edge ? -Math.min(12, (bounds.top + edge - drag.y) / 4)
          : drag.y > bounds.bottom - edge ? Math.min(12, (drag.y - bounds.bottom + edge) / 4) : 0
        container.scrollTop += velocity
        const rows = [...container.querySelectorAll<HTMLElement>('[data-sort-id]')]
          .filter((row) => row.dataset.sortScope === drag.scope)
        const from = rows.findIndex((row) => row.dataset.sortId === drag.id)
        let to = from
        for (const [index, row] of rows.entries()) {
          const rect = row.getBoundingClientRect()
          const midpoint = rect.top + rect.height / 2
          if (index < from && drag.y < midpoint) { to = index; break }
          if (index > from && drag.y > midpoint) to = index
        }
        if (from >= 0 && to !== from) callbacks.current.onMove(drag.scope, drag.id, rows[to]!.dataset.sortId!)
      }
      frame.current = requestAnimationFrame(tick)
    }
    const finish = (cancelled: boolean) => {
      const drag = active.current
      if (!drag) return
      active.current = null
      cancelAnimationFrame(frame.current)
      if (drag.handle.hasPointerCapture(drag.pointerId)) drag.handle.releasePointerCapture(drag.pointerId)
      setDraggingId(null)
      callbacks.current.onFinish(cancelled)
    }
    const move = (event: PointerEvent) => {
      const drag = active.current
      if (!drag || event.pointerId !== drag.pointerId) return
      event.preventDefault()
      drag.y = event.clientY
      drag.moved ||= Math.abs(drag.y - drag.startY) >= 5
    }
    const up = (event: PointerEvent) => { if (event.pointerId === active.current?.pointerId) finish(false) }
    const cancel = (event: PointerEvent) => { if (event.pointerId === active.current?.pointerId) finish(true) }
    const blur = () => finish(true)
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && active.current) { event.preventDefault(); finish(true) } }
    const startFrame = () => {
      if (active.current && !frame.current) frame.current = requestAnimationFrame(tick)
    }
    // Start RAF from pointerdown; later frames keep auto-scrolling even while the finger is still.
    document.addEventListener('pointerdown', startFrame)
    document.addEventListener('pointermove', move, { passive: false })
    document.addEventListener('pointerup', up)
    document.addEventListener('pointercancel', cancel)
    document.addEventListener('keydown', key)
    window.addEventListener('blur', blur)
    return () => {
      cancelAnimationFrame(frame.current)
      active.current = null
      document.removeEventListener('pointerdown', startFrame)
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('pointercancel', cancel)
      document.removeEventListener('keydown', key)
      window.removeEventListener('blur', blur)
    }
  }, [])

  return {
    draggingId,
    start: (id: string, scope: string, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (callbacks.current.disabled || active.current || !event.isPrimary || event.button !== 0) return
      event.preventDefault()
      // Do not stop propagation: the document listener starts the animation loop.
      callbacks.current.onStart()
      active.current = { id, scope, pointerId: event.pointerId, startY: event.clientY, y: event.clientY,
        moved: false, handle: event.currentTarget }
      frame.current = 0
      event.currentTarget.setPointerCapture(event.pointerId)
      setDraggingId(id)
    },
  }
}
