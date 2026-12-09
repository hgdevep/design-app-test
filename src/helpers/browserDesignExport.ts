import html2canvas from 'html2canvas'
import { zip } from 'fflate'
import type { Design } from '../data/entities/Design.ts'
import type { DesignExportConfiguration } from '../data/entities/DesignExport.ts'
import type { Item } from '../data/entities/Item.ts'
import { buildExportDocument, buildExportPages, selectExportPages, getExportRenderBlocker } from './designExportDocument.ts'
import type { PublicDesignBranding } from '../data/repositories/DesignRepository.ts'

/** Does not claim that closing/cancelling a print dialog means a PDF was saved. */
export async function exportDesignInBrowser(design: Design, products: Item[], configuration: DesignExportConfiguration, branding: PublicDesignBranding): Promise<'PRINT_DIALOG' | 'DOWNLOADED'> {
  const blocker = getExportRenderBlocker(design, configuration)
  if (blocker) throw new Error(blocker)
  if (configuration.target === 'PRINT_PDF') {
    const html = buildExportDocument(design, products, configuration, branding.fonts, branding.typography, branding)
    const popup = window.open('', '_blank')
    if (!popup) throw new Error('Permite las ventanas emergentes para abrir la impresión.')
    popup.opener = null
    popup.document.open()
    popup.document.write(html)
    popup.document.close()
    popup.document.title = `${design.name} - PDF`
    try {
      await withTimeout(ready(popup.document))
      popup.focus()
      popup.print()
    } catch (error) {
      popup.close()
      throw error
    }
    return 'PRINT_DIALOG'
  }
  const pages = selectExportPages(buildExportPages(design, products, configuration, branding.fonts, branding.typography, branding), configuration)
  if (pages.reduce((sum, page) => sum + page.width * page.height, 0) > 128_000_000) {
    throw new Error('La selección es demasiado grande para exportarla en este dispositivo. Descarga menos páginas o reduce el tamaño.')
  }
  const files: Record<string, Uint8Array> = {}
  const name = Array.from(design.name).map((character) => character.charCodeAt(0) < 32 || '/\\'.includes(character) ? '_' : character).join('').replace(/^\.+/, '') || 'diseno'
  let bytes = 0
  let single: Blob | null = null
  for (const page of pages) {
    const blob = await rasterize(page.html, page, configuration.imageFormat)
    bytes += blob.size
    if (bytes > 256_000_000) throw new Error('La descarga supera el límite de memoria. Selecciona menos páginas.')
    if (pages.length === 1) single = blob
    else files[`${name}-${String(page.index + 1).padStart(2, '0')}.${configuration.imageFormat.toLowerCase()}`] = new Uint8Array(await blob.arrayBuffer())
  }
  const blob = single ?? await new Promise<Blob>((resolve, reject) => zip(files, { level: 0 }, (error, data) => {
    if (error) reject(error)
    else resolve(new Blob([new Uint8Array(data).buffer], { type: 'application/zip' }))
  }))
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${name}${single && pages.length === 1 && configuration.composition === 'PAGINATED' ? `-${String(pages[0].index + 1).padStart(2, '0')}` : ''}.${single ? configuration.imageFormat.toLowerCase() : 'zip'}`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'DOWNLOADED'
}

async function rasterize(html: string, size: { width: number; height: number }, format: DesignExportConfiguration['imageFormat']): Promise<Blob> {
  const frame = document.createElement('iframe')
  frame.style.cssText = `position:fixed;left:-100000px;top:0;width:${size.width}px;height:${size.height}px;border:0;`
  frame.title = 'Preparando exportación'
  frame.setAttribute('aria-hidden', 'true')
  // This document is generated solely by the safe, script-free JSON renderer.
  frame.srcdoc = html
  const loaded = new Promise<void>((resolve, reject) => {
    frame.onload = () => resolve()
    frame.onerror = () => reject(new Error('No se pudo abrir el lienzo de exportación.'))
  })
  document.body.append(frame)
  try {
    await withTimeout(loaded)
    const doc = frame.contentDocument!
    await withTimeout(ready(doc))
    await inlineSvgImages(doc)
    const canvas = await html2canvas(doc.body, {
      width: size.width, height: size.height, windowWidth: size.width, windowHeight: size.height,
      scale: 1, backgroundColor: '#ffffff', useCORS: true, logging: false,
    })
    const mime = format === 'JPG' ? 'image/jpeg' : format === 'WEBP' ? 'image/webp' : 'image/png'
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('No se pudo generar la imagen.')), mime, 0.95))
    if (blob.type !== mime) throw new Error('Tu navegador no soporta el tipo de imagen seleccionado. Prueba PNG.')
    return blob
  } finally { frame.remove() }
}

async function ready(doc: Document) {
  if (doc.readyState !== 'complete') {
    await new Promise<void>((resolve) => doc.defaultView!.addEventListener('load', () => resolve(), { once: true }))
  }
  await doc.fonts.ready
  await Promise.all(Array.from(doc.images).map((image) => image.decode()))
  // SVG image resources do not appear in document.images.
  await Promise.all(Array.from(doc.querySelectorAll('svg image')).map((element) => new Promise<void>((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => resolve()
    image.onerror = () => reject(new Error('No se pudo cargar una imagen del diseño (URL o permisos CORS).'))
    image.src = element.getAttribute('href') ?? ''
  })))
}

/** An SVG drawn into canvas cannot depend on external nested image requests. */
async function inlineSvgImages(doc: Document) {
  const cache = new Map<string, Promise<string>>()
  for (const element of doc.querySelectorAll('svg image')) {
    const source = element.getAttribute('href') ?? ''
    if (!source || source.startsWith('data:image/')) continue
    let pending = cache.get(source)
    if (!pending) {
      pending = (async () => {
        const response = await fetch(new URL(source, window.location.href), { credentials: 'omit', signal: AbortSignal.timeout(20000) })
        if (!response.ok) throw new Error('No se pudo descargar una imagen del diseño.')
        const blob = await response.blob()
        if (!blob.type.startsWith('image/')) throw new Error('Un recurso del diseño no es una imagen válida.')
        return new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result))
          reader.onerror = () => reject(new Error('No se pudo preparar una imagen del diseño.'))
          reader.readAsDataURL(blob)
        })
      })()
      cache.set(source, pending)
    }
    element.setAttribute('href', await pending)
  }
}

async function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('La carga tardó demasiado. Revisa las fuentes, imágenes y tu conexión.')), 30000)
      }),
    ])
  } finally { clearTimeout(timer) }
}
