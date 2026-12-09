import { useEffect, useRef, useState } from 'react'
import type { ExportPage } from '@/helpers/designExportDocument'

/** Same rendered HTML as the downloaded page, just scaled for inspection. */
export function ExportPagePreview({ page, isPrint, title }: { page: ExportPage; isPrint: boolean; title: string }) {
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const factor = isPrint ? 96 / 25.4 : 1
  const nativeWidth = page.width * factor, nativeHeight = page.height * factor
  useEffect(() => {
    if (!host.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(host.current)
    return () => observer.disconnect()
  }, [])
  return <div ref={host} className="relative mx-auto w-full max-w-[620px] overflow-hidden bg-paper" style={{ aspectRatio: `${nativeWidth}/${nativeHeight}` }}>
    {width > 0 && <iframe title={title} sandbox="" loading="lazy" tabIndex={-1} srcDoc={page.html} className="pointer-events-none absolute left-0 top-0 border-0" style={{ width: nativeWidth, height: nativeHeight, transform: `scale(${width / nativeWidth})`, transformOrigin: 'top left' }} />}
  </div>
}
