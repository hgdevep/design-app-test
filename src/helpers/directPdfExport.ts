import { jsPDF } from 'jspdf'
import type { ExportPage } from './designExportDocument.ts'
import { PdfFontResources } from './browserPdfFonts.ts'
import { withExportDocument, withExportTimeout } from './browserExportResources.ts'
import { collectPdfPrintVectors, type PdfPrintVector } from './pdfPrintVectors.ts'
import { preflightFlatPrint } from './flatPrintPreflight.ts'
import { mmToPt } from './flatPrintGeometry.ts'
import { prepareFlatPrintLayout } from './flatPrintLayout.ts'

const svgNamespace = 'http://www.w3.org/2000/svg'
// Tabloid/A3 at 300 dpi, including exterior crop marks, must fit without lowering DPI.
// Keep the edge limit and total-export budget independent of this per-sheet budget.
const maxSheetPixels = 20_000_000
let pdfInProgress = false

export function getPdfRasterSize(widthMm: number, heightMm: number, dpi: number) {
  if (![widthMm, heightMm, dpi].every((value) => Number.isFinite(value) && value > 0)) throw new Error('Medidas de PDF inválidas.')
  const width = Math.ceil(widthMm / 25.4 * dpi), height = Math.ceil(heightMm / 25.4 * dpi)
  if (width > 8192 || height > 8192 || width * height > maxSheetPixels) {
    throw new Error(`Esta hoja requiere ${width} × ${height} píxeles a ${dpi} ppp y supera el límite de resolución de la app (20 megapíxeles por hoja y 8192 píxeles por lado). Reduce el tamaño o los ppp de la plantilla.`)
  }
  return { width, height }
}

/** Physical pages, not a print job: neither Android paper defaults nor devicePixelRatio participate. */
export async function buildDirectPdf(pages: ExportPage[], dpi: number, title: string, options: { signal?: AbortSignal; onProgress?: (label: string) => void } = {}): Promise<Blob> {
  if (pdfInProgress) throw new Error('Ya hay un PDF en preparación. Espera o cancela la exportación anterior.')
  if (!pages.length || pages.length > 100) throw new Error('Selecciona entre 1 y 100 hojas para el PDF.')
  // Preflight all sheets before allocating canvases or downloading resources.
  const sizes = pages.map((page) => getPdfRasterSize(page.width, page.height, dpi))
  if (sizes.reduce((sum, size) => sum + size.width * size.height, 0) > 128_000_000) throw new Error('El PDF supera el límite total de resolución. Selecciona menos páginas.')
  const controller = new AbortController()
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120000), ...(options.signal ? [options.signal] : [])])
  signal.throwIfAborted()
  const fonts = new PdfFontResources(signal)
  let pdf: jsPDF | undefined
  let bytes = 0
  pdfInProgress = true
  try {
    options.onProgress?.('Preparando fuentes del PDF')
    await fonts.prepare(pages)
    for (const [index, page] of pages.entries()) {
      signal.throwIfAborted()
      options.onProgress?.(`Generando hoja ${index + 1} de ${pages.length}`)
      // Yield between pages so Cancel can be handled even on low-memory phones.
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
      signal.throwIfAborted()
      const orientation = page.width > page.height ? 'landscape' : 'portrait'
      if (!pdf) {
        pdf = new jsPDF({ unit: 'mm', format: [page.width, page.height], orientation, compress: true, precision: 8 })
        pdf.setProperties({ title, creator: 'DesignApp' })
        pdf.setDisplayMode('fullwidth', 'continuous')
      } else pdf.addPage([page.width, page.height], orientation)
      applyPdfPrintBoxes(pdf, page)
      const { image, vectors } = await rasterizePdfSheet(page, sizes[index], fonts, signal)
      bytes += image.byteLength
      if (bytes > 64_000_000) throw new Error('El PDF supera el límite de memoria. Selecciona menos páginas.')
      signal.throwIfAborted()
      // JPEG avoids jsPDF's full RGBA PNG decode/copies (tens of MB per A4).
      pdf.addImage(image, 'JPEG', 0, 0, page.width, page.height)
      drawPrintVectors(pdf, vectors)
    }
    signal.throwIfAborted()
    const blob = pdf!.output('blob')
    if (blob.size > 64_000_000) throw new Error('El PDF supera el límite de descarga. Selecciona menos páginas.')
    return blob
  } catch (error) {
    if (signal.aborted && signal.reason?.name === 'TimeoutError') throw new Error('La exportación superó el tiempo máximo de 2 minutos. Selecciona menos páginas o revisa tu conexión.')
    throw error
  } finally { controller.abort(); fonts.dispose(); pdf = undefined; pdfInProgress = false }
}

