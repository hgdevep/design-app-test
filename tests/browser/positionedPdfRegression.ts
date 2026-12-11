import type { Design } from '../../src/data/entities/Design'
import type { Item } from '../../src/data/entities/Item'
import type { TemplateExportConfiguration } from '../../src/data/entities/TemplateExportConfiguration'
import { createPrintConfiguration } from '../../src/helpers/templateExportConfiguration'
import { createExportConfiguration } from '../../src/helpers/designExport'
import { buildDesignDocument } from '../../src/helpers/designDocument'
import { buildExportPages } from '../../src/helpers/designExportDocument'
import { buildDirectPdf, getPdfRasterSize } from '../../src/helpers/directPdfExport'
import { positionedPrintDocument, positionedPrintPagination, positionedPrintProducts } from '../fixtures/positionedPrint.mjs'

const source = structuredClone(positionedPrintDocument)
// An isolated color makes the banner's position measurable in the actual JPEG
// embedded in the PDF, not just in a separate SVG/HTML screenshot.
source.layers[4].children[0].children[0].fill = '#2345ed'
const config: TemplateExportConfiguration = {
  version: 1, print: {
    ...createPrintConfiguration(), layouts: ['PAGINATED'], rasterDpi: 300,
    sizes: { presets: [{ id: 'LETTER', name: 'Carta', width: 215.9, height: 279.4 }], allowCustom: false, min: 1, max: 1000 },
  }, image: null, social: { story: false, post: false }, pagination: positionedPrintPagination,
}
const design = {
  id: 'positioned-pdf', name: 'Menú local', document: source, hasInventory: true, inventoryType: 'PRODUCTS',
  categoryId: 'fixture', publishedTemplateExportConfiguration: config,
} as Design
const products = positionedPrintProducts as Item[]
const branding = { useBusinessBranding: true, colors: [], fonts: [], typography: {}, businessName: 'Local', logoUrl: null }
const fixture = document.getElementById('fixture')!
const checks: string[] = []
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
async function frame(html: string, visible: boolean) {
  const iframe = document.createElement('iframe')
  iframe.title = visible ? 'Diseño organizado en móvil' : 'Vista previa exacta de exportación'
  iframe.style.cssText = visible ? 'width:375px;height:800px' : 'position:absolute;left:-10000px;width:816px;height:1056px'
  const loaded = new Promise<void>((resolve) => { iframe.onload = () => resolve() })
  iframe.srcdoc = html
  fixture.append(iframe)
  await loaded
  await iframe.contentDocument!.fonts.ready
  return iframe
}
function bannerPosition(doc: Document, mobile = false) {
  const root = doc.querySelector<SVGSVGElement>(mobile ? '.design-artwork-mobile svg' : '.export-piece svg')!
  const category = [...root.querySelectorAll('text')].find((node) => node.textContent === 'HAMBURGUESAS')!
  const banner = category.parentElement!.parentElement!.querySelector('rect,polygon')!
  const bounds = root.getBoundingClientRect(), box = banner.getBoundingClientRect()
  return { y: (box.top - bounds.top) / bounds.width, x: (box.left - bounds.left) / bounds.width }
}
async function firstPdfImage(pdf: Blob) {
  const bytes = new Uint8Array(await pdf.arrayBuffer())
  let start = -1, end = -1
  for (let i = 0; i < bytes.length - 2; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) { start = i; break }
  }
  for (let i = start + 3; start >= 0 && i < bytes.length - 1; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) { end = i + 2; break }
  }
  if (start < 0 || end < 0) throw new Error('No se encontró la imagen JPEG de la primera hoja')
  return createImageBitmap(new Blob([bytes.slice(start, end)], { type: 'image/jpeg' }))
}
function firstBlueRow(canvas: HTMLCanvasElement) {
  const { width, height } = canvas
  const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
  for (let y = 0; y < height; y++) {
    let count = 0
    for (let x = 0; x < width; x++) {
      const index = (y * width + x) * 4
      if (pixels[index + 2] > 180 && pixels[index + 2] > pixels[index] * 2 && pixels[index + 2] > pixels[index + 1] * 1.8) count++
    }
    if (count > width / 20) return y
  }
  throw new Error('No se encontró el banner azul en el PDF real')
}
async function run() {
  const original = JSON.stringify({ design, products })
  const editor = await frame(buildDesignDocument(design, { ...branding, products, mobileTypography: true }), true)
  const editorBanner = bannerPosition(editor.contentDocument!, true)
  const size = getPdfRasterSize(215.9, 279.4, 300)
  for (const printTextLayout of ['COMPACT', 'ORIGINAL'] as const) {
    const selection = { ...createExportConfiguration(config, 'PRINT_PDF'), printTextLayout }
    const pages = buildExportPages(design, products, selection, [], undefined, branding)
    const preview = await frame(pages[0].html, false)
    try {
      const previewBanner = bannerPosition(preview.contentDocument!)
      const anchorError = Math.abs(editorBanner.y - previewBanner.y) * size.width
      check(anchorError < 1, `${printTextLayout}: Hamburguesas conserva el anclaje vertical del editor en la preview (error ${anchorError.toFixed(3)} px a 300 ppp)`)
      const pdf = await buildDirectPdf(pages, 300, 'Posiciones guardadas')
      const data = new TextDecoder('latin1').decode(await pdf.arrayBuffer())
      const mediaBoxes = [...data.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)]
      check(mediaBoxes.length === pages.length && mediaBoxes.every((box) =>
        Math.abs(Number(box[1]) - 612) < 0.01 && Math.abs(Number(box[2]) - 792) < 0.01), `${printTextLayout}: el PDF real conserva el papel Carta y todas las hojas`)
      const image = await firstPdfImage(pdf)
      check(image.width === size.width && image.height === size.height, `${printTextLayout}: la imagen del PDF mantiene 300 ppp`)
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      canvas.getContext('2d')!.drawImage(image, 0, 0)
      image.close()
      const actualY = firstBlueRow(canvas), expectedY = previewBanner.y * size.width
      check(Math.abs(actualY - expectedY) <= 2, `${printTextLayout}: el banner en el PDF coincide con editor/preview (error ${Math.abs(actualY - expectedY).toFixed(2)} px a 300 ppp)`)
      if (printTextLayout === 'ORIGINAL') {
        canvas.setAttribute('aria-label', 'Primera hoja del PDF real a 300 ppp')
        fixture.append(canvas)
      } else { canvas.width = 0; canvas.height = 0 }
    } finally { preview.remove() }
  }
  check(JSON.stringify({ design, products }) === original, 'La exportación no modifica el diseño guardado ni el inventario')
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  const result = document.getElementById('results')!
  result.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  result.dataset.passed = 'false'
})
