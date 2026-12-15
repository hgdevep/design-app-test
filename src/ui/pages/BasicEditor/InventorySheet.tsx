import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft2, Box, ChevronDown, ChevronUp, Sparkles, X } from 'reicon-react'
import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import { Input } from '@/ui/components/Input'

type Props = { design: Design; items: Item[]; selectedItemIds: string[]; onSave: (items: Item[]) => Promise<void>; onBack: () => void; onClose: () => void }

export function InventorySheet({ design, items, selectedItemIds, onSave, onBack, onClose }: Props) {
  const inventoryType = design.previewDocument?.configuration.inventoryType ?? design.inventoryType
  const uniqueItemType = design.uniqueItemType ?? design.previewDocument?.configuration.uniqueItemType
  const mixed = inventoryType === 'BOTH'
  const allowedType = design.uniqueProductService
    ? uniqueItemType ?? (inventoryType === 'SERVICES' ? 'SERVICE' : 'PRODUCT')
    : inventoryType === 'SERVICES' ? 'SERVICE' : 'PRODUCT'
  const initialSelectedIds = selectedItemIds.length > 0 ? selectedItemIds : design.inventoryProductIds
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(initialSelectedIds))
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'PRODUCT' | 'SERVICE'>(inventoryType === 'SERVICES' ? 'SERVICE' : 'PRODUCT')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [error, setError] = useState('')
  const saveRef = useRef(onSave)
  const saveQueue = useRef(Promise.resolve())
  const initialized = useRef(initialSelectedIds.length > 0)

  useEffect(() => { saveRef.current = onSave }, [onSave])
  useEffect(() => {
    if (initialized.current || items.length === 0) return
    setSelectedIds(new Set(items.filter((item) => item.tipo === (mixed ? filter : allowedType)).map((item) => item.id)))
    initialized.current = true
  }, [allowedType, filter, items, mixed])
  const visibleItems = useMemo(() => {
    const term = query.toLocaleLowerCase()
    return items.filter((item) => (mixed ? item.tipo === filter : item.tipo === allowedType) && `${item.name} ${item.categoria}`.toLocaleLowerCase().includes(term))
  }, [allowedType, filter, items, mixed, query])
  const groups = [...new Set(visibleItems.map((item) => item.categoria))]
  const toggle = (id: string) => setSelectedIds((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id); else next.add(id)
    if (items.length > 0) {
      const selection = items.filter((item) => next.has(item.id))
      saveQueue.current = saveQueue.current
        .catch(() => undefined)
        .then(() => saveRef.current(selection))
        .catch((cause) => setError(cause instanceof Error ? cause.message : 'No se pudo actualizar el inventario.'))
    }
    return next
  })

  return <section id="basic-inventory-sheet" role="dialog" aria-modal="false" aria-labelledby="basic-inventory-title" className="be-sheet be-inventory-sheet">
    <header className="flex shrink-0 items-center justify-between px-5 py-3"><div className="flex items-center gap-3"><button type="button" onClick={onBack} aria-label="Volver a Más opciones" className="rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button><h2 id="basic-inventory-title" className="font-display text-lg font-semibold">Inventario</h2></div><button type="button" onClick={onClose} aria-label="Cerrar Inventario" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button></header>
    <div className="be-inventory-content min-h-0 flex-1 overflow-y-auto px-5 pb-4">
      <Input value={query} onChange={(event) => setQuery(event.target.value)} className="h-11 rounded-2xl text-sm" placeholder="Buscar productos y servicios" aria-label="Buscar productos y servicios" />
      {mixed && <div className="mt-3 flex gap-1.5" role="tablist" aria-label="Filtrar inventario"><button type="button" role="tab" aria-selected={filter === 'PRODUCT'} onClick={() => setFilter('PRODUCT')} className={`rounded-full px-3 py-1.5 text-xs ${filter === 'PRODUCT' ? 'bg-ink text-paper' : 'bg-neutral'}`}>Productos</button><button type="button" role="tab" aria-selected={filter === 'SERVICE'} onClick={() => setFilter('SERVICE')} className={`rounded-full px-3 py-1.5 text-xs ${filter === 'SERVICE' ? 'bg-ink text-paper' : 'bg-neutral'}`}>Servicios</button></div>}
      <div className="mt-4 space-y-4">{groups.map((group) => {
        const categoryItems = visibleItems.filter((item) => item.categoria === group)
        const isCollapsed = collapsed[group] ?? false
        return <section key={group}><button type="button" onClick={() => setCollapsed((current) => ({ ...current, [group]: !current[group] }))} className="flex w-full items-center justify-between rounded-2xl bg-neutral px-4 py-3 text-left"><span className="font-display font-bold">{group}<span className="ml-2 text-sm font-normal text-muted">{categoryItems.length}</span></span>{isCollapsed ? <ChevronDown size={18} weight="Outline" /> : <ChevronUp size={18} weight="Outline" />}</button>{!isCollapsed && <div className="divide-y divide-border">{categoryItems.map((item) => <InventoryItem key={item.id} item={item} selected={selectedIds.has(item.id)} onToggle={() => toggle(item.id)} />)}</div>}</section>
      })}</div>
      {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
    </div>
  </section>
}

function InventoryItem({ item, selected, onToggle }: { item: Item; selected: boolean; onToggle: () => void }) {
  return <article className="flex items-center gap-3 py-3"><div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-neutral">{item.images[0]?.url ? <img src={item.images[0].url} alt="" className="h-full w-full object-cover" /> : item.tipo === 'SERVICE' ? <Sparkles size={24} weight="Outline" className="text-creative-purple" /> : <Box size={24} weight="Outline" className="text-creative-purple" />}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{item.name}</p><p className="text-xs text-muted">{formatPrice(item.price, item.currency)}</p></div><button type="button" role="switch" aria-checked={selected} aria-label={`${selected ? 'Quitar' : 'Agregar'} ${item.name} al diseño`} onClick={onToggle} className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition ${selected ? 'bg-creative-purple' : 'bg-border'}`}><span className={`block h-5 w-5 rounded-full bg-paper shadow-sm transition-transform ${selected ? 'translate-x-5' : ''}`} /></button></article>
}

function formatPrice(price: number | null, currency: string): string {
  if (price === null) return ''
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(price)
}
