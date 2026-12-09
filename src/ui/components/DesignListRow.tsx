import { ArrowRight, FileText } from 'reicon-react'
import type { Design, DesignModality, DesignStatus } from '@/data/entities/Design'
import type { BusinessFont, BusinessTypography } from '@/data/entities/BusinessFont'
import { buildDesignDocument } from '@/helpers/designDocument'

export function DesignListRow({ design, fonts, typography, colors, thumbnailVariant = 'small', onOpen }: { design: Design; fonts: BusinessFont[]; typography: BusinessTypography; colors: string[]; thumbnailVariant?: 'small' | 'square'; onOpen: () => void }) {
  return (
    <article onClick={onOpen} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onOpen() }} role="button" tabIndex={0} className="group flex cursor-pointer items-center gap-3 py-4 text-left transition hover:bg-neutral/40 sm:gap-5">
        <div className="h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-neutral ring-1 ring-black/5 sm:h-28 sm:w-24">
          <DesignPreview design={design} fonts={fonts} typography={typography} colors={colors} variant={thumbnailVariant} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-muted">{design.categoryName}</p>
        <h2 className="mt-1 font-display text-base font-bold leading-5 sm:text-lg">{design.name}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <DesignBadge>{modalityLabel(design.modality)}</DesignBadge>
          <DesignBadge tone={design.status === 'ACTIVE' ? 'green' : 'neutral'}>{statusLabel(design.status)}</DesignBadge>
        </div>
        {design.stats && (design.modality === 'DIGITAL' || design.modality === 'BOTH') && (
          <p className="mt-2 text-xs text-muted">{formatNumber(design.stats.totalViews)} visualizaciones · {formatNumber(design.stats.totalShares)} compartidos</p>
        )}
      </div>
      <button type="button" onClick={(event) => { event.stopPropagation(); onOpen() }} className="rounded-lg p-2 text-muted transition hover:bg-neutral hover:text-ink" aria-label={`Abrir ${design.name}`}><ArrowRight size={19} weight="Outline" /></button>
    </article>
  )
}

function DesignPreview({ design, fonts, typography, colors, variant }: { design: Design; fonts: BusinessFont[]; typography: BusinessTypography; colors: string[]; variant: 'small' | 'square' }) {
  const miniature = design.documentMiniatures[variant]
  if (miniature) return <iframe title={`Miniatura de ${design.name}`} srcDoc={buildDesignDocument({ ...design, document: miniature }, { fonts, typography, colors, hideScroll: true })} sandbox="" scrolling="no" className="pointer-events-none h-full w-full border-0 bg-paper" />
  if (design.document || design.previewDocument) return <iframe title={`Vista previa de ${design.name}`} srcDoc={buildDesignDocument(design, { fonts, typography, colors, hideScroll: true, preview: true })} sandbox="" scrolling="no" className="pointer-events-none h-full w-full border-0 bg-paper" />
  if (design.thumbnailUrl) return <img src={design.thumbnailUrl} alt="" className="h-full w-full object-cover" />
  return <div className="flex h-full w-full flex-col items-center justify-center bg-ink text-paper"><FileText size={30} weight="Outline" aria-hidden /><span className="mt-2 px-2 text-center text-xs text-paper/70">Vista previa no disponible</span></div>
}

function DesignBadge({ children, tone = 'purple' }: { children: string; tone?: 'purple' | 'green' | 'neutral' }) {
  const styles = tone === 'green' ? 'bg-acid-green text-ink' : tone === 'neutral' ? 'bg-neutral text-muted' : 'bg-purple-soft text-ink'
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${styles}`}>{children}</span>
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
