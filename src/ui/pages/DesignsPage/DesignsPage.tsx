import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft2, ArrowRight, Box, CheckCircle, Copy, Eye, FileText, Search, Share, Sparkles, Trash, X } from 'reicon-react'
import type { Design, DesignModality, DesignStatus } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import { Input } from '@/ui/components/Input'
import { DesignListRow } from '@/ui/components/DesignListRow'
import { CategoryDesignViewPage } from '@/ui/pages/DesignPages/DesignViewPage'
import type { PaymentMethod } from '@/data/entities/PaymentMethod'
import type { BusinessFont, BusinessTypography } from '@/data/entities/BusinessFont'
import { buildDesignDocument } from '@/helpers/designDocument'
import { publicDesignUrl } from '@/helpers/designQrCode'
import { withPublicDesignSource } from '@/helpers/publicDesignSource'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import {
  FacebookIcon,
  FacebookMessengerIcon,
  FacebookMessengerShareButton,
  FacebookShareButton,
  TelegramIcon,
  TelegramShareButton,
  LinkedinIcon,
  LinkedinShareButton,
  NativeShareButton,
  NativeShareLegacyIcon,
  ThreadsIcon,
  ThreadsShareButton,
  WhatsappIcon,
  WhatsappShareButton,
  XIcon,
  XShareButton,
} from 'react-share'

type DesignsPageProps = {
  designs: Design[]
  businessName?: string
  logoUrl?: string | null
  fonts: BusinessFont[]
  typography: BusinessTypography
  colors: string[]
  onBack: () => void
  onOpenDesign: (id: string) => void
}

