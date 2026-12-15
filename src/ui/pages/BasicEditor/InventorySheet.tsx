import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { ArrowLeft2, Box, ChevronDown, ChevronUp, Sparkles, X } from 'reicon-react'
import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import { getInventoryListLayout, moveInventoryEntry, orderInventoryItems, replaceInventorySubset } from '@/helpers/designInventoryOrder'
import { Input } from '@/ui/components/Input'
import { useInventorySort } from './useInventorySort'

type Props = {
  design: Design
  items: Item[]
  selectedItemIds: string[]
  onSave: (items: Item[]) => Promise<void>
  onPreview?: (items: Item[]) => void
  onBusyChange?: (busy: boolean) => void
  onBack: () => void
  onClose: () => void
}
type Selection = { order: string[]; selected: Set<string> }

export function InventorySheet({ design, items, selectedItemIds, onSave, onPreview, onBusyChange, onBack, onClose }: Props) {
  const layout = getInventoryListLayout(design)
  const inventoryType = design.inventoryType ?? design.previewDocument?.configuration.inventoryType
  const mixed = inventoryType === 'BOTH' && layout.products && layout.services && !layout.combined
  const [filter, setFilter] = useState<'PRODUCT' | 'SERVICE'>(inventoryType === 'SERVICES' || (!layout.products && layout.services) ? 'SERVICE' : 'PRODUCT')
  const [selection, setSelection] = useState<Selection>(() => ({
    order: orderInventoryItems(items, selectedItemIds).map((item) => item.id), selected: new Set(selectedItemIds),
  }))
  const current = useRef(selection)
  const saved = useRef(selection)
  const startSelection = useRef(selection)
  const retry = useRef<Selection | null>(null)
  const inFlight = useRef(false)
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [error, setError] = useState('')
  const container = useRef<HTMLDivElement>(null)
  const ordered = orderInventoryItems(items, selection.order)
  const allowed = (item: Item) => (inventoryType !== 'PRODUCTS' || item.tipo === 'PRODUCT')
    && (inventoryType !== 'SERVICES' || item.tipo === 'SERVICE')
    && (layout.combined || (mixed ? item.tipo === filter : layout.services && !layout.products ? item.tipo === 'SERVICE' : item.tipo === 'PRODUCT'))
  const term = query.trim().toLocaleLowerCase()
  const visible = ordered.filter((item) => allowed(item) && `${item.name} ${item.categoria}`.toLocaleLowerCase().includes(term))
  const categorized = layout.combined ? layout.categorizedInventory
    : filter === 'SERVICE' ? layout.categorizedServices : layout.categorizedProducts
  const groups = categorized ? [...new Set(visible.map((item) => item.categoria))] : ['']
  const selectedItems = (value: Selection) => orderInventoryItems(items, value.order).filter((item) => value.selected.has(item.id))
  const show = (value: Selection) => {
    current.current = value
    setSelection(value)
    onPreview?.(selectedItems(value))
  }
  const commit = async (value: Selection) => {
    if (inFlight.current) return
    show(value)
    const nextItems = selectedItems(value)
    if (nextItems.map((item) => item.id).join(',') === selectedItems(saved.current).map((item) => item.id).join(',')) return
    inFlight.current = true
    setSaving(true)
    setError('')
    try {
      await onSave(nextItems)
      saved.current = value
      retry.current = null
    } catch (cause) {
      retry.current = value
      show(saved.current)
      setError(cause instanceof Error ? cause.message : 'No se pudo guardar el inventario.')
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }
  const move = (scope: string, id: string, targetId: string) => {
    const full = orderInventoryItems(items, current.current.order)
    const scopeItems = full.filter(allowed)
    let reordered: Item[]
    if (scope === 'categories') {
      const categories = [...new Set(scopeItems.map((item) => item.categoria))]
      const next = moveInventoryEntry(categories, categories.indexOf(id.slice(9)), categories.indexOf(targetId.slice(9)))
      reordered = next.flatMap((category) => scopeItems.filter((item) => item.categoria === category))
    } else {
      const subset = categorized ? scopeItems.filter((item) => item.categoria === scope.slice(6)) : scopeItems
      reordered = moveInventoryEntry(subset, subset.findIndex((item) => item.id === id), subset.findIndex((item) => item.id === targetId))
    }
    show({ ...current.current, order: replaceInventorySubset(full, reordered).map((item) => item.id) })
  }
  const sort = useInventorySort({
    container, disabled: saving || Boolean(term) || !layout.hasList,
    onStart: () => { startSelection.current = current.current },
    onMove: move,
    onFinish: (cancelled) => {
      if (cancelled) show(startSelection.current)
      else void commit(current.current)
    },
  })
  const busy = saving || sort.draggingId !== null
  useEffect(() => { onBusyChange?.(busy) }, [busy, onBusyChange])
  useEffect(() => {
    if (!saving) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saving])
  const keyboardMove = (scope: string, id: string, ids: string[], event: KeyboardEvent<HTMLButtonElement>) => {
    if (saving || term || sort.draggingId || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
    event.preventDefault()
    const index = ids.indexOf(id)
    const target = ids[index + (event.key === 'ArrowUp' ? -1 : 1)]
    if (!target) return
    const handle = event.currentTarget
    move(scope, id, target)
    void commit(current.current).then(() => requestAnimationFrame(() => handle.focus()))
  }
  const handle = (id: string, scope: string, ids: string[], label: string) => layout.hasList && <SortHandle
    label={label} disabled={saving || Boolean(term) || ids.length < 2} active={sort.draggingId === id}
    onPointerDown={(event) => sort.start(id, scope, event)} onKeyDown={(event) => keyboardMove(scope, id, ids, event)} />
  const row = (item: Item, categoryItems: Item[], scope: string) => <div key={item.id} data-sort-id={item.id} data-sort-scope={scope}
    className={sort.draggingId === item.id ? 'rounded-xl bg-purple-soft ring-1 ring-creative-purple' : ''}>
    <InventoryItem item={item} selected={selection.selected.has(item.id)} disabled={busy}
      handle={handle(item.id, scope, categoryItems.map((entry) => entry.id), `Mover ${item.name}`)}
      onToggle={() => {
        if (busy) return
        const selected = new Set(current.current.selected)
        if (selected.has(item.id)) selected.delete(item.id); else selected.add(item.id)
        void commit({ order: ordered.map((entry) => entry.id), selected })
      }} />
  </div>

  if (!layout.hasList) return null
  return <section id="basic-inventory-sheet" role="dialog" aria-modal="false" aria-labelledby="basic-inventory-title" aria-busy={saving} className="be-sheet be-inventory-sheet">
    <header className="flex shrink-0 items-center justify-between px-5 py-3"><div className="flex items-center gap-3"><button type="button" disabled={busy} onClick={onBack} aria-label="Volver a Más opciones" className="rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5 disabled:opacity-50"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button><h2 id="basic-inventory-title" className="font-display text-lg font-semibold">Inventario</h2></div><button type="button" disabled={busy} onClick={onClose} aria-label="Cerrar Inventario" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral disabled:opacity-50"><X size={21} weight="Outline" aria-hidden /></button></header>
    <div className="shrink-0 px-5 pb-3">
      <Input disabled={busy} value={query} onChange={(event) => setQuery(event.target.value)} className="h-11 rounded-2xl text-sm" placeholder="Buscar productos y servicios" aria-label="Buscar productos y servicios" />
      <p id="inventory-sort-hint" className="mt-2 text-xs text-muted">{term ? 'Borra la búsqueda para ordenar.' : 'Arrastra el agarrador para ordenar.'}</p>
      {mixed && <div className="mt-3 flex gap-1.5" role="tablist" aria-label="Filtrar inventario">{(['PRODUCT', 'SERVICE'] as const).map((type) => <button key={type} type="button" disabled={busy} role="tab" aria-selected={filter === type} onClick={() => setFilter(type)} className={`rounded-full px-3 py-1.5 text-xs ${filter === type ? 'bg-ink text-paper' : 'bg-neutral'}`}>{type === 'PRODUCT' ? 'Productos' : 'Servicios'}</button>)}</div>}
    </div>
    <div ref={container} className="be-inventory-content min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
      {categorized ? <div className="space-y-4">{groups.map((group) => {
        const categoryItems = visible.filter((item) => item.categoria === group)
        const isCollapsed = collapsed[group] ?? false
        const id = `category:${group}`
        return <section key={group} data-sort-id={id} data-sort-scope="categories" className={sort.draggingId === id ? 'rounded-2xl ring-2 ring-creative-purple' : ''}>
          <div className="flex items-center rounded-2xl bg-neutral pl-1">
            {handle(id, 'categories', groups.map((category) => `category:${category}`), `Mover categoría ${group || 'Sin categoría'}`)}
            <button type="button" disabled={busy} onClick={() => setCollapsed((value) => ({ ...value, [group]: !value[group] }))} aria-expanded={!isCollapsed} className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-2 py-3 pr-4 text-left">
              <span className="break-words font-display font-bold">{group || 'Sin categoría'}<span className="ml-2 text-sm font-normal text-muted">{categoryItems.length}</span></span>{isCollapsed ? <ChevronDown size={18} weight="Outline" /> : <ChevronUp size={18} weight="Outline" />}
            </button>
          </div>
          {!isCollapsed && <div className="divide-y divide-border">{categoryItems.map((item) => row(item, categoryItems, `items:${group}`))}</div>}
        </section>
      })}</div> : <div className="divide-y divide-border">{visible.map((item) => row(item, visible, 'items'))}</div>}
      {!visible.length && <p className="py-5 text-sm text-muted">No hay productos o servicios disponibles.</p>}
    </div>
    <div className="shrink-0 px-5" aria-live="polite">
      {saving && <p className="py-2 text-xs text-muted" role="status">Guardando inventario…</p>}
      {sort.draggingId && <p className="py-2 text-xs text-muted" role="status">Suelta para guardar el orden.</p>}
      {error && <div className="py-2"><p className="text-sm text-ink" role="alert">{error} Se restauró el último orden guardado.</p><button type="button" disabled={busy} onClick={() => { if (retry.current) void commit(retry.current) }} className="mt-2 rounded-xl border border-border px-3 py-2 text-sm font-semibold">Reintentar</button></div>}
    </div>
  </section>
}

function SortHandle({ label, disabled, active, onPointerDown, onKeyDown }: {
  label: string; disabled: boolean; active: boolean
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void
}) {
  return <button type="button" disabled={disabled} aria-label={label} aria-describedby="inventory-sort-hint" aria-pressed={active}
    onPointerDown={onPointerDown} onKeyDown={onKeyDown}
    className="flex h-11 w-11 shrink-0 touch-none select-none items-center justify-center rounded-xl text-muted hover:bg-neutral focus-visible:outline-creative-purple disabled:opacity-30"
    style={{ cursor: active ? 'grabbing' : 'grab' }}>
    <svg width="16" height="20" viewBox="0 0 16 20" fill="currentColor" aria-hidden>{[5, 10, 15].flatMap((y) => [5, 11].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" />))}</svg>
  </button>
}

function InventoryItem({ item, selected, disabled, handle, onToggle }: { item: Item; selected: boolean; disabled: boolean; handle: React.ReactNode; onToggle: () => void }) {
  return <article className="flex items-center gap-2 py-3">{handle}<div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-neutral">{item.images[0]?.url ? <img src={item.images[0].url} alt="" draggable={false} className="h-full w-full object-cover" /> : item.tipo === 'SERVICE' ? <Sparkles size={24} weight="Outline" className="text-creative-purple" /> : <Box size={24} weight="Outline" className="text-creative-purple" />}</div><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{item.name}</p>{item.price !== null && <p className="text-xs text-muted">{new Intl.NumberFormat('en-US', { style: 'currency', currency: item.currency }).format(item.price)}</p>}</div><button type="button" disabled={disabled} role="switch" aria-checked={selected} aria-label={`${selected ? 'Quitar' : 'Agregar'} ${item.name} al diseño`} onClick={onToggle} className={`relative ml-1 h-6 w-11 shrink-0 rounded-full p-0.5 transition ${selected ? 'bg-creative-purple' : 'bg-border'}`}><span className={`block h-5 w-5 rounded-full bg-paper shadow-sm transition-transform ${selected ? 'translate-x-5' : ''}`} /></button></article>
}
