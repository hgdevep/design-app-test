import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildDesignArtwork, buildDesignDocument } from '../src/helpers/designDocument.ts'
import { renderTemplateDocument } from '../src/helpers/templateRenderer.ts'
import { expandTemplateLayers, parseTemplateDocument } from '../src/helpers/templateDocument.ts'

const text = (id, value, extra = {}) => ({ id, type: 'text', x: 0, y: 0, text: value, width: 800, ...extra })
const document = (layers = []) => ({ version: 1, width: 1080, height: 1528, background: '#111111', layers })
const design = (layers) => ({
  document: document(layers), previewDocument: { templateDocument: document(layers), sampleData: {
    brand: { name: 'Ejemplo', color0: '#ff0000', logoUrl: 'https://example.com/dummy.png' },
    product: { productList: [{ title: 'Producto dummy' }] },
  } },
  hasInventory: true, inventoryType: 'PRODUCTS', uniqueItemType: null, categoryId: 'menus',
})

const priceLayers = () => [{
  id: 'categories', type: 'list', x: 0, y: 0, width: 800, height: 'auto',
  source: '{{product.productWithCategories}}',
  children: [{
    id: 'products', type: 'list', x: 0, y: 0, width: 800, height: 'auto', source: '{{category.products}}',
    children: [{
      id: 'product-prices', type: 'group', x: 0, y: 0, width: 200, height: 'auto', layout: 'flow', direction: 'vertical', gap: 4,
      children: [
        text('product-price', '{{product.price}}', { width: 200, fontSize: 42, whiteSpace: 'nowrap' }),
        text('product-price-local', '{{product.priceLocal}}', { width: 200, fontSize: 23, whiteSpace: 'nowrap', hideIfEmpty: true }),
      ],
    }],
  }],
}]
const priceItem = { id: 'p', tipo: 'PRODUCT', name: 'Hamburguesa', price: 10, currency: 'USD', categoria: 'Combos', characteristics: [], images: [] }

test('inline and iframe artwork own the same typography policy without synthetic bold or italic', () => {
  const font = { id: 'anton', name: 'Anton', cssFamily: 'Anton', provider: 'GOOGLE', providerKey: 'Anton',
    variants: [{ id: 'regular', weight: 400, style: 'normal' }] }
  const source = design([
    text('category-title', 'CONTORNOS', { fontFamily: '{{brand.titleFont}}', fontStyle: '700' }),
    text('product-price', '$5.00', { fontFamily: '{{brand.titleFont}}', fontStyle: '700', y: 100 }),
  ])
  const before = structuredClone(source)
  const options = { fonts: [font], typography: { titleFontId: 'anton' }, useBusinessBranding: true }
  for (const mobile of [false, true]) {
    const inline = buildDesignArtwork(source, { ...options, ...(mobile ? { fontScale: 1.5, mobileResponsive: true } : {}) })
    const standalone = buildDesignDocument(source, { ...options, mobileTypography: mobile })
    for (const svg of [inline, ...standalone.match(/<svg[\s\S]*?<\/svg>/g)]) {
      assert.match(svg, /<svg[^>]*style="[^"]*font-synthesis:none;text-rendering:optimizeLegibility/)
      assert.match(svg, /font-family="Anton"/)
      assert.match(svg, /font-weight="700"/) // Keep template intent; forbid only invented glyph weights.
    }
    assert.match(standalone, /Anton%3Awght%40400/)
    assert.doesNotMatch(standalone, /Anton%3Awght%40700/)
  }
  assert.deepEqual(source, before)
})

test('priceLocal uses the provided rate in categorized reference/mobile artwork without freezing amounts or tags', () => {
  const source = design(priceLayers())
  const before = structuredClone(source)
  for (const fontScale of [1, 1.5]) {
    const html = buildDesignArtwork(source, { products: [priceItem], exchangeRate: { currency: 'usd', amount: 939.55 }, fontScale })
    assert.match(html, /\$10.00/)
    assert.match(html, /Bs\. 9\.395,50/)
    assert.doesNotMatch(html, /\{\{product\.priceLocal\}\}/)
  }
  assert.match(buildDesignDocument(source, { products: [priceItem], exchangeRate: { currency: 'usd', amount: 100 }, mobileTypography: true }), /Bs\. 1\.000,00/)
  assert.deepEqual(source, before)
})

