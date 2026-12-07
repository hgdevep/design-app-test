import { ArrowLeft2 } from 'reicon-react'
import { useEffect, useRef, useState } from 'react'
import type { Design } from '@/data/entities/Design'
import type { DesignExportConfiguration, LabelExportConfiguration, MenuExportConfiguration, SocialExportConfiguration } from '@/data/entities/DesignExport'
import type { Item } from '@/data/entities/Item'
import { formatMillimeters, formatPixels, getLabelGrid, getMenuPdfSize, getSocialProfile } from '@/helpers/designExport'

type DesignExportPreviewPageProps = {
  design: Design
  products: Item[]
  configuration: DesignExportConfiguration | null
  onBack: () => void
}

export function DesignExportPreviewPage({ design, products, configuration, onBack }: DesignExportPreviewPageProps) {
  const resolvedConfiguration = configuration ?? createFallbackConfiguration(design)
  const page = getPreviewPage(resolvedConfiguration)
  const isImage = resolvedConfiguration.target !== 'PRINT_PDF'

  return (
    <main className="screen-transition-forward min-h-screen bg-paper px-4 pb-28 pt-5 text-ink sm:px-8 sm:py-8">
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center gap-4 pdf-preview-actions">
          <button type="button" onClick={onBack} aria-label="Volver a configurar" title="Volver a configurar" className="rounded-xl border border-ink/30 bg-paper p-3 transition hover:bg-ink/5">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm text-muted">{isImage ? 'Vista previa de imagen' : 'Vista previa PDF'}</p>
            <h1 className="truncate text-2xl font-bold tracking-[-0.04em] sm:text-3xl">{design.name}</h1>
          </div>
        </header>

        <section className="mt-8">
          <p className="text-sm font-semibold text-creative-purple">Así se verá la salida</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em] sm:text-4xl">{isImage ? 'Vista previa de imagen' : 'Vista previa del PDF'}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{isImage ? 'Revisa la proporción y el tamaño final antes de descargar.' : 'Revisa la proporción, la hoja y el tamaño final antes de descargar.'}</p>
        </section>

        <div className="mt-8">
          <div className="pdf-preview-page rounded-3xl bg-neutral p-4 sm:p-8">
            <PdfCanvas design={design} products={products} configuration={resolvedConfiguration} page={page} />
          </div>
          <Summary configuration={resolvedConfiguration} page={page} />
        </div>
      </div>

    </main>
  )
}

type PreviewPage = { widthMm: number; heightMm: number; label: string }

