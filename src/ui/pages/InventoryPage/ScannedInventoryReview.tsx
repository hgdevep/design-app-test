import { useRef, useState } from 'react'
import { ArrowLeft2, Box, ChevronDown, ChevronUp, Plus, Sparkles } from 'reicon-react'
import type { InventoryImportSummary, ScannedCatalog, ScannedCatalogItem } from '@/data/entities/ScannedCatalog'
import { isValidInventoryPrice, isValidInventoryPriceInput, parseInventoryPrice } from '@/helpers/inventoryPrice'
import { Button } from '@/ui/components/Button'
import { Input } from '@/ui/components/Input'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'

export function ScannedInventoryReview({ catalog, onBack, onExit, onImport, onDone }: {
  catalog: ScannedCatalog
  onBack: () => void
  onExit: () => void
  onImport: (items: ScannedCatalogItem[]) => Promise<void>
  onDone: (summary: InventoryImportSummary) => void
}) {
  const [items, setItems] = useState(catalog.items)
  const [selected, setSelected] = useState(() => new Set(catalog.items.map((item) => item.id)))
  const [prices, setPrices] = useState(() => Object.fromEntries(catalog.items.map((item) => [item.id, item.price === null ? '' : String(item.price)])))
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [saving, setSaving] = useState(false)
  const [locked, setLocked] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pendingRef = useRef(false)
  const submissionRef = useRef<ScannedCatalogItem[] | null>(null)
  const selectedItems = items.filter((item) => selected.has(item.id))
  const createCount = selectedItems.filter((item) => item.match.action === 'CREATE').length
  const updateCount = selectedItems.length - createCount
  const targetIds = selectedItems.map((item) => item.match.action === 'UPDATE' ? item.match.existingItemId : item.id)
  const hasRepeatedTarget = new Set(targetIds).size !== targetIds.length
  const invalidItems = selectedItems.filter((item) => !item.name.trim() || !item.categoria?.trim() || !isValidInventoryPriceInput(prices[item.id]))
  // Keep groups stable while editing a category so fields never lose focus.
  const categories = [...new Set(catalog.items.map((item) => item.categoria?.trim() || 'Sin categoría'))]

  const update = (id: string, patch: Partial<ScannedCatalogItem>) => {
    if (locked) return
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item))
  }
  const save = async () => {
    if (pendingRef.current || selectedItems.length === 0 || invalidItems.length > 0 || hasRepeatedTarget) return
    pendingRef.current = true
    submissionRef.current ??= selectedItems
    setLocked(true)
    setSaving(true)
    setError(null)
    try {
      await onImport(submissionRef.current)
      const create = submissionRef.current.filter((item) => item.match.action === 'CREATE').length
      onDone({ create, update: submissionRef.current.length - create })
    } catch {
      setError('No pudimos completar el guardado. Algunos elementos pueden haberse creado o actualizado. Reintenta para completar tu inventario sin duplicarlos.')
    } finally {
      pendingRef.current = false
      setSaving(false)
    }
  }

  return <main className="min-h-[100dvh] bg-paper px-4 pb-32 pt-5 text-ink sm:px-8 sm:pt-8">
    {saving && <LoadingBackdrop label="Agregando inventario" />}
    <div className="screen-transition-forward mx-auto max-w-3xl">
      <header className="flex items-center gap-4">
        <button type="button" onClick={locked ? onExit : onBack} disabled={saving} aria-label={locked ? 'Ir a productos y servicios' : 'Volver a la cámara'} className="rounded-xl border border-ink/30 bg-paper p-3 transition hover:bg-ink/5 disabled:opacity-50"><ArrowLeft2 size={18} weight="Outline" /></button>
        <h1 className="text-2xl font-bold tracking-[-0.04em] sm:text-3xl">Confirma tu inventario</h1>
      </header>
      <p className="mt-3 text-sm font-semibold" aria-live="polite">{selectedItems.length} de {items.length} seleccionados</p>
      <p className="mt-1 text-xs text-muted" aria-live="polite">{createCount} {createCount === 1 ? 'nuevo' : 'nuevos'} · {updateCount} para actualizar</p>
      <p role="status" className="mt-4 rounded-2xl border border-creative-purple bg-purple-soft p-4 text-sm">Completa o corrige la información de tu inventario. Aveces se pueden cometer errores en el escaneo.</p>
      {hasRepeatedTarget && <p role="alert" className="mt-4 rounded-xl border border-border bg-neutral p-3 text-sm">Varios elementos seleccionados actualizan el mismo registro. Desactiva los repetidos antes de guardar.</p>}

      <div className="mt-6 space-y-6">
        {categories.map((category) => {
          const groupIds = new Set(catalog.items.filter((item) => (item.categoria?.trim() || 'Sin categoría') === category).map((item) => item.id))
          const group = items.filter((item) => groupIds.has(item.id))
          const isCollapsed = collapsed.has(category)
          return <section key={category} aria-label={category}>
            <button type="button" onClick={() => setCollapsed((current) => {
              const next = new Set(current)
              if (next.has(category)) next.delete(category)
              else next.add(category)
              return next
            })} aria-expanded={!isCollapsed} className="flex w-full items-center justify-between rounded-2xl bg-neutral px-4 py-3 text-left">
              <span className="font-display font-bold">{category}<span className="ml-2 text-sm font-normal text-muted">{group.length}</span></span>
              {isCollapsed ? <ChevronDown size={18} weight="Outline" /> : <ChevronUp size={18} weight="Outline" />}
            </button>
            {!isCollapsed && <div className="divide-y divide-border">{group.map((item) => <ScannedItemRow key={item.id} item={item} price={prices[item.id]}
              selected={selected.has(item.id)} disabled={locked} invalid={invalidItems.some((entry) => entry.id === item.id)}
              onToggle={() => {
                if (locked) return
                setSelected((current) => {
                  const next = new Set(current)
                  if (next.has(item.id)) next.delete(item.id)
                  else next.add(item.id)
                  return next
                })
              }}
              onUpdate={(patch) => update(item.id, patch)}
              onPriceChange={(value) => { setPrices((current) => ({ ...current, [item.id]: value })); update(item.id, { price: parseInventoryPrice(value) }) }}
            />)}</div>}
          </section>
        })}
      </div>
      {error && <p role="alert" className="mt-5 rounded-xl border border-ink/30 bg-neutral p-4 text-sm">{error}</p>}
    </div>
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-paper pb-[env(safe-area-inset-bottom)]" style={{ bottom: 'var(--keyboard-offset, 0px)' }}>
      <div className="mx-auto max-w-3xl">
        <Button type="button" onClick={() => void save()} disabled={saving} className="flex h-14 w-full items-center justify-center gap-2 rounded-none" style={{ borderRadius: 0 }}>
          {!error && <span className="flex h-6 w-6 items-center justify-center rounded-full bg-acid-green text-ink"><Plus size={16} weight="Filled" /></span>}
          {error ? 'Reintentar agregar inventario' : 'Agregar inventario'}
        </Button>
      </div>
    </div>
  </main>
}

