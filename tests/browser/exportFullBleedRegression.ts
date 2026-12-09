import type { Design } from '../../src/data/entities/Design'
import type { PublicDesignBranding } from '../../src/data/repositories/DesignRepository'
import { exportDesignInBrowser } from '../../src/helpers/browserDesignExport'
import { createExportConfiguration } from '../../src/helpers/designExport'
import { createImageConfiguration, createTemplateExportConfiguration } from '../../src/helpers/templateExportConfiguration'

const capabilities = { ...createTemplateExportConfiguration(), image: createImageConfiguration(), social: { story: true, post: true } }
const design = {
  id: 'fixture', name: 'Fondo sin bordes', hasInventory: false,
  publishedTemplateExportConfiguration: capabilities,
  document: { version: 1, width: 1080, height: 1782, background: '#FFFFFF', layers: [
    { id: 'background', type: 'rect', x: 0, y: 0, width: 1080, height: 1782, fill: '{{brand.color1}}' },
    { id: 'content', type: 'rect', x: 400, y: 700, width: 280, height: 80, fill: '#ffcc00' },
    { id: 'footer', type: 'rect', x: 500, y: 1950, width: 80, height: 140, fill: '#000d28' },
  ] },
} as Design
const branding: PublicDesignBranding = { fonts: [], typography: { titleFontId: null, subtitleFontId: null, bodyFontId: null }, colors: ['#000000', '#000d28'], businessName: 'Real', logoUrl: null }
const checks: string[] = []
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
async function run() {
  for (const format of ['PNG', 'JPG', 'WEBP'] as const) {
    const selected = { ...createExportConfiguration(capabilities, 'SOCIAL'), imageFormat: format }
    const result = await exportDesignInBrowser(design, [], selected, branding)
    if (result === 'DOWNLOADED') throw new Error('Expected prepared image files')
    const file = result.files[0]
    const bitmap = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width; canvas.height = bitmap.height
    const context = canvas.getContext('2d')!
    context.drawImage(bitmap, 0, 0)
    bitmap.close()
    check(canvas.width === 1080 && canvas.height === 1920, `${format}: Estado WhatsApp mantiene 1080×1920`)
    // Inspect every edge pixel, not just CSS or the HTML preview. JPEG allows a
    // small lossy color tolerance; white/transparent side bars must always fail.
    const image = context.getImageData(0, 0, canvas.width, canvas.height)
    const isBackground = (x: number, y: number) => {
      const at = (y * canvas.width + x) * 4
      return Math.abs(image.data[at]) <= 5 && Math.abs(image.data[at + 1] - 13) <= 5
        && Math.abs(image.data[at + 2] - 40) <= 5 && image.data[at + 3] === 255
    }
    let painted = true
    for (let y = 0; y < canvas.height; y++) painted &&= isBackground(0, y) && isBackground(canvas.width - 1, y)
    for (let x = 0; x < canvas.width; x++) painted &&= isBackground(x, 0) && isBackground(x, canvas.height - 1)
    const corners = [[0, 0], [canvas.width - 1, 0], [0, canvas.height - 1], [canvas.width - 1, canvas.height - 1]].map(([x, y]) => {
      const at = (y * canvas.width + x) * 4
      return [...image.data.slice(at, at + 4)]
    })
    check(painted, `${format}: todos los píxeles de los cuatro bordes usan el fondo, sin blanco ni transparencia${painted ? '' : ` (${JSON.stringify(corners)})`}`)
    if (format === 'PNG') {
      const image = document.createElement('img')
      image.src = URL.createObjectURL(file)
      image.alt = 'Estado WhatsApp sin bordes blancos'
      image.style.cssText = 'max-width:360px;height:auto'
      document.getElementById('preview')!.append(image)
    }
    canvas.width = 0; canvas.height = 0
  }
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  const result = document.getElementById('results')!
  result.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  result.dataset.passed = 'false'
})
