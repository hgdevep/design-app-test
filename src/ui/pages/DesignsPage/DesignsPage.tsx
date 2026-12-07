import { useMemo, useState } from 'react'
import { ArrowLeft2, ArrowRight, Eye, FileText, Search } from 'reicon-react'
import type { Design, DesignModality, DesignStatus } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import { Input } from '@/ui/components/Input'
import { DesignListRow } from '@/ui/components/DesignListRow'
import { CategoryDesignViewPage } from '@/ui/pages/DesignPages/DesignViewPage'
import type { PaymentMethod } from '@/data/entities/PaymentMethod'
import type { BusinessFont, BusinessTypography } from '@/data/entities/BusinessFont'
import { buildDesignDocument } from '@/helpers/designDocument'

type DesignsPageProps = {
  designs: Design[]
  fonts: BusinessFont[]
  typography: BusinessTypography
  onBack: () => void
  onOpenDesign: (id: string) => void
}

export function DesignsPage({ designs, fonts, typography, onBack, onOpenDesign }: DesignsPageProps) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('Todas')
  const [isExiting, setIsExiting] = useState(false)

  const handleBack = () => {
    setIsExiting(true)
    window.setTimeout(onBack, 280)
  }

  const categories = useMemo(() => ['Todas', ...new Set(designs.map((design) => design.categoryName))], [designs])
  const visibleDesigns = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase()
    return designs.filter((design) => {
      const matchesCategory = category === 'Todas' || design.categoryName === category
      const matchesQuery = !normalizedQuery || `${design.name} ${design.description} ${design.categoryName}`.toLocaleLowerCase().includes(normalizedQuery)
      return matchesCategory && matchesQuery
    })
  }, [category, designs, query])

  return (
    <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} min-h-screen bg-paper px-4 py-5 text-ink sm:px-8 sm:py-8`}>
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center gap-4">
          <button type="button" onClick={handleBack} disabled={isExiting} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 transition hover:bg-ink/5 disabled:opacity-60">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-[-0.04em] sm:text-3xl">Diseños</h1>
          </div>
        </header>

        {designs.length > 0 && (
          <>
            <div className="relative mt-6">
              <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} weight="Outline" aria-hidden />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} className="h-11 rounded-2xl pl-11 pr-4 text-sm" placeholder="Buscar diseños" aria-label="Buscar diseños" />
            </div>
            <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filtrar diseños por categoría">
              {categories.map((option) => (
                <button key={option} type="button" onClick={() => setCategory(option)} role="tab" aria-selected={category === option} className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition ${category === option ? 'bg-ink text-paper' : 'bg-neutral text-ink hover:bg-neutral/70'}`}>{option}</button>
              ))}
            </div>
          </>
        )}

        {visibleDesigns.length > 0 ? (
          <div className="mt-7 divide-y divide-border border-y border-border">
            {visibleDesigns.map((design) => <DesignListRow key={design.id} design={design} fonts={fonts} typography={typography} onOpen={() => onOpenDesign(design.id)} />)}
          </div>
        ) : (
          <EmptyDesignsState hasFilters={designs.length > 0} />
        )}
      </div>
    </main>
  )
}

