import type { Design } from '../../src/data/entities/Design'
import type { BusinessFont } from '../../src/data/entities/BusinessFont'
import { exportDesignInBrowser } from '../../src/helpers/browserDesignExport'
import { ExportFontResources } from '../../src/helpers/browserExportFonts'
import { buildExportPages } from '../../src/helpers/designExportDocument'
import { createExportConfiguration } from '../../src/helpers/designExport'
import { createImageConfiguration, createTemplateExportConfiguration } from '../../src/helpers/templateExportConfiguration'

const capabilities = { ...createTemplateExportConfiguration(), image: createImageConfiguration() }
capabilities.image.sizes.presets = [{ id: 'TEST', name: 'Prueba', width: 480, height: 640 }]
const font: BusinessFont = { id: 'font', businessId: 'test', name: 'Cormorant Garamond', cssFamily: 'Cormorant Garamond', provider: 'GOOGLE', providerKey: 'Cormorant Garamond', variants: [{ id: 'bold', weight: 700, style: 'normal', format: null, storagePath: null }] }
const subtitleFont: BusinessFont = { ...font, id: 'subtitle', name: 'Jost', cssFamily: 'Jost', providerKey: 'Jost' }
const design = {
  id: 'fixture', name: "Jade's", hasInventory: false, publishedTemplateExportConfiguration: capabilities,
  document: { version: 1, width: 480, height: 640, background: '#FFFFFF', layers: [
    { id: 'title', type: 'text', x: 20, y: 100, width: 400, text: "Jade's", fontSize: 40, lineHeight: 1.2, fontRole: 'title', fontStyle: 'bold' },
    { id: 'subtitle', type: 'text', x: 20, y: 250, width: 400, text: 'Lecturas de tarot', fontSize: 20, lineHeight: 1.2, fontRole: 'subtitle', fontStyle: 'bold' },
  ] },
} as Design
const branding = { fonts: [font, subtitleFont], typography: { titleFontId: 'font', subtitleFontId: 'subtitle', bodyFontId: null }, colors: [], businessName: "Jade's", logoUrl: null }
const checks: string[] = []
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
async function run() {
  const selected = createExportConfiguration(capabilities, 'IMAGE')
  const pages = buildExportPages(design, [], selected, branding.fonts, branding.typography, branding)
  const resources = new ExportFontResources()
  await resources.prepare(pages)
  const parsed = new DOMParser().parseFromString(pages[0].html, 'text/html')
  const css = resources.embed(parsed)
  check(css.includes('data:font/') || css.includes('base64,'), 'Se incrustan los archivos tipográficos, no referencias externas')
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
  await Promise.all([document.fonts.load('700 60px "Cormorant Garamond"', "Jade's"), document.fonts.load('700 30px "Jost"', 'Lecturas de tarot')])
  check(document.fonts.check('700 60px "Cormorant Garamond"', "Jade's") && document.fonts.check('700 30px "Jost"', 'Lecturas de tarot'), 'Cormorant Garamond y Jost se cargan para la comparación')
  const reference = document.createElement('canvas')
  reference.width = 480; reference.height = 640
  const expected = reference.getContext('2d')!
  expected.fillStyle = '#ffffff'; expected.fillRect(0, 0, 480, 640)
  expected.fillStyle = '#111111'; expected.font = '700 60px "Cormorant Garamond"'
  // Exact baseline from the shared SVG renderer, at mobile font size 40 × 1.5.
  expected.fillText("Jade's", 20, 100 + (72 - 60) / 2 + 60 * 0.8)
  expected.font = '700 30px "Jost"'
  expected.fillText('Lecturas de tarot', 20, 250 + (36 - 30) / 2 + 30 * 0.8)
  const result = await exportDesignInBrowser(design, [], selected, branding)
  if (result === 'DOWNLOADED') throw new Error('Expected image files')
  const bitmap = await createImageBitmap(result.files[0])
  const exported = document.createElement('canvas')
  exported.width = bitmap.width; exported.height = bitmap.height
  const actual = exported.getContext('2d')!
  actual.drawImage(bitmap, 0, 0); bitmap.close()
  const left = expected.getImageData(0, 0, 480, 640).data
  const right = actual.getImageData(0, 0, 480, 640).data
  let difference = 0, ink = 0
  for (let i = 0; i < left.length; i += 4) {
    difference += Math.abs(left[i] - right[i])
    ink += 255 - left[i]
  }
  const mismatch = difference / Math.max(1, ink)
  check(mismatch < 0.08, `La imagen rasterizada coincide con los glifos de la fuente real (${(mismatch * 100).toFixed(2)}% de diferencia)`)
  const originalFetch = window.fetch.bind(window)
  let rejected = false
  window.fetch = (input, init) => String(input).includes('fonts.googleapis.com')
    ? Promise.resolve(new Response('Unavailable', { status: 503 })) : originalFetch(input, init)
  try { await exportDesignInBrowser(design, [], selected, branding) }
  catch (error) { rejected = error instanceof Error && error.message.includes('fuente') }
  finally { window.fetch = originalFetch }
  check(rejected, 'Si la fuente no carga se informa el error; no se entrega una imagen con sustitución silenciosa')
  const img = document.createElement('img')
  img.src = URL.createObjectURL(result.files[0])
  img.alt = 'Exportación con Cormorant Garamond y Jost, sin sustitución'
  img.style.cssText = 'max-width:360px;height:auto'
  document.getElementById('preview')!.append(img)
  resources.dispose()
  const report = document.getElementById('results')!
  report.dataset.passed = 'true'
  report.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
}
void run().catch((error: unknown) => {
  const report = document.getElementById('results')!
  report.dataset.passed = 'false'
  report.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
})
