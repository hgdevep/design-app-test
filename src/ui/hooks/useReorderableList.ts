import { useEffect, useRef, useState } from 'react'

type RowElement = HTMLDivElement | null

export function useReorderableList<T>(items: T[], onChange: (items: T[]) => void) {
  const rows = useRef<RowElement[]>([])
  const itemsRef = useRef(items)
  const onChangeRef = useRef(onChange)
  const dragIndex = useRef<number | null>(null)
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null)

  useEffect(() => {
    itemsRef.current = items
    onChangeRef.current = onChange
  }, [items, onChange])

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const fromIndex = dragIndex.current
      if (fromIndex === null || itemsRef.current.length < 2) return

      event.preventDefault()
      const pointerY = event.clientY
      let targetIndex = itemsRef.current.length - 1

      for (let index = 0; index < rows.current.length; index += 1) {
        const row = rows.current[index]
        if (!row) continue
        const bounds = row.getBoundingClientRect()
        if (pointerY < bounds.top + bounds.height / 2) {
          targetIndex = index
          break
        }
      }

      if (targetIndex === fromIndex) return
      const nextItems = [...itemsRef.current]
      const [movedItem] = nextItems.splice(fromIndex, 1)
      nextItems.splice(targetIndex, 0, movedItem)
      dragIndex.current = targetIndex
      onChangeRef.current(nextItems)
      setDraggingIndex(targetIndex)
    }

    const handlePointerUp = () => {
      dragIndex.current = null
      setDraggingIndex(null)
    }

    document.addEventListener('pointermove', handlePointerMove, { passive: false })
    document.addEventListener('pointerup', handlePointerUp)
    document.addEventListener('pointercancel', handlePointerUp)
    return () => {
      document.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('pointerup', handlePointerUp)
      document.removeEventListener('pointercancel', handlePointerUp)
    }
  }, [])

  const setRowRef = (index: number) => (element: RowElement) => {
    rows.current[index] = element
  }

  const startDrag = (index: number, event: React.PointerEvent<HTMLSpanElement>) => {
    event.preventDefault()
    dragIndex.current = index
    setDraggingIndex(index)
  }

  return { draggingIndex, setRowRef, startDrag }
}