function ScannedItemRow({ item, price, selected, disabled, invalid, onToggle, onUpdate, onPriceChange }: {
  item: ScannedCatalogItem
  price: string
  selected: boolean
  disabled: boolean
  invalid: boolean
  onToggle: () => void
  onUpdate: (patch: Partial<ScannedCatalogItem>) => void
  onPriceChange: (value: string) => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  const needsReview = invalid || item.reviewNotes.length > 0
  const fieldClass = 'h-11 w-full rounded-xl border border-border bg-paper px-3 text-base text-ink'
  return <article className="py-4">
    <div className="flex items-start gap-3">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-neutral text-creative-purple" aria-hidden>
        {item.tipo === 'SERVICE' ? <Sparkles size={28} weight="Outline" /> : <Box size={28} weight="Outline" />}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="line-clamp-2 min-w-0 break-words text-sm font-bold sm:text-base">{item.name}</h2>
        <p className="mt-1 text-xs text-muted">{item.characteristics.length} {item.characteristics.length === 1 ? 'característica' : 'características'}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-purple-soft px-2 py-1 text-xs font-medium">{item.match.action === 'UPDATE' ? 'Se actualizará' : 'Se agregará'}</span>
          <span className="rounded-full bg-acid-green/20 px-2 py-1 text-xs font-medium text-ink">{item.match.action === 'UPDATE' ? 'Agregado' : 'Nuevo'}</span>
        </div>
        {needsReview && <span className="mt-2 inline-block rounded-full bg-purple-soft px-2 py-1 text-xs font-medium">Revisar información</span>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {item.price !== null && isValidInventoryPrice(item.price) && <strong className="text-sm">{item.currency
          ? new Intl.NumberFormat('en-US', { style: 'currency', currency: item.currency }).format(item.price)
          : item.price.toLocaleString('es-VE')}</strong>}
        <button type="button" role="switch" aria-checked={selected} aria-label={item.match.action === 'UPDATE' ? `Actualizar ${item.name} en el inventario` : `Agregar ${item.name} al inventario`} onClick={onToggle} disabled={disabled}
          className="relative flex h-11 w-12 shrink-0 items-center justify-center rounded-lg focus:outline-none focus:ring-2 focus:ring-creative-purple disabled:opacity-50">
          <span className={`relative block h-6 w-11 rounded-full p-0.5 transition ${selected ? 'bg-creative-purple' : 'bg-border'}`}>
            <span className={`block h-5 w-5 rounded-full bg-paper shadow-sm transition-transform ${selected ? 'translate-x-5' : ''}`} />
          </span>
        </button>
      </div>
    </div>
    <details open={isOpen} className="mt-3">
      <summary
        onClick={(event) => { event.preventDefault(); setIsOpen((current) => !current) }}
        className="flex cursor-pointer list-none items-center justify-between rounded-xl border border-border bg-paper p-3 text-xs font-semibold transition hover:border-ink/50 [&::-webkit-details-marker]:hidden"
      >
        <span className="break-words pr-3">Revisar información de {item.name}</span>
        <span className="shrink-0 text-xl font-normal leading-none" aria-hidden>{isOpen ? '−' : '+'}</span>
      </summary>
      <div className="mt-4 grid gap-4 rounded-2xl border border-border p-4">
        {item.match.action === 'UPDATE' && <div className="rounded-xl bg-neutral p-3 text-xs">
          <p className="font-semibold">Ya existe en tu inventario. Se actualizará sin crear otro registro.</p>
          <p className="mt-2 text-muted">Precio actual: {item.match.existingPrice === null ? 'Sin precio' : `${item.match.existingPrice.toLocaleString('es-VE')} ${item.match.existingCurrency ?? '(moneda sin confirmar)'}`}</p>
        </div>}
        {item.reviewNotes.length > 0 && <ul className="list-disc space-y-1 pl-4 text-xs text-muted">{item.reviewNotes.map((note) => <li key={note}>{note}</li>)}</ul>}
        <fieldset disabled={disabled} className="grid min-w-0 gap-4 disabled:opacity-60">
          <label className="grid gap-2 text-sm font-semibold">Tipo
            <select className={fieldClass} value={item.tipo} onChange={(event) => onUpdate({ tipo: event.target.value as ScannedCatalogItem['tipo'] })}><option value="PRODUCT">Producto</option><option value="SERVICE">Servicio</option></select>
          </label>
          <label className="grid gap-2 text-sm font-semibold">Nombre
            <Input value={item.name} maxLength={200} onChange={(event) => onUpdate({ name: event.target.value })} aria-invalid={selected && !item.name.trim()} className="text-base" />
          </label>
          <label className="grid gap-2 text-sm font-semibold">Categoría
            <Input value={item.categoria ?? ''} maxLength={100} onChange={(event) => onUpdate({ categoria: event.target.value })} placeholder="Completa la categoría" aria-invalid={selected && !item.categoria?.trim()} className="text-base" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-2 text-sm font-semibold">Precio · opcional
              <Input type="number" min="0.01" step="0.01" inputMode="decimal" value={price} onChange={(event) => onPriceChange(event.target.value)} placeholder="Sin precio" aria-invalid={selected && !isValidInventoryPriceInput(price)} className="min-w-0 text-base" />
            </label>
            <label className="grid gap-2 text-sm font-semibold">Moneda
              <select className={fieldClass} value={item.currency ?? ''} onChange={(event) => onUpdate({ currency: (event.target.value || null) as ScannedCatalogItem['currency'] })} aria-invalid={selected && !item.currency}>
                <option value="">Confirmar moneda</option><option value="USD">USD</option><option value="VES">VES</option>
              </select>
            </label>
          </div>
        </fieldset>
        {item.characteristics.length > 0 && <div><h3 className="text-sm font-semibold">Características</h3><ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-muted">{item.characteristics.map((feature) => <li key={feature.id}>{feature.text}</li>)}</ul></div>}
        <div className="min-w-0 space-y-2 break-words text-xs text-muted"><p>Texto detectado: {item.evidence}</p>{item.priceEvidence && <p>Precio detectado: {item.priceEvidence}</p>}</div>
      </div>
    </details>
  </article>
}