test('priceLocal requires an enabled switch, valid rate, USD price and an authored variable', () => {
  const source = design(priceLayers())
  const rate = { currency: 'usd', amount: 939.55 }
  for (const exchangeRate of [null, undefined, { ...rate, amount: 0 }, { ...rate, amount: NaN }, { ...rate, amount: -1 }]) {
    const html = buildDesignArtwork(source, { products: [priceItem], exchangeRate, includeLayerMetadata: true })
    assert.match(html, /\$10.00/)
    assert.doesNotMatch(html, /Bs\.|product-price-local|\{\{product\.priceLocal\}\}/)
  }
  source.document.showExchangeRate = false
  assert.doesNotMatch(buildDesignArtwork(source, { products: [priceItem], exchangeRate: rate }), /Bs\.|\{\{product\.priceLocal\}\}/)
  source.document.showExchangeRate = true
  for (const currency of ['VES', 'EUR']) {
    assert.doesNotMatch(buildDesignArtwork(source, { products: [{ ...priceItem, currency }], exchangeRate: rate }), /Bs\.|\{\{product\.priceLocal\}\}/)
  }
  assert.match(buildDesignArtwork(source, { products: [{ ...priceItem, price: 0 }], exchangeRate: rate }), /Bs\. 0,00/)
  const noLocal = design([{ id: 'products', type: 'list', source: '{{product.productList}}', x: 0, y: 0, children: [text('price', '{{product.price}}')] }])
  assert.doesNotMatch(buildDesignArtwork(noLocal, { products: [priceItem], exchangeRate: rate }), /Bs\./)
})

test('priceLocal inherits ordinary text color, size and saved translations', () => {
  const source = design(priceLayers())
  const local = source.document.layers[0].children[0].children[0].children[1]
  Object.assign(local, { fill: '#123456', positionOffsetX: 17, positionOffsetY: 9 })
  let svg = buildDesignArtwork(source, { products: [priceItem], exchangeRate: { currency: 'usd', amount: 100 }, includeLayerMetadata: true })
  assert.match(svg, /data-source-id="product-price-local"/)
  assert.match(svg, /fill="#123456"/)
  assert.match(svg, /font-size="23"/)
  source.document.brandOverrides = { textColors: { price: '#abcdef' } }
  svg = buildDesignArtwork(source, { products: [priceItem], exchangeRate: { currency: 'usd', amount: 100 } })
  assert.match(svg, /fill="#abcdef"/)
  assert.equal(local.positionOffsetX, 17)
  assert.equal(local.positionOffsetY, 9)
})

test('empty local prices collapse in preview flow but remain editable as metatags', () => {
  const layers = priceLayers()[0].children[0].children[0].children
  const data = { product: { price: '$10.00' } }
  assert.equal(expandTemplateLayers(layers, data).length, 1)
  const authoring = expandTemplateLayers(layers, data, { preserveTextBindings: true })
  assert.equal(authoring.length, 2)
  assert.equal(authoring[1].text, '{{product.priceLocal}}')
  assert.throws(() => parseTemplateDocument(document([{ ...layers[1], hideIfEmpty: 'true' }])), /booleano/)
})

