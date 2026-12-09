import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft2 } from 'reicon-react'
import type { Design } from '@/data/entities/Design'
import type { DesignExportConfiguration } from '@/data/entities/DesignExport'
import type { Item } from '@/data/entities/Item'
import type { PublicDesignBranding } from '@/data/repositories/DesignRepository'
import { getExportCapabilities, getExportDimensions, getExportGrid, validateExportConfiguration } from '@/helpers/designExport'
import { buildExportDocument } from '@/helpers/designExportDocument'
import { ExportSummary } from './DesignExportPage'

export function DesignExportPreviewPage({ design, products, branding, configuration, onBack, isLoadingConfiguration = false, configurationError, onRetryConfiguration }: {
  design: Design; products: Item[]; branding: PublicDesignBranding; configuration: DesignExportConfiguration | null; onBack: () => void
  isLoadingConfiguration?: boolean; configurationError?: Error | null; onRetryConfiguration?: () => void
}) {
  const capabilities = getExportCapabilities(design)
  const valid = Boolean(configuration && capabilities && validateExportConfiguration(configuration, capabilities))
  const html = useMemo(() => {
    if (!valid || !configuration) return ''
    try { return buildExportDocument(design, products, configuration, branding.fonts, branding.typography, branding) }
    catch { return '' }
  }, [valid, design, products, configuration, branding])
  const container = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(320)
  useEffect(() => {
    if (!container.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(container.current)
    return () => observer.disconnect()
  }, [html])
  const size = configuration ? getExportDimensions(configuration) : { width: 1, height: 1 }
  const print = configuration?.target === 'PRINT_PDF' ? capabilities?.print : null
  const padding = print ? print.bleedMm + (configuration?.cropMarks ? 5 : 0) : 0
  const grid = configuration && capabilities ? getExportGrid(configuration, capabilities) : null
  const repeated = configuration?.target === 'PRINT_PDF' && configuration.composition === 'REPEATED_GRID'
  const ratio = print ? 96 / 25.4 : 1
  const nativeWidth = (repeated ? grid!.width : size.width + 2 * padding) * ratio
  const nativeHeight = (repeated ? grid!.height : size.height + 2 * padding) * ratio
  return <main className="min-h-screen bg-paper px-4 py-5 text-ink sm:px-8">
    <div className="mx-auto max-w-5xl">
      <header className="flex items-center gap-4"><button type="button" className="rounded-xl border border-border p-3" onClick={onBack} aria-label="Volver a configurar"><ArrowLeft2 size={18} aria-hidden /></button><h1 className="font-display text-2xl font-bold">Vista previa</h1></header>
      {isLoadingConfiguration ? <PreviewLoadingSkeleton /> : configurationError ? <section role="alert" className="mt-8 text-sm"><p>{configurationError.message}</p>{onRetryConfiguration && <button type="button" className="mt-3 rounded-xl border border-border p-3" onClick={onRetryConfiguration}>Reintentar consulta</button>}</section> : !html ? <p role="status" className="mt-8 text-sm">La configuración ya no está disponible o no es válida. Vuelve a configurar la salida.</p> : <>
        <p className="mt-6 text-sm text-muted">Composición compartida con la exportación. El arte se ajusta completo, sin deformarlo. Las zonas sin arte de sangrado no son sangrado válido.</p>
        <div className="mt-6 rounded-2xl bg-neutral p-4 sm:p-8">
          <div ref={container} className="relative mx-auto w-full max-w-[620px] overflow-hidden bg-paper" style={{ aspectRatio: `${nativeWidth}/${nativeHeight}` }}>
            <iframe title={`Exportación de ${design.name}`} sandbox="" srcDoc={html} className="absolute left-0 top-0 border-0" style={{ width: nativeWidth, height: nativeHeight, transform: `scale(${width / nativeWidth})`, transformOrigin: 'top left' }} />
          </div>
        </div>
        <ExportSummary configuration={configuration!} capabilities={capabilities!} />
      </>}
    </div>
  </main>
}

function PreviewLoadingSkeleton() {
  return <section className="mt-8 grid gap-6" aria-busy="true" aria-label="Cargando vista previa">
    <div className="h-4 w-72 max-w-full animate-pulse rounded bg-neutral" />
    <div className="mx-auto aspect-[4/3] w-full max-w-[620px] animate-pulse rounded-2xl bg-neutral" />
    <div className="h-24 w-full animate-pulse rounded-2xl bg-neutral" />
  </section>
}
