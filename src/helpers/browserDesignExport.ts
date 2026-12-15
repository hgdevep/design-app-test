import html2canvas from 'html2canvas'
import type { Design } from '../data/entities/Design.ts'
import type { DesignExportConfiguration } from '../data/entities/DesignExport.ts'
import type { Item } from '../data/entities/Item.ts'
import { buildExportPages, selectExportPages, getExportOutputPages, getExportRenderBlocker } from './designExportDocument.ts'
import type { PublicDesignBranding } from '../data/repositories/DesignRepository.ts'
import { flatPrintFileSuffix, getExportCapabilities } from './designExport.ts'
import { withExportDocument } from './browserExportResources.ts'
import { downloadExportBlob } from './imageExportDelivery.ts'
import { ExportFontResources } from './browserExportFonts.ts'

export type BrowserDesignExportResult = 'DOWNLOADED' | { type: 'IMAGES_READY'; files: File[] }

export async function exportDesignInBrowser(design: Design, products: Item[], configuration: DesignExportConfiguration, branding: PublicDesignBranding, options: { signal?: AbortSignal; onProgress?: (label: string) => void } = {}): Promise<BrowserDesignExportResult> {
  options.signal?.throwIfAborted()
  const blocker = getExportRenderBlocker(design, configuration)
  if (blocker) throw new Error(blocker)
  const name = Array.from(design.name).map((character) => character.charCodeAt(0) < 32 || '/\\'.includes(character) ? '_' : character).join('').replace(/^\.+/, '') || 'diseno'
  if (configuration.target === 'PRINT_PDF') {
    const pages = getExportOutputPages(buildExportPages(design, products, configuration, branding.fonts, branding.typography, branding), configuration)
    const { buildDirectPdf } = await import('./directPdfExport.ts')
    const blob = await buildDirectPdf(pages, getExportCapabilities(design)!.print!.rasterDpi, design.name, options)
    options.signal?.throwIfAborted()
    downloadExportBlob(blob, `${name}${flatPrintFileSuffix(configuration, getExportCapabilities(design)!)}.pdf`)
    return 'DOWNLOADED'
  }
  const pages = selectExportPages(buildExportPages(design, products, configuration, branding.fonts, branding.typography, branding), configuration)
  if (pages.reduce((sum, page) => sum + page.width * page.height, 0) > 128_000_000) {
    throw new Error('La selección es demasiado grande para exportarla en este dispositivo. Descarga menos páginas o reduce el tamaño.')
  }
  const files: File[] = []
  let bytes = 0
  const fonts = new ExportFontResources(options.signal)
  try {
    options.onProgress?.('Preparando fuentes de la exportación')
    await fonts.prepare(pages)
    for (const [position, page] of pages.entries()) {
      options.signal?.throwIfAborted()
      options.onProgress?.(`Preparando imagen ${position + 1} de ${pages.length}`)
      const blob = await rasterize(page.html, page, configuration.imageFormat, fonts, options.signal)
      options.signal?.throwIfAborted()
      bytes += blob.size
      if (bytes > 64_000_000) throw new Error('Las imágenes superan el límite de memoria. Selecciona menos páginas.')
      const suffix = configuration.composition === 'PAGINATED' ? `-${String(page.index + 1).padStart(2, '0')}` : ''
      files.push(new File([blob], `${name}${suffix}.${configuration.imageFormat.toLowerCase()}`, { type: blob.type }))
    }
    options.signal?.throwIfAborted()
    return { type: 'IMAGES_READY', files }
  } finally { fonts.dispose() }
}

async function rasterize(html: string, size: { width: number; height: number }, format: DesignExportConfiguration['imageFormat'], fonts: ExportFontResources, signal?: AbortSignal): Promise<Blob> {
  return withExportDocument(html, size, async (doc) => {
    const css = fonts.embed(doc)
    // html2canvas serializes SVG as an image. Document-level Google CSS is not
    // available inside that image: every SVG must carry its own frozen fonts.
    for (const svg of doc.querySelectorAll('svg')) {
      const style = doc.createElementNS('http://www.w3.org/2000/svg', 'style')
      style.textContent = css
      svg.prepend(style)
    }
    const canvas = await html2canvas(doc.body, {
      width: size.width, height: size.height, windowWidth: size.width, windowHeight: size.height,
      scale: 1, backgroundColor: '#ffffff', useCORS: true, logging: false,
    })
    try {
      signal?.throwIfAborted()
      const mime = format === 'JPG' ? 'image/jpeg' : format === 'WEBP' ? 'image/webp' : 'image/png'
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('No se pudo generar la imagen.')), mime, 0.95))
      if (blob.type !== mime) throw new Error('Tu navegador no soporta el tipo de imagen seleccionado. Prueba PNG.')
      return blob
    } finally { canvas.width = 0; canvas.height = 0 }
  }, { skipFontLoading: true, signal })
}