export function DesignDetailPage({ design, fonts, typography, onBack, onView, onExport }: { design: Design; fonts: BusinessFont[]; typography: BusinessTypography; onBack: () => void; onView: () => void; onExport: () => void }) {
  const hasDigitalStats = design.stats && (design.modality === 'DIGITAL' || design.modality === 'BOTH')
  const [isExiting, setIsExiting] = useState(false)

  const handleBack = () => {
    setIsExiting(true)
    window.setTimeout(onBack, 280)
  }

  return (
    <>
      <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} min-h-screen bg-paper px-4 pb-24 py-5 text-ink sm:px-8 sm:py-8`}>
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center gap-4">
          <button type="button" onClick={handleBack} disabled={isExiting} aria-label="Volver a diseños" title="Volver a diseños" className="rounded-xl border border-ink/30 bg-paper p-3 transition hover:bg-ink/5 disabled:opacity-60">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm text-muted">{design.categoryName}</p>
            <h1 className="truncate text-2xl font-bold tracking-[-0.04em] sm:text-3xl">{design.name}</h1>
          </div>
        </header>

        <div className="mt-7 overflow-hidden rounded-3xl border border-border bg-neutral">
           <DesignPreview design={design} fonts={fonts} typography={typography} large />
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <DesignBadge>{modalityLabel(design.modality)}</DesignBadge>
          <DesignBadge tone={design.status === 'ACTIVE' ? 'green' : 'neutral'}>{statusLabel(design.status)}</DesignBadge>
        </div>
        {design.description && <p className="mt-4 max-w-2xl text-sm leading-6 text-muted">{design.description}</p>}

        {hasDigitalStats && design.stats && (
          <section className="mt-8">
            <div>
              <p className="text-sm font-semibold text-creative-purple">Rendimiento digital</p>
              <h2 className="mt-1 font-display text-xl font-bold">Cómo está funcionando</h2>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <StatCard label="Visualizaciones" value={formatNumber(design.stats.totalViews)} />
              <StatCard label="Visitantes únicos" value={formatNumber(design.stats.uniqueVisitors)} />
              <StatCard label="Clics" value={formatNumber(design.stats.totalClicks)} />
              <StatCard label="Compartidos" value={formatNumber(design.stats.totalShares)} />
            </div>
            <p className="mt-3 text-xs text-muted">También registramos la última visualización para ayudarte a entender el interés por este diseño.</p>
          </section>
        )}
      </div>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 bg-paper p-0 shadow-[0_-4px_16px_rgba(17,17,17,0.08)]" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
          <div className="mx-auto flex max-w-5xl items-stretch">
           <button type="button" onClick={onView} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-2 bg-ink px-3 text-sm font-bold text-paper transition hover:bg-ink/85 focus:outline-none focus:ring-2 focus:ring-creative-purple focus:ring-offset-2 sm:px-5">
             <span className="flex h-6 w-6 items-center justify-center rounded-full bg-acid-green text-ink"><Eye size={16} weight="Outline" aria-hidden /></span>
             Ver diseño
           </button>
           <button type="button" onClick={onExport} className="no-focus-ring flex h-14 w-28 shrink-0 items-center justify-center gap-1.5 bg-paper px-2 text-sm font-medium text-ink underline underline-offset-4 transition hover:bg-neutral focus:outline-none focus:ring-2 focus:ring-creative-purple focus:ring-offset-2 sm:w-32">
             Exportar <ArrowRight size={17} weight="Outline" aria-hidden />
           </button>
         </div>
      </div>
    </>
  )
}

export function DesignViewPage({ design, products, paymentMethods, businessName, primaryColor, secondaryColor, fonts, typography, onBack }: { design: Design; products: Item[]; paymentMethods: PaymentMethod[]; businessName: string; primaryColor: string; secondaryColor: string; fonts: BusinessFont[]; typography: BusinessTypography; onBack: () => void }) {
  return <CategoryDesignViewPage design={design} products={products} paymentMethods={paymentMethods} businessName={businessName} primaryColor={primaryColor} secondaryColor={secondaryColor} fonts={fonts} typography={typography} onBack={onBack} />
}

function DesignPreview({ design, fonts, typography, large = false }: { design: Design; fonts: BusinessFont[]; typography: BusinessTypography; large?: boolean }) {
  const frameClass = large ? 'aspect-[16/10] sm:aspect-[16/8]' : 'aspect-[4/3]'
  if (design.thumbnailUrl) return <img src={design.thumbnailUrl} alt="" className={`w-full object-cover ${frameClass}`} />
  if (design.htmlContent) {
      return <iframe title={`Vista previa de ${design.name}`} srcDoc={buildDesignDocument(design, { fonts, typography, hideScroll: true })} sandbox="" scrolling="no" className={`pointer-events-none w-full border-0 bg-paper ${frameClass}`} />
  }
  return (
    <div className={`flex w-full flex-col items-center justify-center bg-ink text-paper ${frameClass}`}>
      <FileText size={large ? 38 : 30} weight="Outline" aria-hidden />
      <span className="mt-2 text-xs text-paper/70">Vista previa no disponible</span>
    </div>
  )
}

function DesignBadge({ children, tone = 'purple' }: { children: string; tone?: 'purple' | 'green' | 'neutral' }) {
  const styles = tone === 'green' ? 'bg-acid-green text-ink' : tone === 'neutral' ? 'bg-neutral text-muted' : 'bg-purple-soft text-ink'
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${styles}`}>{children}</span>
}

function StatCard({ label, value }: { label: string; value: string }) {
  return <div className="rounded-2xl bg-neutral p-4"><strong className="block font-display text-2xl">{value}</strong><span className="mt-1 block text-xs leading-4 text-muted">{label}</span></div>
}

function EmptyDesignsState({ hasFilters }: { hasFilters: boolean }) {
  return (
    <div className="mt-10 flex flex-col items-center rounded-3xl bg-neutral px-6 py-16 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-purple-soft text-creative-purple"><FileText size={29} weight="Outline" aria-hidden /></span>
      <h2 className="mt-5 font-display text-xl font-bold">{hasFilters ? 'No encontramos diseños' : 'Aún no hay diseños'}</h2>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted">{hasFilters ? 'Prueba con otro nombre o categoría.' : 'Todavía no hay diseños asociados a tu negocio.'}</p>
    </div>
  )
}

function modalityLabel(modality: DesignModality): string {
  if (modality === 'BOTH') return 'Físico y digital'
  return modality === 'PHYSICAL' ? 'Físico' : 'Digital'
}

function statusLabel(status: DesignStatus): string {
  if (status === 'ACTIVE') return 'Activo'
  if (status === 'INACTIVE') return 'Inactivo'
  if (status === 'ARCHIVED') return 'Archivado'
  return 'En preparación'
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat('es-ES', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}
