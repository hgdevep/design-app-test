import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import type { TemplateDocument, TemplateLayer } from '@/data/entities/DesignTemplate'
import { designPositionPatch, getDesignPositionLayers } from '@/helpers/designPosition'

type Props = {
  document: TemplateDocument
  artwork: { reference: string; mobile: string }
  active: boolean
  selectedId: string | null
  onSelect: (id: string | null) => void
  onPatch: (id: string, patch: Partial<TemplateLayer>) => void
}

type Drag = {
  pointerId: number
  node: SVGGElement
  source: TemplateLayer
  inverse: DOMMatrix
  transform: string
  clientX: number
  clientY: number
  dx: number
  dy: number
}

/** Position mode adds interaction, never a second renderer or a different canvas. */
export function PositionArtwork({ document, artwork, active, selectedId, onSelect, onPatch }: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const outlineRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const [selectedInstance, setSelectedInstance] = useState<string | null>(null)
  const sources = useMemo(() => new Map(getDesignPositionLayers(document).map(({ id, layer }) => [id, layer])), [document])
  const selectedNode = () => {
    const entries = Array.from(hostRef.current?.querySelectorAll<SVGGElement>('[data-layer-id]') ?? [])
      .filter((entry) => {
        if (entry.dataset.sourceId !== selectedId) return false
        const bounds = entry.getBoundingClientRect()
        return bounds.width > 0 || bounds.height > 0
      })
    return entries.find((entry) => entry.dataset.layerId === selectedInstance) ?? entries[0]
  }

  const drawOutline = (node?: SVGGElement | null) => {
    const host = hostRef.current, outline = outlineRef.current
    if (!host || !outline) return
    const target = node ?? selectedNode()
    outline.hidden = !active || !target
    if (!active || !target) return
    const bounds = target.getBoundingClientRect(), origin = host.getBoundingClientRect()
    Object.assign(outline.style, {
      left: `${bounds.left - origin.left - Math.max(0, 1 - bounds.width) / 2}px`,
      top: `${bounds.top - origin.top - Math.max(0, 1 - bounds.height) / 2}px`,
      width: `${Math.max(1, bounds.width)}px`, height: `${Math.max(1, bounds.height)}px`,
    })
  }
  useLayoutEffect(() => {
    drawOutline()
    const observer = new ResizeObserver(() => drawOutline())
    if (hostRef.current) observer.observe(hostRef.current)
    return () => observer.disconnect()
  })

  const start = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!active || dragRef.current || !event.isPrimary || event.button !== 0 || !(event.target instanceof Element)) return
    // The HTML outline sits outside the SVG, so its grab edges must resolve
    // directly to the selected source, including the touch area outside the line.
    let node = event.target.closest('[data-position-edge]') ? selectedNode() ?? null
      : event.target.closest<SVGGElement>('g[data-source-id]')
    // A deliberate hit on a thin separator must select the line itself, not
    // the previously selected inventory/container that happens to contain it.
    const directLine = node && sources.get(node.dataset.sourceId ?? '')?.type === 'line'
    // A selected container owns gestures on its descendants. Selecting the
    // inventory directly must not turn into dragging only its category title.
    for (let ancestor = directLine ? null : node; ancestor; ancestor = ancestor.parentElement?.closest<SVGGElement>('g[data-source-id]') ?? null) {
      if (ancestor.dataset.sourceId === selectedId && sources.has(selectedId)) { node = ancestor; break }
    }
    // Transparent hit areas/later layers may cover a moved logo or container.
    // Within its visible bounds, keep the explicitly selected layer draggable.
    const selected = selectedNode()
    if (!directLine && selected && !selected.contains(node)) {
      const rect = selected.getBoundingClientRect()
      if (event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom) node = selected
    }
    const source = node ? sources.get(node.dataset.sourceId ?? '') : undefined
    const parent = node?.parentElement
    if (!node || !source || !(parent instanceof SVGGraphicsElement)) { onSelect(null); return }
    const matrix = parent.getScreenCTM()
    if (!matrix || Math.abs(matrix.a * matrix.d - matrix.b * matrix.c) < 1e-10) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    onSelect(source.id)
    setSelectedInstance(node.dataset.layerId ?? null)
    dragRef.current = {
      pointerId: event.pointerId, node, source, inverse: matrix.inverse(),
      transform: node.getAttribute('transform') ?? '',
      clientX: event.clientX, clientY: event.clientY, dx: 0, dy: 0,
    }
    drawOutline(node)
  }
  const move = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const x = event.clientX - drag.clientX, y = event.clientY - drag.clientY
    drag.dx = drag.inverse.a * x + drag.inverse.c * y
    drag.dy = drag.inverse.b * x + drag.inverse.d * y
    drag.node.setAttribute('transform', `translate(${drag.dx} ${drag.dy}) ${drag.transform}`)
    drawOutline(drag.node)
  }
  const finish = (event: ReactPointerEvent<HTMLDivElement>, cancel = false) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (!cancel) move(event)
    dragRef.current = null
    drag.node.setAttribute('transform', drag.transform)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (!cancel && Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) >= 3) {
      onPatch(drag.source.id, designPositionPatch(drag.source, drag.dx, drag.dy, Number(drag.node.dataset.positionScaleX ?? 1)))
    }
    drawOutline()
  }
  const moveWithKeyboard = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    const directions: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
    }
    const direction = directions[event.key]
    if (!active || !direction || dragRef.current) return
    const node = selectedNode(), source = selectedId ? sources.get(selectedId) : undefined
    const parent = node?.parentElement
    const matrix = parent instanceof SVGGraphicsElement ? parent.getScreenCTM() : null
    if (!node || !source || !matrix || Math.abs(matrix.a * matrix.d - matrix.b * matrix.c) < 1e-10) return
    event.preventDefault()
    event.stopPropagation()
    const inverse = matrix.inverse(), step = event.shiftKey ? 10 : 1
    const [x, y] = direction.map((value) => value * step)
    onPatch(source.id, designPositionPatch(source, inverse.a * x + inverse.c * y, inverse.b * x + inverse.d * y, Number(node.dataset.positionScaleX ?? 1)))
  }
  return <div ref={hostRef} className={`be-position-artwork${active ? ' be-position-active' : ''}`}
    onPointerDown={start} onPointerMove={move} onPointerUp={(event) => finish(event)}
    onPointerCancel={(event) => finish(event, true)} onLostPointerCapture={(event) => finish(event, true)}>
    <div className="be-artwork-reference" dangerouslySetInnerHTML={{ __html: artwork.reference }} />
    <div className="be-artwork-mobile" dangerouslySetInnerHTML={{ __html: artwork.mobile }} />
    <div ref={outlineRef} className="be-position-outline" role="group" aria-label="Bordes del elemento seleccionado" hidden>
      {([['top', 'superior'], ['bottom', 'inferior'], ['left', 'izquierdo'], ['right', 'derecho']] as const).map(([edge, label]) =>
        <button key={edge} type="button" className="be-position-edge" data-position-edge={edge}
          aria-label={`Mover desde el borde ${label}`} title="Arrastra o usa las flechas para mover"
          onKeyDown={moveWithKeyboard} />)}
    </div>
  </div>
}