export function DesignsPage({ designs, businessName, logoUrl, fonts, typography, colors, onBack, onOpenDesign }: DesignsPageProps) {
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
            <div className="horizontal-scroll mt-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filtrar diseños por categoría">
              {categories.map((option) => (
                <button key={option} type="button" onClick={() => setCategory(option)} role="tab" aria-selected={category === option} className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition ${category === option ? 'bg-ink text-paper' : 'bg-neutral text-ink hover:bg-neutral/70'}`}>{option}</button>
              ))}
            </div>
          </>
        )}

        {visibleDesigns.length > 0 ? (
          <div className="mt-7 divide-y divide-border border-y border-border">
              {visibleDesigns.map((design) => <DesignListRow key={design.id} design={design} businessName={businessName} logoUrl={logoUrl} fonts={fonts} typography={typography} colors={colors} onOpen={() => onOpenDesign(design.id)} />)}
          </div>
        ) : (
          <EmptyDesignsState hasFilters={designs.length > 0} />
        )}
      </div>
    </main>
  )
}

export function DesignDetailPage({ design, products = [], fonts, typography, colors, businessName, logoUrl, singleItem, onBack, onView, onExport, onOpenItem, onDelete }: { design: Design; products?: Item[]; fonts: BusinessFont[]; typography: BusinessTypography; colors: string[]; businessName?: string; logoUrl?: string | null; singleItem: Item | null; onBack: () => void; onView: () => void; onExport: () => void; onOpenItem: (id: string) => void; onDelete: () => Promise<void> }) {
  const hasDigitalStats = design.stats && (design.modality === 'DIGITAL' || design.modality === 'BOTH')
  const [isExiting, setIsExiting] = useState(false)
  const [showDeleteSheet, setShowDeleteSheet] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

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
           <DesignPreview design={design} products={products} fonts={fonts} typography={typography} colors={colors} businessName={businessName} logoUrl={logoUrl} large />
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          <DesignBadge>{modalityLabel(design.modality)}</DesignBadge>
          <DesignBadge tone={design.status === 'ACTIVE' ? 'green' : 'neutral'}>{statusLabel(design.status)}</DesignBadge>
        </div>
        {design.description && <p className="mt-4 max-w-2xl text-sm leading-6 text-muted">{design.description}</p>}
        {design.status === 'ACTIVE' && (design.modality === 'DIGITAL' || design.modality === 'BOTH') && (
          <PublicLink code={design.publicCode} slug={design.businessSlug ?? ''} />
        )}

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
             <h3 className="mt-6 text-sm font-semibold">Origen de las visitas</h3>
             <div className="mt-3 grid grid-cols-2 gap-3">
               <StatCard label="Código QR" value={formatNumber(design.stats.qrViews)} />
               <StatCard label="Enlace directo" value={formatNumber(design.stats.directViews)} />
             </div>
             <p className="mt-3 text-xs text-muted">También registramos la última visualización para ayudarte a entender el interés por este diseño.</p>
          </section>
        )}
        {design.uniqueProductService && singleItem && (
          <SingleProductCard item={singleItem} onOpen={() => onOpenItem(singleItem.id)} />
        )}
        <div className="mt-8 divide-y divide-border border-y border-border">
         <button type="button" onClick={() => setShowDeleteSheet(true)} className="flex w-full items-center gap-4 py-5 text-left text-red-600 transition hover:bg-red-50">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50"><Trash size={20} weight="Outline" /></span>
          <span className="min-w-0 flex-1"><strong className="block text-base">Eliminar diseño</strong><span className="mt-1 block text-sm text-red-500">Quita este diseño de tu negocio</span></span>
          <ArrowRight size={18} weight="Outline" />
        </button>
        </div>
      </div>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 bg-paper p-0 shadow-[0_-4px_16px_rgba(17,17,17,0.08)]" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
          <div className="mx-auto flex max-w-5xl items-stretch">
           <button type="button" onClick={onView} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-2 bg-ink px-3 text-sm font-bold text-paper transition hover:bg-ink/85 focus:outline-none focus:ring-2 focus:ring-creative-purple focus:ring-offset-2 sm:px-5">
             <span className="flex h-6 w-6 items-center justify-center rounded-full bg-acid-green text-ink"><Eye size={16} weight="Outline" aria-hidden /></span>
              Editar diseño
           </button>
           <button type="button" onClick={onExport} className="no-focus-ring flex h-14 w-28 shrink-0 items-center justify-center gap-1.5 bg-paper px-2 text-sm font-medium text-ink underline underline-offset-4 transition hover:bg-neutral focus:outline-none focus:ring-2 focus:ring-creative-purple focus:ring-offset-2 sm:w-32">
             Exportar <ArrowRight size={17} weight="Outline" aria-hidden />
           </button>
         </div>
       </div>
       {showDeleteSheet && (
         <div className="fixed inset-0 z-30 flex items-end bg-ink/40" role="presentation" onClick={() => setShowDeleteSheet(false)}>
           <section className="w-full rounded-t-3xl bg-paper px-5 pb-8 pt-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="delete-design-title" onClick={(event) => event.stopPropagation()}>
             <div className="mx-auto h-1.5 w-12 rounded-full bg-border" />
             <h2 id="delete-design-title" className="mt-6 text-xl font-bold">¿Eliminar diseño?</h2>
             <p className="mt-2 text-sm leading-6 text-muted">Este diseño dejará de aparecer en tus listas y su enlace público ya no estará disponible.</p>
             {deleteError && <p className="mt-4 text-sm text-red-600" role="alert">{deleteError}</p>}
             <button type="button" disabled={isDeleting} onClick={async () => {
               setIsDeleting(true)
               setDeleteError(null)
               try {
                 await onDelete()
                 onBack()
               } catch (error) {
                 setDeleteError(error instanceof Error ? error.message : 'No se pudo eliminar el diseño')
                 setIsDeleting(false)
               }
             }} className="mt-6 h-14 w-full rounded-xl bg-red-600 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-50">Eliminar diseño</button>
             <button type="button" onClick={() => setShowDeleteSheet(false)} className="mt-3 h-14 w-full rounded-xl border border-ink text-sm font-semibold transition hover:bg-neutral">No, gracias</button>
           </section>
         </div>
       )}
       {isDeleting && <LoadingBackdrop label="Eliminando diseño" />}
     </>
  )
}

function SingleProductCard({ item, onOpen }: { item: Item; onOpen: () => void }) {
  const image = item.images.find((currentImage) => currentImage.isPrimary) ?? item.images[0]
  const typeLabel = item.tipo === 'SERVICE' ? 'Servicio' : 'Producto'
  const associatedLabel = item.tipo === 'SERVICE' ? 'Servicio asociado' : 'Producto asociado'

  return (
    <section className="mt-8">
      <p className="text-sm font-semibold text-ink">{associatedLabel}</p>
      <button type="button" onClick={onOpen} className="mt-3 flex w-full items-center gap-4 overflow-hidden rounded-3xl border border-border bg-white p-4 text-left text-ink transition hover:bg-neutral/50">
        <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-neutral text-creative-purple">
          {image?.url
            ? <img src={image.url} alt="" className="h-full w-full object-cover" />
            : item.tipo === 'SERVICE'
              ? <Sparkles size={28} weight="Outline" aria-hidden />
              : <Box size={28} weight="Outline" aria-hidden />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-medium text-muted">{typeLabel}</span>
          <strong className="mt-1 block truncate text-lg font-bold">{item.name}</strong>
          <span className="mt-1 block text-sm font-semibold text-creative-purple">{formatItemPrice(item.price, item.currency)}</span>
        </span>
        <ArrowRight size={20} weight="Outline" aria-hidden />
      </button>
    </section>
  )
}

function formatItemPrice(price: number | null, currency: string): string {
  if (price === null) return ''
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(price)
}

function PublicLink({ code, slug }: { code: string; slug: string }) {
  const [copied, setCopied] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const url = publicDesignUrl(code, slug)
  if (!url) return <p className="mt-5 text-sm text-muted">Enlace público no disponible. Comprueba el slug del negocio y VITE_LIVE_PUBLIC_APP_URL.</p>
  const sharedUrl = withPublicDesignSource(url, 'app')

  const copy = async () => {
    await navigator.clipboard.writeText(sharedUrl)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  const share = () => setShareOpen(true)

  return (
    <section className="mt-5 rounded-3xl border border-border bg-white p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-creative-purple/10 text-lg text-creative-purple" aria-hidden>↗</span>
        <div>
          <p className="text-sm font-bold text-ink">Tu diseño ya está listo para compartir</p>
          <p className="mt-1 text-xs leading-5 text-muted">Envía este enlace a tus clientes o publícalo en tus redes sociales.</p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => void share()} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-ink px-3 text-sm font-bold text-paper transition hover:bg-ink/85">
          <Share size={18} weight="Outline" aria-hidden />
          Compartir
        </button>
        <button type="button" onClick={() => void copy()} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-ink/15 bg-white px-3 text-sm font-bold text-ink transition hover:bg-neutral">
          {copied ? <CheckCircle size={18} weight="Filled" className="text-green-600" aria-hidden /> : <Copy size={18} weight="Outline" aria-hidden />}
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      {shareOpen && createPortal(
        <div className="fixed inset-0 z-[100] flex items-end bg-ink/40" role="presentation" onClick={() => setShareOpen(false)}>
          <section
            className="min-h-[240px] w-full rounded-t-3xl bg-white px-5 pb-8 pt-4 text-ink shadow-2xl sm:mx-auto sm:max-w-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-design-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-ink/15" aria-hidden />
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-creative-purple">Compartir diseño</p>
                <h2 id="share-design-title" className="mt-1 text-lg font-bold text-ink">Elige dónde compartirlo</h2>
              </div>
              <button type="button" onClick={() => setShareOpen(false)} aria-label="Cerrar compartir" className="rounded-full border border-ink/30 p-2 text-ink transition hover:bg-neutral">
                <X size={21} weight="Outline" aria-hidden />
              </button>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <NetworkShare label="WhatsApp"><WhatsappShareButton url={sharedUrl}><WhatsappIcon size={46} /></WhatsappShareButton></NetworkShare>
              <NetworkShare label="Telegram"><TelegramShareButton url={sharedUrl}><TelegramIcon size={46} /></TelegramShareButton></NetworkShare>
              <NetworkShare label="Facebook"><FacebookShareButton url={sharedUrl}><FacebookIcon size={46} /></FacebookShareButton></NetworkShare>
              <NetworkShare label="X"><XShareButton url={sharedUrl}><XIcon size={46} /></XShareButton></NetworkShare>
              <NetworkShare label="LinkedIn"><LinkedinShareButton url={sharedUrl}><LinkedinIcon size={46} /></LinkedinShareButton></NetworkShare>
              <NetworkShare label="Threads"><ThreadsShareButton url={sharedUrl}><ThreadsIcon size={46} /></ThreadsShareButton></NetworkShare>
              <NetworkShare label="Messenger"><FacebookMessengerShareButton url={sharedUrl} appId={import.meta.env.VITE_FACEBOOK_APP_ID ?? ''}><FacebookMessengerIcon size={46} /></FacebookMessengerShareButton></NetworkShare>
              <NetworkShare label="Más opciones"><NativeShareButton resetButtonStyle url={sharedUrl}><NativeShareLegacyIcon size={46} round /></NativeShareButton></NetworkShare>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </section>
  )
}

function NetworkShare({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex h-24 flex-col items-center justify-center gap-1.5 rounded-2xl border border-ink/10 bg-white text-xs font-semibold text-ink transition hover:border-creative-purple hover:bg-purple-soft">
      {children}
      <span>{label}</span>
    </div>
  )
}

export function DesignViewPage({ design, products, paymentMethods, businessName, logoUrl, primaryColor, secondaryColor, fonts, typography, colors, onBack }: { design: Design; products: Item[]; paymentMethods: PaymentMethod[]; businessName: string; logoUrl?: string | null; primaryColor: string; secondaryColor: string; fonts: BusinessFont[]; typography: BusinessTypography; colors: string[]; onBack: () => void }) {
  return <CategoryDesignViewPage design={design} products={products} paymentMethods={paymentMethods} businessName={businessName} logoUrl={logoUrl} primaryColor={primaryColor} secondaryColor={secondaryColor} fonts={fonts} typography={typography} colors={colors} onBack={onBack} />
}

function DesignPreview({ design, products = [], fonts, typography, colors, businessName, logoUrl, large = false }: { design: Design; products?: Item[]; fonts: BusinessFont[]; typography: BusinessTypography; colors: string[]; businessName?: string; logoUrl?: string | null; large?: boolean }) {
  const frameClass = large ? 'aspect-[16/10] sm:aspect-[16/8]' : 'aspect-[4/3]'
    // The detail preview must use the same source document as the editor. The
    // generated miniature can have a different crop/flow height and make the
    // header overlap the inventory.
    const miniature = large ? undefined : design.documentMiniatures.square
    if (miniature) return <iframe title={`Miniatura de ${design.name}`} srcDoc={buildDesignDocument({ ...design, document: miniature }, { products, fonts, typography, colors, businessName, logoUrl, useBusinessBranding: true, fitInventoryToContainer: true, hideScroll: true })} sandbox="" scrolling="no" className={`pointer-events-none w-full border-0 bg-paper ${frameClass}`} />
   if (design.document || design.previewDocument) {
        return <iframe title={`Vista previa de ${design.name}`} srcDoc={buildDesignDocument(design, { products, fonts, typography, colors, businessName, logoUrl, useBusinessBranding: true, fitInventoryToContainer: true, hideScroll: true })} sandbox="" scrolling="no" className={`pointer-events-none w-full border-0 bg-paper ${frameClass}`} />
   }
   if (design.thumbnailUrl) return <img src={design.thumbnailUrl} alt="" className={`w-full object-cover ${frameClass}`} />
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
