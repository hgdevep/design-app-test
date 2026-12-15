import type { Design } from '../../src/data/entities/Design'
import type { BusinessFont } from '../../src/data/entities/BusinessFont'
import { buildDesignArtwork, buildDesignDocument, buildGoogleFontStylesheetUrl, mobileDesignArtworkOptions } from '../../src/helpers/designDocument'
import '../../src/index.css'

// Anton has only a regular face. A request for 700 must not invent a bolder face
// just because the same SVG is mounted in an iframe without application CSS.
const fonts: BusinessFont[] = [
  { id: 'anton', businessId: '', name: 'Anton', cssFamily: 'Anton', provider: 'GOOGLE', providerKey: 'Anton',
    variants: [{ id: 'anton-400', weight: 400, style: 'normal', format: null, storagePath: null }] },
  { id: 'barlow', businessId: '', name: 'Barlow Condensed', cssFamily: 'Barlow Condensed', provider: 'GOOGLE', providerKey: 'Barlow Condensed',
    variants: [400, 700].map((weight) => ({ id: `barlow-${weight}`, weight, style: 'normal' as const, format: null, storagePath: null })) },
]
const design = {
  hasInventory: false, document: {
    version: 1, width: 600, height: 800, background: '#111111',
    layers: [
      { id: 'category-title', type: 'text', x: 30, y: 30, width: 540, text: 'CONTORNOS', fontFamily: '{{brand.titleFont}}', fontStyle: '700', fontSize: 32, fill: '#ffffff' },
      { id: 'product-price', type: 'text', x: 30, y: 140, width: 540, text: '$5.00', fontFamily: '{{brand.titleFont}}', fontStyle: '700', fontSize: 42, fill: '#ffffff' },
      { id: 'product-price-local', type: 'text', x: 30, y: 250, width: 540, text: 'Bs. 4.697,75', fontFamily: '{{brand.titleFont}}', fontStyle: '700', fontSize: 24, fill: '#ffffff' },
      { id: 'product-title', type: 'text', x: 30, y: 360, width: 540, text: 'Papas fritas', fontFamily: '{{brand.subtitleFont}}', fontStyle: '700', fontSize: 31, fill: '#ffffff' },
    ],
  },
} as Design
const options = { fonts, typography: { titleFontId: 'anton', subtitleFontId: 'barlow', bodyFontId: 'barlow' }, useBusinessBranding: true }
const inline = document.getElementById('inline')!
inline.innerHTML = buildDesignArtwork(design, { ...options, ...mobileDesignArtworkOptions })
const publicFrame = document.getElementById('public') as HTMLIFrameElement
publicFrame.srcdoc = buildDesignDocument(design, { ...options, mobileTypography: true })
const link = document.createElement('link')
link.rel = 'stylesheet'
link.href = buildGoogleFontStylesheetUrl(fonts)!
document.head.append(link)
const checks: string[] = []
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
async function run() {
  await new Promise<void>((resolve, reject) => { link.onload = () => resolve(); link.onerror = () => reject(new Error('Font stylesheet unavailable')) })
  await document.fonts.load('400 48px "Anton"', 'CONTORNOS $5.00')
  await document.fonts.load('700 46.5px "Barlow Condensed"', 'Papas fritas')
  check([...document.fonts].some((font) => font.family === 'Anton' && font.status === 'loaded' && font.weight === '400'), 'Anton real cargada: solo peso 400')
  const parsed = new DOMParser().parseFromString(publicFrame.srcdoc, 'text/html')
  const publicMobile = parsed.querySelectorAll<SVGTextElement>('.design-artwork-mobile text')
  const editorTexts = inline.querySelectorAll<SVGTextElement>('text')
  check(editorTexts.length === publicMobile.length && editorTexts.length === 4, 'Editor y vista pública contienen las mismas capas')
  editorTexts.forEach((text, index) => {
    const ownSvg = text.ownerSVGElement!
    const publicText = publicMobile[index]
    const publicSvg = publicText.ownerSVGElement!
    check(ownSvg.style.fontSynthesis === 'none' && publicSvg.style.fontSynthesis === 'none', `${text.textContent}: ambos SVG impiden negrita/cursiva sintética`)
    const actual = getComputedStyle(text)
    check(actual.fontSynthesis === 'none' && actual.textRendering === 'optimizelegibility', `${text.textContent}: reglas tipográficas independientes del host`)
    check(['font-family', 'font-size', 'font-weight', 'font-style'].every((attr) => text.getAttribute(attr) === publicText.getAttribute(attr)), `${text.textContent}: familia, tamaño, peso y estilo coinciden`)
  })
  check(editorTexts[3].getAttribute('font-weight') === '700', 'El peso 700 real de Barlow Condensed se conserva')
}
run().then(() => {
  document.getElementById('results')!.textContent = `PASS (${checks.length})\n${checks.join('\n')}`
  document.documentElement.dataset.testStatus = 'passed'
}).catch((error: unknown) => {
  document.getElementById('results')!.textContent = `FAIL: ${error instanceof Error ? error.stack : String(error)}\n${checks.join('\n')}`
  document.documentElement.dataset.testStatus = 'failed'
})
