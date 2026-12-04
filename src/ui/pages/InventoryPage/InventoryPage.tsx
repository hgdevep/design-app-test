import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft2, ArrowRight, ChevronDown, ChevronUp, Plus, Search } from 'reicon-react'
import { Input } from '@/ui/components/Input'

type InventoryPageProps = { onBack: () => void; onAdd: () => void; onOpenItem: (id: string) => void }
type Category = 'Productos' | 'Servicios'
type Item = { name: string; detail: string; price: string; category: Category; group: string; tone: string; emoji: string }

const items: Item[] = [
  { name: 'Hamburguesa clásica', detail: '4 características', price: '$4.50', category: 'Productos', group: 'Hamburguesas', tone: 'bg-orange-100', emoji: '🍔' },
  { name: 'Doble Cheese', detail: '5 características', price: '$6.00', category: 'Productos', group: 'Hamburguesas', tone: 'bg-yellow-100', emoji: '🍔' },
  { name: 'Hamburguesa especial', detail: '6 características', price: '$7.50', category: 'Productos', group: 'Hamburguesas', tone: 'bg-red-100', emoji: '🍔' },
  { name: 'Papas fritas', detail: '2 características', price: '$2.50', category: 'Productos', group: 'Acompañantes', tone: 'bg-amber-100', emoji: '🍟' },
  { name: 'Aros de cebolla', detail: '2 características', price: '$3.00', category: 'Productos', group: 'Acompañantes', tone: 'bg-orange-100', emoji: '🧅' },
  { name: 'Combo Burger House', detail: 'Incluye bebida y papas', price: '$9.50', category: 'Productos', group: 'Combos', tone: 'bg-lime-100', emoji: '🍱' },
  { name: 'Servicio de catering', detail: 'Desde 10 personas', price: '$35.00', category: 'Servicios', group: 'Servicios', tone: 'bg-purple-100', emoji: '✨' },
]

export function InventoryPage({ onBack, onAdd, onOpenItem }: InventoryPageProps) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'Todos' | Category>('Todos')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [isExiting, setIsExiting] = useState(false)
  const [mobileBottomOffset, setMobileBottomOffset] = useState(16)

  useEffect(() => {
    const viewport = window.visualViewport
    const updateBottomOffset = () => {
      if (window.innerWidth >= 640) return
      const visibleHeight = viewport?.height ?? window.innerHeight
      const browserChromeVisible = visibleHeight < window.screen.height * 0.9
      setMobileBottomOffset(browserChromeVisible ? 48 : 16)
    }

    updateBottomOffset()
    viewport?.addEventListener('resize', updateBottomOffset)
    viewport?.addEventListener('scroll', updateBottomOffset)
    return () => {
      viewport?.removeEventListener('resize', updateBottomOffset)
      viewport?.removeEventListener('scroll', updateBottomOffset)
    }
  }, [])

  const handleBack = () => {
    setIsExiting(true)
    window.setTimeout(onBack, 280)
  }

  const visibleItems = useMemo(() => items.filter((item) => {
    const matchesFilter = filter === 'Todos' || item.category === filter
    return matchesFilter && item.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())
  }), [filter, query])

  const groups = [...new Set(visibleItems.map((item) => item.group))]

  return (
    <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} h-screen overflow-hidden bg-paper px-4 pb-0 pt-5 text-ink sm:px-8 sm:pt-8`}>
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
          {(['Todos', 'Productos', 'Servicios'] as const).map((option) => (
            <button key={option} onClick={() => setFilter(option)} role="tab" aria-selected={filter === option} className={`rounded-full px-3 py-1.5 text-[8px] font-normal leading-3 transition ${filter === option ? 'bg-ink text-paper' : 'bg-neutral text-ink hover:bg-neutral/70'}`}>{option}</button>
          ))}
        </div>

        <div className="inventory-scroll relative z-0 mt-6 min-h-0 flex-1 space-y-6 overflow-y-auto pb-28 pr-1">
          {groups.map((group) => {
            const categoryItems = visibleItems.filter((item) => item.group === group)
            if (categoryItems.length === 0) return null
            const isCollapsed = collapsed[group] ?? false
            return (
              <section key={group} aria-labelledby={`category-${group}`}>
                <button onClick={() => setCollapsed((current) => ({ ...current, [group]: !current[group] }))} className="flex w-full items-center justify-between rounded-2xl bg-neutral px-4 py-3 text-left transition hover:bg-neutral/70">
                  <span id={`category-${group}`} className="font-display font-bold">{group}<span className="ml-2 text-sm font-normal text-muted">{categoryItems.length}</span></span>
                  {isCollapsed ? <ChevronDown size={18} weight="Outline" /> : <ChevronUp size={18} weight="Outline" />}
                </button>
                {!isCollapsed && <div className="divide-y divide-border">{categoryItems.map((item, index) => <InventoryItem key={item.name} item={item} onOpen={() => onOpenItem(String(index + 1))} />)}</div>}
              </section>
            )
          })}
          {visibleItems.length === 0 && <p className="rounded-2xl bg-neutral px-5 py-10 text-center text-sm text-muted">No encontramos resultados para “{query}”.</p>}
        </div>
      </div>

      <button type="button" onClick={onAdd} style={{ bottom: window.innerWidth < 640 ? `${mobileBottomOffset}px` : undefined }} className="safe-bottom-action fixed right-5 z-20 flex items-center gap-2 rounded-xl bg-ink px-5 py-3.5 text-sm font-bold text-paper shadow-xl shadow-ink/20 transition hover:-translate-y-0.5 hover:bg-ink/85 focus:outline-none focus:ring-2 focus:ring-creative-purple focus:ring-offset-2 sm:right-8">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-acid-green text-ink"><Plus size={16} weight="Filled" /></span>
        Agregar
      </button>
    </main>
  )
}

function InventoryItem({ item, onOpen }: { item: Item; onOpen: () => void }) {
  return (
    <article onClick={onOpen} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onOpen() }} role="button" tabIndex={0} className="flex cursor-pointer items-center gap-3 py-4 transition hover:bg-neutral/40 sm:gap-4">
      <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${item.tone} text-3xl shadow-sm ring-1 ring-black/5`} aria-hidden>{item.emoji}</div>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-sm font-bold sm:text-base">{item.name}</h2>
        <p className="mt-1 truncate text-xs text-muted">{item.detail}</p>
      </div>
      <strong className="text-sm sm:text-base">{item.price}</strong>
      <button onClick={onOpen} className="rounded-lg p-2 text-muted transition hover:bg-neutral hover:text-ink" aria-label={`Abrir ${item.name}`}><ArrowRight size={20} weight="Outline" /></button>
    </article>
  )
}