async function rasterizePdfSheet(page: ExportPage, pixels: { width: number; height: number }, fonts: PdfFontResources, signal: AbortSignal): Promise<{ image: Uint8Array; vectors: PdfPrintVector[] }> {
  const viewport = { width: page.width / 25.4 * 96, height: page.height / 25.4 * 96 }
  return withExportDocument(page.html, viewport, async (doc) => {
    const css = fonts.embed(doc)
    await prepareFlatPrintLayout(doc, css, signal)
    preflightFlatPrint(doc)
    const vectors = page.vectorPrint ? collectPdfPrintVectors(doc) : []
    const svg = composeSheetSvg(doc, viewport)
    // Keep QR modules and technical marks vector-sharp, not JPEG-compressed.
    if (page.vectorPrint) svg.querySelectorAll('[data-qr-code], [data-print-mark], [data-print-contour]').forEach((node) => node.remove())
    const style = doc.createElementNS(svgNamespace, 'style')
    style.textContent = css
    svg.prepend(style)
    svg.setAttribute('width', String(pixels.width))
    svg.setAttribute('height', String(pixels.height))
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }))
    const canvas = document.createElement('canvas')
    const image = new Image()
    try {
      image.src = url
      await withExportTimeout(image.decode(), signal)
      signal.throwIfAborted()
      canvas.width = pixels.width
      canvas.height = pixels.height
      const context = canvas.getContext('2d')
      if (!context) throw new Error('No se pudo preparar la hoja del PDF.')
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, pixels.width, pixels.height)
      context.drawImage(image, 0, 0, pixels.width, pixels.height)
      const blob = await withExportTimeout(new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('No se pudo generar la hoja del PDF.')), 'image/jpeg', 0.98)), signal)
      signal.throwIfAborted()
      if (blob.type !== 'image/jpeg') throw new Error('Este navegador no permite generar el PDF con memoria reducida.')
      return { image: new Uint8Array(await blob.arrayBuffer()), vectors }
    } finally {
      canvas.width = 0; canvas.height = 0
      image.src = ''
      URL.revokeObjectURL(url)
    }
  }, { skipFontLoading: true, signal })
}

/** jsPDF page contexts store PDF boxes in points, in bottom-left coordinates. */
export function applyPdfPrintBoxes(pdf: jsPDF, page: ExportPage) {
  if (!page.printBoxes) return
  const box = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => ({
    bottomLeftX: mmToPt(x), bottomLeftY: mmToPt(page.height - y - height),
    topRightX: mmToPt(x + width), topRightY: mmToPt(page.height - y),
  })
  const context = pdf.getCurrentPageInfo().pageContext as Record<string, unknown>
  context.cropBox = box({ x: 0, y: 0, width: page.width, height: page.height })
  context.bleedBox = box(page.printBoxes.bleed)
  context.trimBox = box(page.printBoxes.trim)
}

function drawPrintVectors(pdf: jsPDF, vectors: PdfPrintVector[]) {
  for (const vector of vectors) {
    if (vector.kind === 'contour') {
      pdf.setDrawColor(vector.stroke); pdf.setLineWidth(vector.width); pdf.setLineDashPattern([1, 1], 0)
      pdf.path(vector.path); pdf.stroke()
    } else if (vector.kind === 'line') {
      const [start, ...rest] = vector.points
      pdf.setDrawColor(vector.stroke); pdf.setLineWidth(vector.width); pdf.setLineDashPattern(vector.dashed ? [1, 1] : [], 0)
      pdf.line(start.x, start.y, rest[0].x, rest[0].y)
    } else {
      const [start, ...rest] = vector.points
      pdf.setFillColor(vector.fill)
      pdf.moveTo(start.x, start.y)
      for (const point of rest) pdf.lineTo(point.x, point.y)
      pdf.close(); pdf.fill()
    }
  }
  pdf.setLineDashPattern([], 0)
}

/** Reuse the preview's resolved geometry and SVG, including N-up, repeated cells and crop marks.
 * No HTML screenshot, reflow, device typography, or rescaling a low-resolution SVG bitmap.
 */
function composeSheetSvg(doc: Document, size: { width: number; height: number }): SVGSVGElement {
  const root = doc.createElementNS(svgNamespace, 'svg')
  root.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`)
  const background = doc.createElementNS(svgNamespace, 'rect')
  background.setAttribute('width', '100%'); background.setAttribute('height', '100%'); background.setAttribute('fill', 'white')
  root.append(background)
  const sheet = doc.querySelector('.export-sheet, .export-page')
  if (!sheet) throw new Error('No se pudo leer la composición de la hoja.')
  const origin = sheet.getBoundingClientRect()
  let pieces = 0
  for (const element of doc.querySelectorAll<HTMLElement | SVGSVGElement>('.export-piece, .export-marks')) {
    const marks = element.classList.contains('export-marks')
    const source = marks ? element : element.querySelector('svg')
    if (!source) throw new Error('Una pieza del diseño no tiene arte SVG.')
    const rect = element.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) throw new Error('Una pieza del diseño tiene medidas inválidas.')
    const copy = source.cloneNode(true) as SVGSVGElement
    copy.setAttribute('x', String(rect.left - origin.left)); copy.setAttribute('y', String(rect.top - origin.top))
    copy.setAttribute('width', String(rect.width)); copy.setAttribute('height', String(rect.height))
    copy.setAttribute('style', `overflow:${marks ? 'visible' : 'hidden'}`)
    if (marks) { root.append(copy); continue }
    const group = doc.createElementNS(svgNamespace, 'g')
    const clip = doc.createElementNS(svgNamespace, 'clipPath')
    clip.id = `pdf-piece-clip-${pieces++}`
    const boundary = doc.createElementNS(svgNamespace, 'rect')
    for (const attr of ['x', 'y', 'width', 'height']) boundary.setAttribute(attr, copy.getAttribute(attr)!)
    const radius = doc.defaultView!.getComputedStyle(element).borderTopLeftRadius
    const fraction = parseFloat(radius) || 0
    boundary.setAttribute('rx', String(radius.includes('%') ? rect.width * fraction / 100 : fraction))
    boundary.setAttribute('ry', String(radius.includes('%') ? rect.height * fraction / 100 : fraction))
    clip.append(boundary); root.append(clip)
    group.setAttribute('clip-path', `url(#${clip.id})`)
    group.append(copy); root.append(group)
  }
  if (!pieces) throw new Error('La hoja del PDF no contiene piezas renderizables.')
  return root
}
