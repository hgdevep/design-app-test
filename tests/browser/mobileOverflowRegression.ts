import type { Design } from '../../src/data/entities/Design'
import type { BusinessFont } from '../../src/data/entities/BusinessFont'
import type { TemplateDocument } from '../../src/data/entities/DesignTemplate'
import { buildDesignDocument } from '../../src/helpers/designDocument'

const document: TemplateDocument = {
  version: 1, width: 1080, height: 1528, background: '#111111',
  layers: [{
    id: 'product-categories', type: 'list', source: '{{groups}}',
    x: 54, y: 40, width: 840, height: 'auto', scaleX: 1.1516, scaleY: 1.1516,
    children: [{
      id: 'products', type: 'list', source: '{{category.products}}',
      width: 840, height: 'auto', x: 0, y: 0, gap: 30,
      children: [{
        id: 'row', type: 'group', width: 840, height: 'auto', x: 0, y: 0,
        layout: 'flow', direction: 'horizontal', gap: 30,
        children: [{
          id: 'content', type: 'group', width: 620, height: 'auto', x: 0, y: 0,
          layout: 'flow', direction: 'vertical', gap: 8,
          children: [{
            id: 'title', type: 'text', x: 0, y: 0, width: 620, height: 'auto',
            text: '{{product.title}}', fontFamily: 'Anton', fontSize: 31, fill: '#ff0000',
          }, {
            id: 'description', type: 'text', x: 0, y: 0, width: 620, height: 'auto',
            text: '{{product.description}}', fontFamily: 'Barlow Condensed', fontSize: 25,
            lineHeight: 2, fill: '#ffffff',
          }],
        }, {
          id: 'price', type: 'text', x: 0, y: 0, width: 190, height: 'auto',
          text: '{{product.price}}', fontFamily: 'Lobster', fontSize: 42,
          whiteSpace: 'nowrap', align: 'center', fill: '#ff0000',
        }],
      }],
    }],
  }],
}
const source = {
  document, previewDocument: {
    templateDocument: document,
    sampleData: { groups: [{ products: [
      { title: 'Clase 1', price: '$0.00', description: 'Pan grande artesanal redondo\nLechuga, tomate, cebolla y papitas' },
      { title: 'Mixta o doble carne (+ doble queso)', price: '$123456.78', description: 'Carne doble o mixta, queso amarillo y jamón ahumado' },
      { title: 'Perro caliente', price: '$1.60', description: 'Producto del menú' },
    ] }] },
  },
} as Design
const fonts = ['Anton', 'Barlow Condensed', 'Lobster'].map((family) => ({
  id: family, name: family, businessId: 'fixture', provider: 'GOOGLE',
  providerKey: family, cssFamily: family, variants: [{ weight: 400, style: 'normal' }],
})) as BusinessFont[]

async function run(): Promise<void> {
  const results: string[] = []
  const before = JSON.stringify(source)
  for (const width of [320, 375, 640, 641]) {
    const frame = window.document.createElement('iframe')
    frame.title = `Menú a ${width}px`
    frame.style.cssText = `width:${width}px;height:750px;border:1px solid #ddd;flex:none`
    const loaded = new Promise<void>((resolve) => { frame.onload = () => resolve() })
    frame.srcdoc = buildDesignDocument(source, { mobileTypography: true, fonts })
    window.document.querySelector('#fixture')!.append(frame)
    await loaded
    const doc = frame.contentDocument!
    await doc.fonts.ready
    const mobile = width <= 640
    const artwork = doc.querySelector(mobile ? '.design-artwork-mobile' : '.design-artwork-default')!
    const svg = artwork.querySelector('svg')!
    const bounds = svg.getBoundingClientRect()
    const texts = Array.from(artwork.querySelectorAll('text'))
    const prices = texts.filter((text) => text.textContent?.startsWith('$'))
    if (prices.length !== 3) throw new Error(`${width}px: falta un precio`)
    for (const text of texts) {
      const box = text.getBoundingClientRect()
      if (box.left < bounds.left - 1 || box.right > bounds.right + 1) {
        throw new Error(`${width}px: texto fuera del lienzo: ${text.textContent}`)
      }
    }
    for (const price of prices) {
      if (Number(price.getAttribute('font-size')) !== (mobile ? 63 : 42)) {
        throw new Error(`${width}px: cambió la altura tipográfica`)
      }
    }
    if (doc.documentElement.scrollWidth > doc.documentElement.clientWidth) {
      throw new Error(`${width}px: scroll horizontal`)
    }
    results.push(`PASS ${width}px: 3 precios completos, sin desborde, tipografía ${mobile ? 'móvil' : 'referencia'}`)
  }
  if (JSON.stringify(source) !== before) throw new Error('El renderer modificó el documento original')
  window.document.querySelector('#results')!.textContent = [...results, 'PASS documento original intacto'].join('\n')
}

void run().catch((error: unknown) => {
  window.document.querySelector('#results')!.textContent = `FAIL ${String(error)}`
  console.error(error)
})