test('real services use the singular template alias and per-template maximum in device/mobile views', () => {
  const source = design([{
    id: 'services', type: 'list', x: 0, y: 0, width: 800, height: 'auto', source: '{{service.serviceList}}',
    children: [text('service', '{{service.title}} {{service.price}}')],
  }])
  source.inventoryType = 'SERVICES'
  source.document.inventoryLimits = { services: 3 }
  const products = Array.from({ length: 5 }, (_, index) => ({
    id: `service-${index}`, tipo: 'SERVICE', name: `Servicio real ${index + 1}`, price: 20, currency: 'USD',
    categoria: 'Consultas', characteristics: [], images: [],
  }))
  const before = JSON.stringify(source)
  for (const fontScale of [1, 1.5]) {
    const html = buildDesignArtwork(source, { products, fontScale, useBusinessBranding: true })
    assert.equal((html.match(/Servicio real \d/g) ?? []).length, 3)
    assert.doesNotMatch(html, /Servicio real [45]|Producto dummy/)
  }
  assert.equal(JSON.stringify(source), before)
  source.document.inventoryLimits.services = null
  assert.equal((buildDesignArtwork(source, { products }).match(/Servicio real \d/g) ?? []).length, 5)
})

test('category banner grows around multiline customer titles, including mobile font scaling', () => {
  const source = document([{
    id: 'categories', type: 'list', source: '{{groups}}', width: 420, height: 'auto', layout: 'flow',
    children: [{
      id: 'category-header', type: 'group', x: 0, y: 0, width: 420, height: 58,
      children: [
        { id: 'category-banner', type: 'polygon', x: 100, y: 0, width: 220, height: 58, fill: '#f60',
          points: [[12, 0], [208, 0], [220, 29], [208, 58], [12, 58], [0, 29]] },
        text('category-title', '{{category.title}}', { x: 120, width: 180, height: 58, fontSize: 30, textTransform: 'uppercase', align: 'center' }),
      ],
    }, text('next', 'Productos', { height: 40 })],
  }])
  const original = structuredClone(source)
  for (const fontScale of [1, 1.5]) {
    const svg = renderTemplateDocument(source, { groups: [{ title: 'Pollo a la brasa', products: [] }] }, { fontScale })
    const points = svg.match(/<polygon points="([^"]+)"/)[1].split(' ').map(Number)
    const maxHeight = Math.max(...points.filter((_, index) => index % 2 === 1))
    const maxWidth = Math.max(...points.filter((_, index) => index % 2 === 0))
    const title = svg.match(/<text[^>]+font-size="([\d.]+)"[^>]*>([\s\S]*?)<\/text>/)
    const lines = [...title[2].matchAll(/<tspan/g)].length
    assert.ok(maxHeight >= lines * Number(title[1]) * 1.2 + 16)
    assert.ok(maxWidth <= 420)
    if (fontScale === 1.5) assert.ok(maxHeight > 58)
  }
  assert.deepEqual(source, original)
})

test('JSON renders a responsive document with groups, transforms and safe text', () => {
  const html = buildDesignDocument(design([text('title', '<script>alert("x")</script>')] ))
  assert.match(html, /viewBox="0 0 1080 1528"/)
  assert.match(html, /width:100%;height:auto/)
  assert.match(html, /&lt;script&gt;/)
  assert.doesNotMatch(html, /<script>/)
})

test('runtime uses business inventory and brand without mutating the snapshot', () => {
  const source = design([text('name', '{{brand.name}}'), {
    id: 'items', type: 'list', source: '{{product.productList}}', x: 0, y: 100,
    children: [text('product', '{{product.title}} {{product.price}}')],
  }, { id: 'logo', type: 'image', x: 0, y: 0, width: 100, height: 100, isLogo: true, src: '{{brand.logoUrl}}' }])
  const original = structuredClone(source)
  const html = buildDesignArtwork(source, { businessName: 'Negocio real', logoUrl: 'https://example.com/logo.png', products: [{
    id: 'p', tipo: 'PRODUCT', name: 'Pollo real', price: 12, currency: 'USD',
    categoria: 'Pollos', characteristics: [], images: [],
  }] })
  assert.match(html, /Negocio real/)
  assert.match(html, /Pollo real \$12.00/)
  assert.match(html, /https:\/\/example.com\/logo.png/)
  assert.doesNotMatch(html, /Producto dummy|dummy.png/)
  assert.deepEqual(source, original)
  assert.doesNotMatch(buildDesignArtwork(source, { products: [] }), /Producto dummy/)
})

