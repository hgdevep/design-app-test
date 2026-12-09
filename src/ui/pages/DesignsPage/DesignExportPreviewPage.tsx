import { ArrowLeft2 } from 'reicon-react'
import type { Design } from '@/data/entities/Design'
import type { DesignExportConfiguration } from '@/data/entities/DesignExport'
import type { Item } from '@/data/entities/Item'
import type { PublicDesignBranding } from '@/data/repositories/DesignRepository'
import { getExportCapabilities, validateExportConfiguration } from '@/helpers/designExport'
import { getExportOutputPages } from '@/helpers/designExportDocument'
import { ExportSummary } from './DesignExportPage'
import { ExportPagePreview } from './ExportPagePreview'
import { useExportPages } from '@/ui/hooks/useExportPages'

export function DesignExportPreviewPage({ design, products, branding, configuration, onBack, isLoadingConfiguration = false, configurationError, onRetryConfiguration }: {
  design: Design; products: Item[]; branding: PublicDesignBranding; configuration: DesignExportConfiguration | null; onBack: () => void
  isLoadingConfiguration?: boolean; configurationError?: Error | null; onRetryConfiguration?: () => void
}) {
  const capabilities = getExportCapabilities(design)
  const valid = Boolean(configuration && capabilities && validateExportConfiguration(configuration, capabilities))
  const composition = useExportPages(design, products, configuration, branding, valid && !isLoadingConfiguration && !configurationError)
  let selectedPages = composition.pages
  let error = composition.error
  if (configuration && selectedPages.length) {
    try { selectedPages = getExportOutputPages(selectedPages, configuration) }
    catch (cause) { error = cause instanceof Error ? cause.message : 'Selección de páginas inválida.' }
  }
  return <main className="min-h-screen bg-paper px-4 py-5 text-ink sm:px-8">
    <div className="mx-auto max-w-5xl">
      <header className="flex items-center gap-4"><button type="button" className="rounded-xl border border-border p-3" onClick={onBack} aria-label="Volver a configurar"><ArrowLeft2 size={18} aria-hidden /></button><h1 className="font-display text-2xl font-bold">Vista previa</h1></header>
      {isLoadingConfiguration ? <PreviewLoadingSkeleton /> : configurationError ? <section role="alert" className="mt-8 text-sm"><p>{configurationError.message}</p>{onRetryConfiguration && <button type="button" className="mt-3 rounded-xl border border-border p-3" onClick={onRetryConfiguration}>Reintentar consulta</button>}</section> : error || !selectedPages.length ? <p role="status" className="mt-8 text-sm">{error ?? 'La configuración ya no está disponible o no es válida. Vuelve a configurar la salida.'}</p> : <>
        {selectedPages.map((page) => <section key={page.index} className="mt-6">
          {configuration?.composition === 'PAGINATED' && <h2 className="mb-3 text-sm font-semibold">{page.sourcePageIndices ? `Hoja ${page.index + 1} de ${selectedPages.length} · ${page.sourcePageIndices.length === 1 ? 'Página' : 'Páginas'} ${page.sourcePageIndices.map((index) => index + 1).join(', ')}` : `Página ${page.index + 1} de ${composition.pages.length}`}</h2>}
          <div className="rounded-2xl bg-neutral p-4 sm:p-8"><ExportPagePreview page={page} isPrint={configuration?.target === 'PRINT_PDF'} title={`Exportación de ${design.name} · ${page.sourcePageIndices ? 'hoja' : 'página'} ${page.index + 1}`} /></div>
        </section>)}
        <ExportSummary configuration={configuration!} capabilities={capabilities!} pageCount={configuration?.pages?.length ?? composition.pages.length} />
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
