import { useMemo, useState } from 'react'
import { ArrowLeft2, ArrowRight, Box, ChevronDown, ChevronUp, Plus, Search, Sparkles } from 'reicon-react'
import { Input } from '@/ui/components/Input'
import type { Item } from '@/data/entities/Item'

type InventoryPageProps = { items: Item[]; onBack: () => void; onAdd: () => void; onOpenItem: (id: string) => void }

export function InventoryPage({ items, onBack, onAdd, onOpenItem }: InventoryPageProps) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'Todos' | 'PRODUCT' | 'SERVICE'>('Todos')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [isExiting, setIsExiting] = useState(false)

  const handleBack = () => {
    setIsExiting(true)
    window.setTimeout(onBack, 280)
  }

  const visibleItems = useMemo(() => items.filter((item) => {
    const matchesFilter = filter === 'Todos' || item.tipo === filter
    const normalizedQuery = query.toLocaleLowerCase()
    return matchesFilter && `${item.name} ${item.categoria}`.toLocaleLowerCase().includes(normalizedQuery)
  }), [filter, items, query])

  const groups = [...new Set(visibleItems.map((item) => item.categoria))]

  return (
    <>
      <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} relative h-[100dvh] overflow-hidden bg-paper px-4 pb-0 pt-5 text-ink sm:px-8 sm:pt-8`}>
      <div className="mx-auto flex h-full max-w-5xl flex-col">
        <header className="mb-2 flex items-center gap-4">
          <button type="button" onClick={handleBack} disabled={isExiting} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5 disabled:opacity-60">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <h1 className="text-2xl font-bold tracking-[-0.04em] sm:text-3xl">Productos y servicios</h1>
        </header>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} weight="Outline" aria-hidden />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} className="h-11 rounded-2xl pl-11 pr-4 text-sm" placeholder="Buscar" aria-label="Buscar productos y servicios" />
        </div>

        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filtrar catálogo">
          {([
            { label: 'Todos', value: 'Todos' as const },
            { label: 'Productos', value: 'PRODUCT' as const },
            { label: 'Servicios', value: 'SERVICE' as const },
          ]).map((option) => (
            <button key={option.value} onClick={() => setFilter(option.value)} role="tab" aria-selected={filter === option.value} className={`rounded-full px-3 py-1.5 text-[8px] font-normal leading-3 transition ${filter === option.value ? 'bg-ink text-paper' : 'bg-neutral text-ink hover:bg-neutral/70'}`}>{option.label}</button>
          ))}
        </div>

        <div className="inventory-scroll relative z-0 mt-6 min-h-0 flex-1 space-y-6 overflow-y-auto pb-28 pr-1">
          {groups.map((group) => {
            const categoryItems = visibleItems.filter((item) => item.categoria === group)
            if (categoryItems.length === 0) return null
            const isCollapsed = collapsed[group] ?? false
            return (
              <section key={group} aria-labelledby={`category-${group}`}>
                <button onClick={() => setCollapsed((current) => ({ ...current, [group]: !current[group] }))} className="flex w-full items-center justify-between rounded-2xl bg-neutral px-4 py-3 text-left transition hover:bg-neutral/70">
                  <span id={`category-${group}`} className="font-display font-bold">{group}<span className="ml-2 text-sm font-normal text-muted">{categoryItems.length}</span></span>
                  {isCollapsed ? <ChevronDown size={18} weight="Outline" /> : <ChevronUp size={18} weight="Outline" />}
                </button>
                {!isCollapsed && <div className="divide-y divide-border">{categoryItems.map((item) => <InventoryItem key={item.id} item={item} onOpen={() => onOpenItem(item.id)} />)}</div>}
              </section>
            )
          })}
          {visibleItems.length === 0 && <EmptyInventoryState hasQuery={query.trim().length > 0} query={query} onAdd={onAdd} />}
        </div>
       </div>
     </main>

     <div className="fixed inset-x-0 bottom-0 z-20 bg-paper p-0 shadow-[0_-4px_16px_rgba(17,17,17,0.08)]" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
       <div className="mx-auto max-w-5xl">
         <button type="button" onClick={onAdd} className="flex h-14 w-full items-center justify-center gap-2 rounded-none bg-ink px-5 text-sm font-bold text-paper transition hover:bg-ink/85 focus:outline-none focus:ring-2 focus:ring-creative-purple focus:ring-offset-2">
           <span className="flex h-6 w-6 items-center justify-center rounded-full bg-acid-green text-ink"><Plus size={16} weight="Filled" /></span>
           Agregar
         </button>
       </div>
     </div>
   </>
  )
}

function InventoryItem({ item, onOpen }: { item: Item; onOpen: () => void }) {
  const detail = item.characteristics.length === 1 ? '1 característica' : `${item.characteristics.length} características`
  return (
    <article onClick={onOpen} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onOpen() }} role="button" tabIndex={0} className="flex cursor-pointer items-center gap-3 py-4 transition hover:bg-neutral/40 sm:gap-4">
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
      <button onClick={onOpen} className="rounded-lg p-2 text-muted transition hover:bg-neutral hover:text-ink" aria-label={`Abrir ${item.name}`}><ArrowRight size={20} weight="Outline" /></button>
    </article>
  )
}

function formatPrice(price: number | null, currency: string): string {
  if (price === null) return ''
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(price)
}

function EmptyInventoryState({ hasQuery, query, onAdd }: { hasQuery: boolean; query: string; onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center px-5 py-16 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-purple-soft text-creative-purple" aria-hidden>
        {hasQuery ? <Search size={28} weight="Outline" /> : <Box size={28} weight="Outline" />}
      </span>
      <h2 className="mt-5 text-base font-bold">
        {hasQuery ? `No encontramos resultados para “${query}”.` : 'Aún no tienes productos o servicios.'}
      </h2>
      <p className="mt-2 max-w-xs text-sm leading-6 text-muted">
        {hasQuery ? 'Prueba con otro nombre o categoría.' : 'Agrega el primero para empezar a usarlos en tus diseños.'}
      </p>
      {!hasQuery && <button type="button" onClick={onAdd} className="mt-6 flex items-center gap-2 rounded-xl bg-ink px-5 py-3 text-sm font-bold text-paper transition hover:bg-ink/85"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-acid-green text-ink"><Plus size={16} weight="Filled" /></span>Agregar</button>}
    </div>
  )
}