test('device view expands beyond fixed sheet height without cutting the last group', () => {
  const svg = renderTemplateDocument(document([{
    id: 'group', type: 'group', x: 0, y: 100, width: 800, height: 100,
    children: [text('last', 'Último producto', { y: 2500, height: 50 })],
  }]), {})
  assert.match(svg, /viewBox="0 0 1080 2650"/)
  assert.match(svg, /Último producto/)
})

test('unsafe image sources and attribute injection do not become active markup', () => {
  const svg = renderTemplateDocument(document([
    { id: 'bad', type: 'image', x: 0, y: 0, src: 'javascript:alert(1)' },
    { id: 'shape', type: 'rect', x: 0, y: 0, fill: 'red" onload="alert(1)' },
    text('text', 'Seguro', { fontFamily: 'Foo" onload="alert(1)' }),
  ]), {})
  assert.doesNotMatch(svg, /href="javascript:| onload="/)
  assert.match(svg, /&quot; onload=&quot;/)
})

test('missing or malformed legacy documents fail with a readable empty state', () => {
  assert.match(buildDesignArtwork({ document: null, previewDocument: null }), /no disponible/)
  assert.match(buildDesignArtwork({ document: {}, previewDocument: null }), /no es válido/)
})

test('business metatags replace demo colors, logos and all three font roles', () => {
  const source = design([
    text('title', '{{brand.name}}', { fontFamily: '{{brand.titleFont}}', fill: '{{brand.color0}}' }),
    text('subtitle', 'Subtítulo', { fontFamily: '{{brand.subtitleFont}}', fill: '{{brand.color1}}' }),
    text('body', 'Texto', { fontRole: 'body', fill: '{{brand.textColor}}' }),
    { id: 'logo', type: 'image', x: 0, y: 0, width: 100, height: 100, src: '{{brand.logo}}', isLogo: true },
  ])
  source.previewDocument.sampleData.brand.bodyFont = 'DemoFont'
  source.previewDocument.sampleData['brand.titleFont'] = 'FlatDemoFont'
  const fonts = ['Anton', 'Barlow Condensed', 'Inter'].map((family, index) => ({
    id: String(index), cssFamily: family, provider: 'GOOGLE', providerKey: family, variants: [],
  }))
  const html = buildDesignDocument(source, {
    useBusinessBranding: true, businessName: 'Negocio', logoUrl: 'https://example.com/real.png',
    colors: ['#E66321', '#2B2A2A', '#FFFFFF'], fonts,
    typography: { titleFontId: '0', subtitleFontId: '1', bodyFontId: '2' }, products: [],
  })
  for (const color of ['#E66321', '#2B2A2A', '#FFFFFF']) assert.ok(html.includes(`fill="${color}"`))
  for (const font of ['Anton', 'Barlow Condensed', 'Inter']) assert.ok(html.includes(`font-family="${font}"`))
  assert.match(html, /https:\/\/example.com\/real.png/)
  assert.match(html, /fonts.googleapis.com\/css2/)
  assert.doesNotMatch(html, /DemoFont|dummy.png|#ff0000|\{\{/)
})

test('an incomplete business identity never falls back to template demo branding', () => {
  const source = design([text('title', '{{brand.titleFont}} {{brand.color0}}'), {
    id: 'logo', type: 'image', x: 0, y: 0, width: 100, height: 100, src: '{{brand.logoUrl}}',
  }])
  const html = buildDesignArtwork(source, { useBusinessBranding: true, products: [] })
  assert.match(html, /Inter #111111/)
  assert.doesNotMatch(html, /dummy.png|#ff0000/)
})

test('mobile typography grows nested text and recalculates list rows without modifying JSON', () => {
  const source = document([{
    id: 'products', type: 'list', source: '{{items}}', x: 0, y: 0, width: 200, height: 'auto', gap: 10,
    children: [text('name', '{{item.name}}', { width: 200, fontSize: 25, lineHeight: 1 })],
  }])
  const original = structuredClone(source)
  const data = { items: [{ name: 'Uno' }, { name: 'Dos' }] }
  const reference = renderTemplateDocument(source, data)
  const mobile = renderTemplateDocument(source, data, { fontScale: 1.5 })
  assert.match(reference, /font-size="25"/)
  assert.match(mobile, /font-size="37.5"/)
  assert.match(reference, /translate\(0 43.75\)/)
  assert.match(mobile, /translate\(0 60.625\)/)
  assert.deepEqual(source, original)
})

test('mobile menu width accounts for saved list scales, including horizontal row gaps', () => {
  for (const scaleX of [0.75, 1, 1.1516, 1.5]) {
    const source = document([{
      id: 'product-categories', type: 'list', source: '{{groups}}',
      x: 54, y: 266, width: 840, height: 'auto', scaleX, scaleY: 1.1516,
      children: [{
        id: 'products', type: 'list', source: '{{category.products}}', width: 840, height: 'auto',
        children: [{
          id: 'row', type: 'group', x: 0, y: 0, width: 840, height: 'auto',
          layout: 'flow', direction: 'horizontal', gap: 30,
          children: [
            text('name', '{{product.title}}', { width: 620, fontSize: 31 }),
            text('price', '{{product.price}}', { width: 190, fontSize: 42, whiteSpace: 'nowrap' }),
          ],
        }],
      }],
    }])
    const original = structuredClone(source)
    let expanded
    const svg = renderTemplateDocument(source, { groups: [{ products: [{ title: 'Clase 1', price: '$0.00' }] }] }, {
      mobileResponsive: true, fontScale: 1.5,
      pageLayout: (page) => { expanded = page; return [page] },
    })
    const categories = expanded.layers[0]
    const margin = Math.max(24, source.width * 0.045)
    assert.ok(Math.abs(categories.x - margin) < 0.001)
    assert.ok(Math.abs(categories.x + categories.width * scaleX - (source.width - margin)) < 0.001,
      'The saved list scale must not push its right edge beyond the mobile margin')
    const row = categories.children[0].children[0].children[0].children[0]
    const price = row.children[1]
    assert.ok(price.x + price.width <= row.width + 0.001, 'The price stays inside its row after resizing')
    assert.equal(price.text, '$0.00')
    assert.match(svg, /font-size="63"/, 'Mobile typography stays enlarged')
    assert.equal(categories.scaleX, scaleX)
    assert.equal(categories.scaleY, 1.1516)
    assert.deepEqual(source, original)
  }
})

test('mobile nowrap prices keep every digit inside their box without shrinking font height', () => {
  const source = document([text('price', '$123456.78', {
    width: 190, fontSize: 42, whiteSpace: 'nowrap', align: 'center',
  })])
  const original = structuredClone(source)
  const mobile = renderTemplateDocument(source, {}, { mobileResponsive: true, fontScale: 1.5 })
  assert.match(mobile, /font-size="63"/)
  assert.match(mobile, /<tspan[^>]*textLength="190" lengthAdjust="spacingAndGlyphs"[^>]*>\$123456\.78<\/tspan>/)
  assert.doesNotMatch(mobile, /clip-path=/, 'Fit the full price rather than hiding overflow')
  assert.doesNotMatch(renderTemplateDocument(source, {}), /textLength=/, 'Reference output stays unchanged')
  const short = document([text('price', '$1', { width: 190, fontSize: 42, whiteSpace: 'nowrap' })])
  assert.doesNotMatch(renderTemplateDocument(short, {}, { mobileResponsive: true, fontScale: 1.5 }), /textLength=/)
  assert.deepEqual(source, original)
})

test('SVG wrapping expands fixed text boxes and list rows at reference and mobile sizes', () => {
  for (const inheritedWidth of [false, true]) {
    const source = document([{
      id: 'items', type: 'list', source: '{{items}}', x: 0, y: 0,
      width: 120, height: 'auto', rowHeight: 40, gap: 10,
      children: [text('name', '{{item.name}}', {
        width: 120, height: 20, fontSize: 20, lineHeight: 1,
      })],
    }])
    if (inheritedWidth) delete source.layers[0].children[0].width
    const original = structuredClone(source)
    for (const fontScale of [1, 1.5]) {
      const svg = renderTemplateDocument(source, { items: [
        { name: 'Palabras con muchas letras largas' }, { name: 'Siguiente' },
      ] }, { fontScale })
      const firstText = svg.match(/<text[^>]*>([\s\S]*?)<\/text>/)[1]
      const lineCount = (firstText.match(/<tspan/g) ?? []).length
      const expectedY = Math.max(40, (lineCount + 0.35) * 20 * fontScale) + 10
      assert.ok(expectedY > 50, 'This content must exceed the configured row height')
      assert.ok(svg.includes(`translate(0 ${expectedY})`), 'Next item starts after all rendered lines')
    }
    assert.deepEqual(source, original)
  }
})

test('only device views opt into mobile typography, using screen-only media queries', () => {
  const source = design([text('name', 'Nombre', { fontSize: 25 })])
  const mobile = buildDesignDocument(source, { mobileTypography: true })
  assert.match(mobile, /@media screen and \(max-width:640px\)/)
  assert.match(mobile, /font-size="25"/)
  assert.match(mobile, /font-size="37.5"/)
  const reference = buildDesignDocument(source)
  assert.doesNotMatch(reference, /design-artwork-mobile|font-size="37.5"/)
  const preview = buildDesignDocument(source, { preview: true, mobileTypography: true })
  assert.doesNotMatch(preview, /design-artwork-mobile/)
})

test('only mobile logos grow 10%; other images and backgrounds remain unchanged', () => {
  const source = document([
    { id: 'background', type: 'image', x: 0, y: 0, width: 1080, height: 1528, src: 'https://example.com/bg.png' },
    { id: 'photo', type: 'image', x: 300, y: 200, width: 200, height: 100, src: 'https://example.com/photo.png' },
    { id: 'logo', type: 'image', isLogo: true, x: 100, y: 100, width: 200, height: 100, src: 'https://example.com/logo.png' },
  ])
  const original = structuredClone(source)
  const svg = renderTemplateDocument(source, {}, { logoScale: 1.1 })
  assert.match(svg, /translate\(90 95\) rotate\(0\) scale\(1.1 1.1\)/)
  assert.match(svg, /translate\(0 0\) rotate\(0\) scale\(1 1\)/)
  assert.match(svg, /translate\(300 200\) rotate\(0\) scale\(1 1\)/)
  assert.deepEqual(source, original)
})

test('mobile and desktop round image masks have distinct IDs and local references', () => {
  const source = design([{
    id: 'header', type: 'image', x: 35, y: 0, width: 550, height: 320,
    src: 'https://example.com/header.png', fit: 'cover',
    clipPath: { type: 'ellipse', cx: 300, cy: 40, rx: 300, ry: 280 },
  }, {
    id: 'clipped-group', type: 'group', x: 0, y: 0, width: 100, height: 100,
    overflow: 'clip', children: [text('name', 'Texto')],
  }])
  const original = structuredClone(source)
  const html = buildDesignDocument(source, { mobileTypography: true })
  const ids = [...html.matchAll(/<clipPath id="([^"]+)"/g)].map((match) => match[1])
  assert.equal(ids.length, 4)
  assert.equal(new Set(ids).size, ids.length, 'Hidden desktop masks must not shadow mobile masks')
  const [reference, mobile] = html.split('<div class="design-artwork-mobile">')
  for (const [markup, variant] of [[reference, 'reference'], [mobile, 'mobile']]) {
    const localIds = [...markup.matchAll(/<clipPath id="([^"]+)"/g)].map((match) => match[1])
    for (const match of markup.matchAll(/clip-path="url\(#([^)]+)\)"/g)) {
      assert.ok(localIds.includes(match[1]))
      assert.ok(match[1].includes(variant))
    }
    assert.match(markup, /<ellipse cx="300" cy="40" rx="300" ry="280"\/>/)
  }
  assert.deepEqual(source, original)
})
