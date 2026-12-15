import { useEffect, useRef, useState } from 'react'
import type { ExportPage } from '@/helpers/designExportDocument'

/** Same fitted artwork and cut border as the downloaded PDF. */
export function ExportPagePreview({ page, isPrint, title }: { page: ExportPage; isPrint: boolean; title: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [prepared, setPrepared] = useState<{ page: ExportPage; html?: string; error?: string } | null>(null)
  const flatPrint = isPrint && page.html.includes('data-flat-face=')
  useEffect(() => {
    if (!flatPrint) return
    const controller = new AbortController()
    void import('@/helpers/flatPrintPreview').then(({ prepareFlatPrintPreview }) => prepareFlatPrintPreview(page, controller.signal))
      .then((html) => { if (!controller.signal.aborted) setPrepared({ page, html }) })
      .catch((error) => { if (!controller.signal.aborted) setPrepared({ page, error: error instanceof Error ? error.message : 'No se pudo preparar la vista previa.' }) })
    return () => controller.abort()
  }, [page, flatPrint])
  const ready = flatPrint && prepared?.page === page ? prepared : null
  const html = flatPrint ? ready?.html : page.html
  const error = ready?.error
  const factor = isPrint ? 96 / 25.4 : 1
  const nativeWidth = page.width * factor, nativeHeight = page.height * factor
  useEffect(() => {
    if (!host.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(host.current)
    return () => observer.disconnect()
  }, [])
  return <div ref={host} className="relative mx-auto w-full max-w-[620px] overflow-hidden bg-paper" style={{ aspectRatio: `${nativeWidth}/${nativeHeight}` }}>
    {error ? <p role="alert" className="p-4 text-sm">{error}</p> : !html ? <div role="status" aria-label="Cargando vista previa" aria-busy="true" className="absolute inset-0 grid animate-pulse content-center justify-items-center gap-4 bg-neutral p-8">
      <div className="aspect-square w-2/5 rounded-2xl bg-border" />
      <div className="h-5 w-3/5 rounded bg-border" />
      <div className="h-4 w-2/5 rounded bg-border" />
    </div> : width > 0 && <iframe title={title} sandbox="" loading="lazy" tabIndex={-1} srcDoc={html} className="pointer-events-none absolute left-0 top-0 border-0" style={{ width: nativeWidth, height: nativeHeight, transform: `scale(${width / nativeWidth})`, transformOrigin: 'top left' }} />}
  </div>
}