function PdfCanvas({ design, products, configuration, page }: { design: Design; products: Item[]; configuration: DesignExportConfiguration; page: PreviewPage }) {
  if ('templateId' in configuration && configuration.composition !== 'SINGLE_PAGE') {
    const grid = getLabelGrid(configuration)
    const cells = Array.from({ length: grid.labelsPerPage })
    const shape = configuration.shape
    return <div className="mx-auto grid max-w-[620px] gap-1 bg-white p-3 shadow-sm" style={{ aspectRatio: `${grid.paperWidthMm}/${grid.paperHeightMm}`, gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${grid.rows}, minmax(0, 1fr))` }}>{cells.map((_, index) => <div key={index} className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden border border-dashed border-ink/40 bg-paper" style={{ borderRadius: getShapeRadius(shape) }}><StickerPreviewContent design={design} products={products} index={index} shape={shape} /></div>)}</div>
  }

  return <div className="mx-auto flex max-w-[620px] items-center justify-center bg-white p-3 shadow-sm" style={{ aspectRatio: `${page.widthMm}/${page.heightMm}` }}><InlineDesignPreview design={design} products={products} safeZoneMm={'templateId' in configuration ? configuration.safeZoneMm : undefined} className="h-full w-full" /></div>
}

function StickerPreviewContent({ design, products, index, shape }: { design: Design; products: Item[]; index: number; shape: LabelExportConfiguration['shape'] }) {
  if (design.thumbnailUrl) {
    return <div className="relative aspect-square h-full max-w-full shrink-0 overflow-hidden" style={{ borderRadius: getShapeRadius(shape) }}><img src={design.thumbnailUrl} alt={`Vista previa de etiqueta ${index + 1}`} className="h-full w-full object-contain p-1" /></div>
  }

  return <ScaledStickerPreview design={design} products={products} shape={shape} />
}

function ScaledStickerPreview({ design, products, shape }: { design: Design; products: Item[]; shape: LabelExportConfiguration['shape'] }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.25)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const updateScale = () => {
      const size = Math.min(container.clientWidth, container.clientHeight)
      if (size > 0) setScale(size / 360)
    }
    updateScale()
    const observer = new ResizeObserver(updateScale)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  return <div ref={containerRef} className="relative aspect-square h-full max-w-full shrink-0 overflow-hidden" style={{ borderRadius: getShapeRadius(shape) }}><div className="absolute left-1/2 top-1/2 h-[360px] w-[360px]" style={{ transform: `translate(-50%, -50%) scale(${scale})`, transformOrigin: 'center center' }}><InlineDesignPreview design={design} products={products} safeZoneMm={2} fixedCanvas className="h-[360px] w-[360px]" /></div></div>
}

function getShapeRadius(shape: LabelExportConfiguration['shape']): string {
  if (shape === 'CIRCLE') return '50%'
  if (shape === 'ROUNDED') return '18%'
  return shape === 'RECTANGLE' ? '8%' : '0'
}

function Summary({ configuration, page }: { configuration: DesignExportConfiguration; page: PreviewPage }) {
  const output = configuration.target === 'PRINT_PDF'
    ? 'templateId' in configuration
      ? configuration.composition !== 'SINGLE_PAGE' ? 'Hoja repetible' : 'Sticker individual'
      : 'Menú imprimible'
    : configuration.target === 'IMAGE' ? 'Imagen' : getSocialProfile((configuration as SocialExportConfiguration).socialProfileId).name

  return <aside className="mt-5 rounded-3xl border border-border p-5"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Resumen de salida</p><dl className="mt-5 grid grid-cols-2 gap-4 text-sm"><SummaryItem label="Salida" value={output} />{configuration.target === 'PRINT_PDF' && <SummaryItem label="Página" value={page.label} />}<SummaryItem label="Tamaño" value={`${formatMillimeters(page.widthMm)} × ${formatMillimeters(page.heightMm)}`} /></dl></aside>
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs text-muted">{label}</dt><dd className="mt-1 font-semibold">{value}</dd></div>
}

function InlineDesignPreview({ design, products, safeZoneMm = 2, fixedCanvas = false, className }: { design: Design; products: Item[]; safeZoneMm?: number; fixedCanvas?: boolean; className: string }) {
  const html = scopeInlineHtml((design.htmlContent ?? '').replaceAll('{{products}}', renderInlineProducts(products)))
  const css = scopeInlineCss(design.cssContent ?? '')

  return <div style={{ '--preview-safe-zone': `${Math.max(8, safeZoneMm * 3.78)}px` } as React.CSSProperties} className={`export-inline-design ${fixedCanvas ? 'fixed-design-canvas' : ''} flex items-center justify-center overflow-hidden ${className}`} dangerouslySetInnerHTML={{ __html: `<style>${css}</style><div class="design-inline-content">${html}</div>` }} />
}

function scopeInlineHtml(html: string): string {
  return html.replace(/<style([^>]*)>([\s\S]*?)<\/style>/gi, (_match, attributes: string, styles: string) => `<style${attributes}>${scopeInlineCss(styles)}</style>`)
}

function renderInlineProducts(products: Item[]): string {
  if (products.length === 0) return '<div class="product"><div class="product-info"><h3>Sin productos publicados</h3><p>Los productos del negocio aparecerán aquí.</p></div></div>'
  return products.map((product) => `<article class="product"><div class="product-info"><h3>${escapeInlineHtml(product.name)}</h3><p>${escapeInlineHtml(product.characteristics.map((characteristic) => characteristic.text).join(', ') || product.categoria)}</p></div><strong>${escapeInlineHtml(String(product.price))}</strong></article>`).join('')
}

function escapeInlineHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character)
}

function scopeInlineCss(css: string): string {
  const scoped = css
    .replace(/\b(html|body)\b/g, '.design-inline-content')
    .replace(/:root/g, '.design-inline-content')
    .replace(/\bposition\s*:\s*fixed\b/g, 'position:absolute')
    .replace(/(-?(?:\d+\.?\d*|\.\d+))(?:vw|vh|vmin|vmax)\b/gi, '$1%')

  return `.export-inline-design{position:relative;width:100%;height:100%;overflow:hidden;isolation:isolate}.design-inline-content{position:relative;display:block;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;box-sizing:border-box;padding:var(--preview-safe-zone,8px)!important}.design-inline-content .sticker-stage{width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;position:relative!important;display:grid!important;place-items:center!important;overflow:visible!important;transform:none!important}.design-inline-content .sticker{position:relative!important;inset:auto!important;top:auto!important;right:auto!important;bottom:auto!important;left:auto!important;margin:0!important;transform:none!important;width:82%!important;max-width:82%!important;height:auto!important;max-height:82%!important;aspect-ratio:1!important;flex:none!important}.fixed-design-canvas{width:360px!important;height:360px!important}.fixed-design-canvas .design-inline-content{width:360px!important;height:360px!important;padding:8px!important}.fixed-design-canvas .design-inline-content .sticker-stage{width:360px!important;height:360px!important}.fixed-design-canvas .design-inline-content .sticker{width:309.6px!important;max-width:none!important;height:309.6px!important;max-height:none!important}${scoped}`
}

function getPreviewPage(configuration: DesignExportConfiguration): PreviewPage {
  if ('templateId' in configuration && configuration.composition === 'SINGLE_PAGE') {
    return { widthMm: configuration.labelWidthMm + configuration.bleedMm * 2, heightMm: configuration.labelHeightMm + configuration.bleedMm * 2, label: 'Un sticker a tamaño real' }
  }
  if ('templateId' in configuration && configuration.composition !== 'SINGLE_PAGE') {
    const grid = getLabelGrid(configuration)
    return { widthMm: grid.paperWidthMm, heightMm: grid.paperHeightMm, label: 'Hoja completa' }
  }
  if ('paperFormat' in configuration) {
    const size = getMenuPdfSize(configuration as MenuExportConfiguration)
    return { widthMm: size.pdfWidthMm, heightMm: size.pdfHeightMm, label: configuration.composition === 'PAGINATED' ? 'Contenido paginado' : 'Una página' }
  }
  const profile = getSocialProfile((configuration as SocialExportConfiguration).socialProfileId)
  return { widthMm: profile.widthPx, heightMm: profile.heightPx, label: `${formatPixels(profile.widthPx)} × ${formatPixels(profile.heightPx)}` }
}

function createFallbackConfiguration(design: Design): DesignExportConfiguration {
  if (design.categorySlug === 'etiquetas') return { target: 'PRINT_PDF', composition: 'SINGLE_PAGE', templateId: 'AUTO_A4', labelWidthMm: 30, labelHeightMm: 30, shape: 'SQUARE', quantity: 1, bleedMm: 2, safeZoneMm: 2 }
  return { target: 'PRINT_PDF', composition: 'SINGLE_PAGE', paperFormat: 'A4', orientation: 'PORTRAIT', bleedMm: 3, safeZoneMm: 3 }
}
