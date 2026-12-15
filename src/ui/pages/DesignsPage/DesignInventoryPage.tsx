import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft2, Box, ChevronDown, ChevronUp, Search, Sparkles } from 'reicon-react'
import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import { Input } from '@/ui/components/Input'
import { useDebounce } from '@/ui/hooks/useDebounce'
import { orderInventoryItems } from '@/helpers/designInventoryOrder'

type DesignInventoryPageProps = {
  design: Design
  items: Item[]
  onBack: () => void
  onSave: (items: Item[]) => Promise<void>
}

export function DesignInventoryPage({ design, items, onBack, onSave }: DesignInventoryPageProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set(design.inventoryProductIds))
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'Todos' | 'PRODUCT' | 'SERVICE'>('Todos')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [isExiting, setIsExiting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const debouncedSelectedIds = useDebounce(selectedIds, 650)
  const isFirstSelection = useRef(true)
  const onSaveRef = useRef(onSave)
  const inventoryOrderRef = useRef(design.inventoryProductIds)

  useEffect(() => {
    onSaveRef.current = onSave
    inventoryOrderRef.current = design.inventoryProductIds
  }, [onSave, design.inventoryProductIds])

  useEffect(() => {
    if (isFirstSelection.current) {
      isFirstSelection.current = false
      return
    }

    setError(null)
    void onSaveRef.current(orderInventoryItems(items, inventoryOrderRef.current).filter((item) => debouncedSelectedIds.has(item.id)))
      .catch((saveError: unknown) => {
        setError(saveError instanceof Error ? saveError.message : 'No se pudo actualizar el inventario')
      })
  }, [debouncedSelectedIds, items])

  const handleBack = () => {
    if (isExiting) return
    setIsExiting(true)
    window.setTimeout(onBack, 280)
  }

  const toggleItem = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const visibleItems = useMemo(() => {
    const normalizedQuery = query.toLocaleLowerCase()
    return items.filter((item) => {
      const matchesFilter = filter === 'Todos' || item.tipo === filter
      return matchesFilter && `${item.name} ${item.categoria}`.toLocaleLowerCase().includes(normalizedQuery)
    })
  }, [filter, items, query])

  const groups = [...new Set(visibleItems.map((item) => item.categoria))]

  return (
    <>
    <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} relative h-[100dvh] overflow-hidden bg-paper px-4 pb-0 pt-5 text-ink sm:px-8 sm:pt-8`}>
      <div className="mx-auto flex h-full max-w-5xl flex-col">
        <header className="mb-2 flex items-center gap-4">
          <button type="button" onClick={handleBack} disabled={isExiting} aria-label="Volver al diseño" title="Volver al diseño" className="rounded-xl border border-ink/30 bg-paper p-3 transition hover:bg-ink/5 disabled:opacity-60">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm text-muted">{design.name}</p>
            <h1 className="text-2xl font-bold tracking-[-0.04em] sm:text-3xl">Modificar inventario</h1>
          </div>
        </header>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} weight="Outline" aria-hidden />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} className="h-11 rounded-2xl pl-11 pr-4 text-sm" placeholder="Buscar" aria-label="Buscar productos y servicios" />
        </div>

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filtrar inventario">
          {([
            { label: 'Todos', value: 'Todos' as const },
            { label: 'Productos', value: 'PRODUCT' as const },
            { label: 'Servicios', value: 'SERVICE' as const },
          ]).map((option) => (
            <button key={option.value} type="button" onClick={() => setFilter(option.value)} role="tab" aria-selected={filter === option.value} className={`shrink-0 rounded-full px-3 py-1.5 text-[8px] font-normal leading-3 transition ${filter === option.value ? 'bg-ink text-paper' : 'bg-neutral text-ink hover:bg-neutral/70'}`}>{option.label}</button>
          ))}
        </div>

        <div className="inventory-scroll relative z-0 mt-6 min-h-0 flex-1 space-y-6 overflow-y-auto pb-8 pr-1">
          {groups.map((group) => {
            const categoryItems = visibleItems.filter((item) => item.categoria === group)
            const isCollapsed = collapsed[group] ?? false
            return (
              <section key={group} aria-labelledby={`design-inventory-category-${group}`}>
                <button type="button" onClick={() => setCollapsed((current) => ({ ...current, [group]: !current[group] }))} className="flex w-full items-center justify-between rounded-2xl bg-neutral px-4 py-3 text-left transition hover:bg-neutral/70">
                  <span id={`design-inventory-category-${group}`} className="font-display font-bold">{group}<span className="ml-2 text-sm font-normal text-muted">{categoryItems.length}</span></span>
                  {isCollapsed ? <ChevronDown size={18} weight="Outline" aria-hidden /> : <ChevronUp size={18} weight="Outline" aria-hidden />}
                </button>
                {!isCollapsed && <div className="divide-y divide-border">{categoryItems.map((item) => <DesignInventoryItem key={item.id} item={item} selected={selectedIds.has(item.id)} onToggle={() => toggleItem(item.id)} />)}</div>}
              </section>
            )
          })}
          {visibleItems.length === 0 && <EmptyDesignInventoryState hasQuery={query.trim().length > 0} query={query} />}
        </div>
        {error && <p className="pb-4 text-sm text-red-600" role="alert">{error}</p>}
      </div>
    </main>

    </>
  )
}

function DesignInventoryItem({ item, selected, onToggle }: { item: Item; selected: boolean; onToggle: () => void }) {
  const detail = item.characteristics.length === 1 ? '1 característica' : `${item.characteristics.length} características`

  return (
    <article className="flex items-center gap-3 py-4 sm:gap-4">
      <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-neutral text-3xl shadow-sm ring-1 ring-black/5" aria-hidden>
        {item.images[0]?.url
          ? <img src={item.images[0].url} alt="" className="h-full w-full object-cover" />
          : item.tipo === 'SERVICE'
            ? <Sparkles size={28} weight="Outline" className="text-creative-purple" />
            : <Box size={28} weight="Outline" className="text-creative-purple" />}
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-sm font-bold sm:text-base">{item.name}</h2>
        <p className="mt-1 truncate text-xs text-muted">{detail}</p>
      </div>
      <strong className="text-sm sm:text-base">{formatPrice(item.price, item.currency)}</strong>
      <button type="button" role="switch" aria-checked={selected} aria-label={`${selected ? 'Quitar' : 'Agregar'} ${item.name} al diseño`} onClick={onToggle} className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition ${selected ? 'bg-creative-purple' : 'bg-border'}`}>
        <span className={`block h-5 w-5 rounded-full bg-paper shadow-sm transition-transform ${selected ? 'translate-x-5' : 'translate-x-0'}`} />
      </button>
    </article>
  )
}

function formatPrice(price: number | null, currency: string): string {
  if (price === null) return ''
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(price)
}

function EmptyDesignInventoryState({ hasQuery, query }: { hasQuery: boolean; query: string }) {
  return (
    <div className="flex flex-col items-center px-5 py-16 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-purple-soft text-creative-purple" aria-hidden><Search size={28} weight="Outline" /></span>
      <h2 className="mt-5 text-base font-bold">{hasQuery ? `No encontramos resultados para “${query}”.` : 'Aún no tienes productos o servicios.'}</h2>
      <p className="mt-2 max-w-xs text-sm leading-6 text-muted">{hasQuery ? 'Prueba con otro nombre o categoría.' : 'Agrega productos o servicios desde tu inventario para seleccionarlos en este diseño.'}</p>
    </div>
  )
}
