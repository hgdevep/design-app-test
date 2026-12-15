import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyCategoryInventory, applyPreviewExchangeRate, configureTemplateInventory, createPublishedTemplatePreview, validateTemplateConfiguration } from '../src/helpers/templatePublication.ts'
import {
  collectTemplateImageBindings, collectTemplateTextBindings, collectTemplateTags, expandTemplateLayers, fitTemplateBackground, mapTemplateLayer, moveTemplateLayer, reorderTemplateLayer, parseTemplateData,
  parseTemplateDocument, repeatItems, resolveTemplateString, safeImageSource, templateValue,
} from '../src/helpers/templateDocument.ts'
import { renderTemplateDocument } from '../src/helpers/templateRenderer.ts'

const text = (id, content = '{{product.price}}') => ({ id, type: 'text', x: 0, y: 0, text: content, fontSize: 32 })
const doc = (layers = [text('title')]) => ({ width: 1080, height: 1920, layers })

test('preview texts detect only reserved variables in text layers, including nested groups and repeat blueprints', () => {
  const document = parseTemplateDocument(doc([
    text('title', '{{ text.title }} / {{text.title}}'),
    { id: 'group', type: 'group', layers: [
      text('subtitle', '{{text.subtitle}}'),
      text('paragraphs', '{{text.paragraph10}}\n{{ text.paragraph0 }}\n{{text.paragraph2}}'),
      { id: 'repeat', type: 'list', source: '{{product.productList}}', itemTemplate: { layers: [
        text('paragraph', '{{text.paragraph1}}'),
      ] } },
    ] },
    text('ignore', '{{text.paragraph}} {{text.paragraph-1}} {{text.paragraph01}} {{text.paragraph2.extra}} {{brand.subtitle}}'),
    { id: 'image', type: 'image', src: '{{text.paragraph3}}' },
    { ...text('literal', 'Texto fijo'), name: '{{text.paragraph4}}', fill: '{{text.paragraph5}}' },
  ]))
  const original = structuredClone(document)
  assert.deepEqual(collectTemplateTextBindings(document), [
    'text.title', 'text.subtitle', 'text.paragraph0', 'text.paragraph1', 'text.paragraph2', 'text.paragraph10',
  ])
  assert.deepEqual(document, original)
})

test('preview text resolves flat/nested sample values without replacing variables; fixed text removes its preview slot', () => {
  const document = parseTemplateDocument(doc([text('title', '{{text.title}}'), text('paragraph', '{{text.paragraph0}}')]))
  const data = { 'text.title': 'Título de prueba', text: { paragraph0: 'Párrafo de prueba' } }
  const preview = renderTemplateDocument(document, data, { preserveUnresolved: false })
  assert.ok(preview.includes('Título de prueba') && preview.includes('Párrafo de prueba'))
  assert.equal(document.layers.find((layer) => layer.id === 'title').text, '{{text.title}}')
  const fixed = { ...document, layers: mapTemplateLayer(document.layers, 'title', { text: 'Título fijo' }) }
  assert.deepEqual(collectTemplateTextBindings(fixed), ['text.paragraph0'])
  assert.ok(renderTemplateDocument(fixed, data).includes('Título fijo'))
})

test('admin preview adds current Bs. to all inventory aliases without changing saved data or local edits', () => {
  const config = { hasInventory: true, inventoryType: 'BOTH', uniqueItemType: null }
  const items = [
    { id: 'p', type: 'PRODUCTO', category: 'Combos', name: 'Hamburguesa', price: 5, currency: 'USD', characteristics: [], images: [], order: 0 },
    { id: 's', type: 'SERVICIO', category: 'Entrega', name: 'Delivery', price: 2, currency: 'USD', characteristics: [], images: [], order: 1 },
  ]
  const source = applyCategoryInventory({ brand: { name: 'Mi marca' }, assets: { photo: '/local.png' } }, items, config)
  source.product.productList[0].title = 'Nombre de prueba editado'
  const original = structuredClone(source)
  const preview = applyPreviewExchangeRate(source, items, { currency: 'usd', amount: 939.55 })
  for (const path of ['product.productList', 'product.productLists', 'inventory.inventoryList', 'inventory.inventoryLists']) {
    assert.equal(templateValue(preview, path)[0].priceLocal, 'Bs. 4.697,75')
  }
  assert.equal(preview.product.productWithCategories[0].products[0].priceLocal, 'Bs. 4.697,75')
  assert.equal(preview.service.serviceList[0].priceLocal, 'Bs. 1.879,10')
  assert.equal(preview.product.productList[0].title, 'Nombre de prueba editado')
  assert.deepEqual(preview.brand, source.brand)
  assert.deepEqual(preview.assets, source.assets)
  assert.deepEqual(source, original)
  const single = configureTemplateInventory(source, { ...config, uniqueItemType: 'PRODUCT' })
  assert.equal(applyPreviewExchangeRate(single, items, { currency: 'usd', amount: 100 }).product.priceLocal, 'Bs. 500,00')
})

test('admin preview hides local prices without a valid rate or matching numeric catalog price', () => {
  const config = { hasInventory: true, inventoryType: 'PRODUCTS', uniqueItemType: null }
  const items = [{ id: 'p', type: 'PRODUCTO', category: 'Combos', name: 'Hamburguesa', price: 5, currency: 'USD', characteristics: [], images: [], order: 0 }]
  const source = applyCategoryInventory({}, items, config, { currency: 'usd', amount: 939.55 })
  for (const rate of [null, { currency: 'usd', amount: 0 }, { currency: 'usd', amount: NaN }]) {
    assert.equal(applyPreviewExchangeRate(source, items, rate).product.productList[0].priceLocal, '')
  }
  assert.equal(applyPreviewExchangeRate(source, [], { currency: 'usd', amount: 100 }).product.productList[0].priceLocal, '')
  source.product.productList[0].price = 'Precio de prueba arbitrario'
  assert.equal(applyPreviewExchangeRate(source, items, { currency: 'usd', amount: 100 }).product.productList[0].priceLocal, '')
  const local = items.map((item) => ({ ...item, currency: 'VES' }))
  assert.equal(applyPreviewExchangeRate(applyCategoryInventory({}, local, config), local, { currency: 'usd', amount: 100 }).product.productList[0].priceLocal, '')
})

test('upload slots are detected from actual image sources, including groups and list blueprints', () => {
  const document = parseTemplateDocument(doc([
    { id: 'logo', type: 'image', src: '{{ brand.logoUrl }}' },
    text('not-an-image', '{{assets.notAnImage}}'),
    { id: 'group', type: 'group', layers: [
      { id: 'tarot', type: 'image', src: '{{assets.tarotIllustration}}' },
      { id: 'duplicate', type: 'image', src: '{{ assets.tarotIllustration }}' },
      { id: 'fixed', type: 'image', src: 'https://example.com/image.svg', tint: '{{brand.color1}}' },
    ] },
    { id: 'list', type: 'list', source: '{{items}}', itemTemplate: { layers: [
      { id: 'botanical', type: 'image', src: '{{assets.decorations.botanicalLeft}}' },
      { id: 'inventory-image', type: 'image', src: '{{item.image}}' },
    ] } },
  ]))
  assert.deepEqual(collectTemplateImageBindings(document), [
    'assets.decorations.botanicalLeft', 'assets.tarotIllustration', 'brand.logoUrl',
  ])
  assert.deepEqual(collectTemplateImageBindings(parseTemplateDocument(doc())), [])
})

test('image tint validates, resolves, preserves transparency and survives save/reload', () => {
  const input = doc([{ id: 'celestial', type: 'image', x: 42, y: 153, width: 990, height: 380,
    src: 'https://example.com/celestial.svg', objectFit: 'contain', tint: '{{brand.color1}}', opacity: 0.8 }])
  const parsed = parseTemplateDocument(input)
  assert.equal(parseTemplateDocument(JSON.parse(JSON.stringify(parsed))).layers[0].tint, '{{brand.color1}}')
  const svg = renderTemplateDocument(parsed, { brand: { color1: '#9361E8' } })
  assert.match(svg, /feFlood flood-color="#9361E8"/)
  assert.match(svg, /feComposite in2="SourceAlpha" operator="in"/)
  assert.match(svg, /filter="url\(#clip-design-image-0-tint\)"/)
  assert.match(svg, /opacity="0.8"/)
  assert.equal(parsed.layers[0].tint, '{{brand.color1}}')
  assert.throws(() => parseTemplateDocument(doc([{ ...input.layers[0], tint: 42 }])), /tint debe ser texto/)
  for (const tint of ['', '{{brand.missing}}', 'url(javascript:alert(1))', 'red" onload="alert(1)']) {
    const untinted = renderTemplateDocument(parseTemplateDocument(doc([{ ...input.layers[0], tint }])), {})
    assert.doesNotMatch(untinted, /<filter|feFlood|onload=/)
  }
})

const categoryHeader = (overrides = {}) => ({
  id: 'category-header', type: 'group', x: 0, y: 0, width: 500, height: 58,
  children: [
    { id: 'category-banner', type: 'polygon', x: 140, y: 0, width: 220, height: 58,
      points: [[12, 0], [208, 0], [220, 29], [208, 58], [12, 58], [0, 29]], fill: '#f60' },
    { ...text('category-title', '{{category.title}}'), x: 160, width: 180, height: 58, fontSize: 45, textTransform: 'uppercase', align: 'center' },
  ],
  ...overrides,
})

test('legacy category backgrounds grow with titles and reserve the extra height in flow', () => {
  const document = parseTemplateDocument(doc([{
    id: 'categories', type: 'list', width: 500, height: 'auto', source: '{{groups}}',
    layout: 'flow', itemTemplateGap: 16,
    children: [categoryHeader(), { ...text('next', 'Productos'), height: 40 }],
  }]))
  const original = JSON.stringify(document)
  const result = expandTemplateLayers(document.layers, { groups: [{ title: 'Pollo a la brasa', products: [] }] })
  const [header, next] = result[0].children[0].children
  const [background, title] = header.children
  assert.ok(background.width > 220)
  assert.ok(background.height >= title.height + 16)
  assert.ok(title.x >= background.x)
  assert.ok(title.x + title.width <= background.x + background.width)
  assert.ok(title.y + title.height <= background.y + background.height)
  assert.ok(next.y >= header.height + 16)
  assert.ok(Math.abs(Math.max(...background.points.filter((_, i) => i % 2 === 0)) - background.width) < 1e-6)
  assert.ok(Math.abs(Math.max(...background.points.filter((_, i) => i % 2 === 1)) - background.height) < 1e-6)
  assert.equal(JSON.stringify(document), original)
})

test('long category labels wrap at the parent width and expand the background vertically', () => {
  const header = categoryHeader({ width: 260 })
  const [result] = expandTemplateLayers([header], { category: { title: 'Pollo a la brasa con papas y ensalada especial de la casa' } })
  const [background, title] = result.children
  assert.ok(background.width <= 260)
  assert.ok(background.x >= 0)
  assert.ok(background.x + background.width <= 260)
  assert.ok(background.height > 58)
  assert.ok(title.height > 45 * 1.2)
  assert.ok(title.y + title.height <= background.y + background.height)
})

test('adaptive banners treat fixed repeater row heights as minima to avoid overlapping categories', () => {
  const layers = parseTemplateDocument(doc([{
    id: 'categories', type: 'list', source: '{{groups}}', width: 260, rowHeight: 20, height: 100,
    children: [categoryHeader({ width: 260 })],
  }])).layers
  const [result] = expandTemplateLayers(layers, { groups: [
    { title: 'Pollo a la brasa con papas y ensalada', products: [] },
    { title: 'Especiales', products: [] },
  ] })
  assert.ok(result.children[0].height > 20)
  assert.ok(result.children[1].y >= result.children[0].height + 16)
  assert.ok(result.height >= result.children[1].y + result.children[1].height)
})

test('product, service and inventory rows use their full content height instead of a fixed step', () => {
  for (const path of ['product.productList', 'product.productLists', 'service.serviceList', 'service.serviceLists', 'inventory.inventoryList', 'inventory.inventoryLists']) {
    for (const type of ['list', 'repeat']) {
      const source = parseTemplateDocument(doc([{
        id: 'inventory', type, source: `{{${path}}}`, x: 0, y: 0, width: 570,
        height: 'auto', rowHeight: 180, gap: 12, layout: 'flow', direction: 'horizontal',
        itemTemplateGap: 22,
        children: [
          { id: 'star', type: 'polygon', x: 0, y: 0, width: 28, height: 28 },
          { id: 'content', type: 'group', x: 0, y: 0, width: 520, height: 'auto',
            layout: 'flow', gap: 10, children: [
              { ...text('title', '{{item.title}}'), width: 520, height: 'auto', fontSize: 72, lineHeight: 1.15 },
              { ...text('price', '{{item.price}}'), width: 520, height: 'auto', fontSize: 93, lineHeight: 1.1 },
            ] },
        ],
      }]))
      const original = structuredClone(source)
      const [expanded] = expandTemplateLayers(source.layers, { [path]: [
        { title: 'Lecturas de tarot intuitivo', price: '$15.00' },
        { title: 'Sesiones de relajación y sanación angelical', price: '$20.00' },
        { title: 'Masaje Holístico relajante', price: '$25.00' },
      ] })
      for (const [index, row] of expanded.children.entries()) {
        const content = row.children[1]
        assert.equal(content.x, 50, 'The decorative star stays beside the content')
        assert.ok(row.height >= content.y + content.height, `${path} must contain the full name and price`)
        assert.ok(row.height >= 180)
        if (index) {
          const previous = expanded.children[index - 1]
          assert.ok(row.y >= previous.y + previous.height + 12, `${path} rows must not overlap`)
        }
      }
      const last = expanded.children.at(-1)
      assert.equal(expanded.height, last.y + last.height)
      assert.deepEqual(source, original)
    }
  }
})

test('repeater grids reserve the tallest item per row and never use negative vertical gaps', () => {
  const [expanded] = expandTemplateLayers([{
    id: 'grid', type: 'repeat', source: '{{items}}', x: 0, y: 0, width: 600,
    height: 'auto', columns: 2, rowHeight: 50, gap: -10,
    children: [{ ...text('title', '{{item.title}}'), width: 100, height: 'auto', fontSize: 40 }],
  }], { items: [
    { title: 'Nombre muy largo que necesita varias líneas' }, { title: 'Dos' },
    { title: 'Tres' }, { title: 'Cuatro' },
  ] })
  const [first, second, third, fourth] = expanded.children
  assert.equal(first.y, second.y)
  assert.equal(second.x, 300)
  assert.equal(third.y, fourth.y)
  assert.ok(third.y >= Math.max(first.height, second.height))
  assert.ok(expanded.height >= fourth.y + fourth.height)
})

test('adaptive groups use runtime text measurements and permit explicit opt-out', () => {
  const measured = []
  const [result] = expandTemplateLayers([categoryHeader()], { category: { title: 'Pollo a la brasa' } }, {
    measureTextSize: (layer) => {
      measured.push(layer)
      return { width: 300, height: typeof layer.width === 'number' ? 108 : 54 }
    },
  })
  assert.equal(result.children[0].width, 340)
  assert.equal(result.children[1].width, 300)
  assert.ok(result.children[0].height >= 108 + 16)
  assert.equal(measured[0].width, 'auto')
  const [fixed] = expandTemplateLayers([categoryHeader({ fitText: false })], { category: { title: 'Texto muy largo para este cartel' } })
  assert.equal(fixed.children[0].width, 220)
  assert.equal(fixed.children[0].height, 58)
  assert.throws(() => parseTemplateDocument(doc([categoryHeader({ contentPaddingX: -1 })])), /negativo/)
})

test('category inventory replaces stale per-template data, preserving brand and local assets', () => {
  const records = [
    { id: 'product', designCategoryId: 'menus', type: 'PRODUCTO', category: 'Hamburguesas', name: 'Clásica', price: 8.5, currency: 'USD', characteristics: ['Carne', 'Queso'], images: ['https://example.com/burger.png'], order: 0 },
    { id: 'service', designCategoryId: 'menus', type: 'SERVICIO', category: 'Servicios', name: 'Entrega', price: 3, currency: 'USD', characteristics: ['Entrega local'], images: [], order: 1 },
  ]
  const source = { brand: { titleFont: 'Poppins' }, assets: { headerLeft: 'data:image/png;base64,abc' }, 'product.title': 'Obsoleto', product: { title: 'Anterior', productList: [{ title: 'Anterior' }] } }
  const both = applyCategoryInventory(source, records, { hasInventory: true, inventoryType: 'BOTH', uniqueItemType: null })
  assert.equal(both.product.productList[0].price, '$8.50')
  assert.equal(both.product.productList[0].features, 'Carne\nQueso')
  assert.equal(both.product.productWithCategories[0].title, 'Hamburguesas')
  assert.equal(both.inventory.inventoryLists.length, 2)
  assert.equal(both.assets.headerLeft, source.assets.headerLeft)
  assert.equal(both.brand.titleFont, 'Poppins')
  assert.equal(both['product.title'], undefined)
  const service = applyCategoryInventory(source, records, { hasInventory: true, inventoryType: 'BOTH', uniqueItemType: 'SERVICE' })
  assert.equal(service.service.name, 'Entrega')
  assert.equal(service.product.productList.length, 0)
  assert.equal(service.inventory.inventoryLists.length, 1)
  both.product.productList[0].characteristics.push('Solo en preview')
  assert.deepEqual(records[0].characteristics, ['Carne', 'Queso'])
  assert.equal(source.product.title, 'Anterior')
})

test('layers can move above/below siblings without changing properties or the original', () => {
  const layers = [text('a'), text('b'), text('c')]
  assert.deepEqual(reorderTemplateLayer(layers, 'a', 1).map((layer) => layer.id), ['b', 'a', 'c'])
  const moved = moveTemplateLayer(layers, 'a', 'c', 'above')
  assert.deepEqual(moved.map((layer) => layer.id), ['b', 'c', 'a'])
  assert.equal(moved[2], layers[0])
  assert.deepEqual(moveTemplateLayer(moved, 'a', 'b', 'below').map((layer) => layer.id), ['a', 'b', 'c'])
  assert.deepEqual(layers.map((layer) => layer.id), ['a', 'b', 'c'])
  assert.equal(reorderTemplateLayer(layers, 'c', 1), layers)
})

test('nested list layers reorder inside their own parent and survive save/reload', () => {
  const parsed = parseTemplateDocument(doc([{
    id: 'list', type: 'list', source: '{{items}}',
    itemTemplate: { layers: [{ id: 'content', type: 'group', layout: 'flow', height: 'auto', gap: 8,
      layers: [text('title'), text('features'), text('price')],
    }] },
  }, text('unrelated')]))
  const moved = reorderTemplateLayer(parsed.layers, 'price', -1)
  const saved = parseTemplateDocument({ ...parsed, layers: moved })
  assert.deepEqual(saved.layers[0].children[0].children.map((layer) => layer.id), ['title', 'price', 'features'])
  assert.equal(moved[1], parsed.layers[1])
  assert.deepEqual(parsed.layers[0].children[0].children.map((layer) => layer.id), ['title', 'features', 'price'])
  const rendered = expandTemplateLayers(saved.layers, { items: [{}] })[0].children[0].children[0].children
  assert.ok(rendered[1].y > rendered[0].y)
  assert.ok(rendered[2].y > rendered[1].y)
})

test('layer ordering protects the background, locked parents and parent boundaries', () => {
  const layers = [
    { id: 'background', type: 'rect', x: 0, y: 0, width: 100, height: 100 },
    { id: 'locked', type: 'group', locked: true, children: [text('locked-a'), text('locked-b')] },
    { id: 'group', type: 'group', children: [text('a'), text('b')] },
    { ...text('fixed'), locked: true },
  ]
  assert.equal(reorderTemplateLayer(layers, 'background', 1), layers)
  assert.equal(moveTemplateLayer(layers, 'group', 'background', 'below'), layers)
  assert.equal(reorderTemplateLayer(layers, 'locked-a', 1), layers)
  assert.equal(reorderTemplateLayer(layers, 'fixed', -1), layers)
  assert.equal(moveTemplateLayer(layers, 'a', 'locked-a', 'above'), layers)
  assert.equal(moveTemplateLayer(layers, 'a', 'group', 'above'), layers)
})

const template = (overrides = {}) => ({
  name: 'Plantilla de prueba', description: '', categoryId: 'category-id',
  modality: 'BOTH', hasInventory: false, inventoryType: null,
  uniqueProductService: false, uniqueItemType: null,
  document: parseTemplateDocument(doc()), sampleData: {}, ...overrides,
})

const serviceListDocument = (inventoryLimits) => parseTemplateDocument({
  ...doc([{
    id: 'service-list', type: 'list', x: 430, y: 585, width: 570, height: 'auto',
    source: '{{service.serviceList}}', layout: 'flow', direction: 'horizontal', itemAlias: 'service', gap: 36,
    children: [{ id: 'service-content', type: 'group', x: 0, y: 0, width: 520, height: 'auto', layout: 'flow',
      children: [{ ...text('service-title', '{{service.title}}'), width: 520 }, text('service-price', '{{service.price}}')],
    }],
  }]),
  ...(inventoryLimits ? { inventoryLimits } : {}),
})
const serviceRecords = (count) => Array.from({ length: count }, (_, index) => ({
  name: `Servicio ${String(index + 1).padStart(3, '0')}`, title: `Servicio ${String(index + 1).padStart(3, '0')}`,
  price: `$${index + 1}.00`, type: 'SERVICIO',
}))
const inventoryConfig = { hasInventory: true, inventoryType: 'BOTH', uniqueItemType: null }

test('the esoteric serviceList source renders dummy serviceLists with either alias, including flat keys', () => {
  const services = serviceRecords(2)
  for (const data of [
    { service: { serviceLists: services } }, { service: { serviceList: services } },
    { 'service.serviceLists': services }, { 'service.serviceList': services },
  ]) {
    const configured = configureTemplateInventory(data, inventoryConfig)
    assert.deepEqual(configured.service.serviceList, services)
    assert.deepEqual(configured.service.serviceLists, services)
    const svg = renderTemplateDocument(serviceListDocument(), data)
    assert.match(svg, /Servicio 001/)
    assert.match(svg, /Servicio 002/)
    assert.match(svg, /\$1.00/)
    assert.doesNotMatch(svg, /\{\{service\.(title|price)\}\}/)
  }
})

test('optional product/service maxima survive JSON reload and reject invalid limits', () => {
  const parsed = serviceListDocument({ products: 2, services: 3 })
  assert.deepEqual(parseTemplateDocument(JSON.parse(JSON.stringify(parsed))).inventoryLimits, { products: 2, services: 3 })
  assert.equal(serviceListDocument().inventoryLimits, undefined)
  assert.deepEqual(serviceListDocument({ products: null, services: null }).inventoryLimits, { products: null, services: null })
  for (const bad of [0, -1, 1.5, '3', 1001, NaN, Infinity]) {
    assert.throws(() => serviceListDocument({ services: bad }), /máximo de servicios/)
  }
  assert.throws(() => parseTemplateDocument({ ...doc(), inventoryLimits: [] }), /inventoryLimits/)
})

test('independent maxima limit all aliases and categories without deleting any source records', () => {
  const products = Array.from({ length: 5 }, (_, index) => ({ name: `Producto ${index}`, category: index < 3 ? 'A' : 'B', type: 'PRODUCTO' }))
  const services = serviceRecords(5)
  const data = { product: { productList: products }, service: { serviceLists: services }, 'service.serviceList': services }
  const before = JSON.stringify(data)
  const limited = configureTemplateInventory(data, inventoryConfig, { products: 2, services: 3 })
  assert.equal(limited.product.productList.length, 2)
  assert.equal(limited.product.productLists.length, 2)
  assert.equal(limited.product.productWithCategories.length, 1)
  assert.equal(limited.product.productWithCategories[0].products.length, 2)
  assert.equal(limited.service.serviceList.length, 3)
  assert.equal(limited.service.serviceLists.length, 3)
  assert.equal(limited['service.serviceList'].length, 3)
  assert.equal(limited.inventory.inventoryLists.length, 5)
  assert.equal(JSON.stringify(data), before)
  assert.equal(configureTemplateInventory(data, inventoryConfig).inventory.inventoryLists.length, 10)
  assert.equal(configureTemplateInventory(data, inventoryConfig, { products: null, services: null }).inventory.inventoryLists.length, 10)
  assert.equal(configureTemplateInventory(data, { ...inventoryConfig, uniqueItemType: 'SERVICE' }, { services: 3 }).service.serviceList.length, 1)
})

test('no implicit 20/100-item cutoff remains when the template has no maximum', () => {
  const source = serviceListDocument()
  const data = { service: { serviceLists: serviceRecords(120) } }
  const svg = renderTemplateDocument(source, data)
  assert.equal((svg.match(/Servicio \d{3}/g) ?? []).length, 120)
  assert.match(svg, /Servicio 120/)
  const limited = renderTemplateDocument({ ...source, inventoryLimits: { services: 3 } }, data)
  assert.equal((limited.match(/Servicio \d{3}/g) ?? []).length, 3)
  assert.doesNotMatch(limited, /Servicio 004/)
  const noLayerLimit = parseTemplateDocument({ ...source, layers: [{ ...source.layers[0], limit: null }] })
  assert.equal((renderTemplateDocument(noLayerLimit, data).match(/Servicio \d{3}/g) ?? []).length, 120)
})

test('publication freezes the service maximum but retains all dummy rows for future changes', async () => {
  const input = template({
    hasInventory: true, inventoryType: 'SERVICES', document: serviceListDocument({ services: 3 }),
    sampleData: { service: { serviceLists: serviceRecords(5) } },
    exportConfiguration: { version: 1, print: null, image: null, social: { story: true, post: false } },
  })
  const published = await createPublishedTemplatePreview(input, async () => { throw new Error('No images to upload') })
  assert.equal(published.document.layers[0].children.length, 3)
  assert.equal(published.sampleData.service.serviceList.length, 5)
  assert.equal(published.sampleData.service.serviceLists.length, 5)
  assert.equal(published.templateDocument.inventoryLimits.services, 3)
  assert.equal(input.sampleData.service.serviceLists.length, 5)
  const restored = parseTemplateDocument(JSON.parse(JSON.stringify(published.templateDocument)))
  restored.inventoryLimits.services = null
  assert.equal((renderTemplateDocument(restored, published.sampleData).match(/Servicio \d{3}/g) ?? []).length, 5)
})

test('configuration validates modality, inventory and compatible unique modes', () => {
  for (const modality of ['PHYSICAL', 'DIGITAL', 'BOTH']) assert.doesNotThrow(() => validateTemplateConfiguration(template({ modality })))
  for (const inventoryType of ['PRODUCTS', 'SERVICES', 'BOTH']) {
    assert.doesNotThrow(() => validateTemplateConfiguration(template({ hasInventory: true, inventoryType })))
  }
  assert.doesNotThrow(() => validateTemplateConfiguration(template({ hasInventory: true, inventoryType: 'SERVICES', uniqueProductService: true, uniqueItemType: 'SERVICE' })))
  assert.throws(() => validateTemplateConfiguration(template({ modality: 'OTHER' })), /Física/)
  assert.throws(() => validateTemplateConfiguration(template({ inventoryType: 'BOTH' })), /Activa/)
  assert.throws(() => validateTemplateConfiguration(template({ hasInventory: true })), /tipo de inventario/)
  assert.throws(() => validateTemplateConfiguration(template({ hasInventory: true, inventoryType: 'PRODUCTS', uniqueProductService: true, uniqueItemType: 'SERVICE' })), /no coincide/)
})

test('inventory configuration filters all aliases and supports a single service', () => {
  const source = {
    product: { productList: [{ name: 'Clásica', category: 'Hamburguesas' }, { name: 'BBQ', category: 'Hamburguesas' }] },
    service: { serviceLists: [{ name: 'Catering', type: 'SERVICIO' }, { name: 'Entrega', type: 'SERVICIO' }] },
  }
  const result = configureTemplateInventory(source, { hasInventory: true, inventoryType: 'BOTH', uniqueItemType: 'SERVICE' })
  assert.equal(result.product.productList.length, 0)
  assert.equal(result.product.productLists.length, 0)
  assert.equal(result.product.productWithCategories.length, 0)
  assert.equal(result.service.serviceLists.length, 1)
  assert.equal(result.service.name, 'Catering')
  assert.equal(result.inventory.inventoryLists.length, 1)
  assert.equal(source.product.productList.length, 2)
  const noInventory = configureTemplateInventory(source, { hasInventory: false, inventoryType: null, uniqueItemType: null })
  assert.deepEqual(noInventory.inventory.inventoryLists, [])
})

test('publication uploads local images once, freezes resolved styling, and preserves the editable draft', async () => {
  const image = 'data:image/png;base64,aGVsbG8='
  const input = template({
    exportConfiguration: { version: 1, print: null, image: null, social: { story: true, post: false } },
    document: parseTemplateDocument(doc([
      { ...text('heading', '{{brand.name}}'), fontFamily: '{{brand.titleFont}}', fill: '{{brand.color0}}' },
      { id: 'left', type: 'image', src: '{{assets.headerLeft}}' },
      { id: 'logo', type: 'image', src: '{{brand.logoUrl}}', isLogo: true },
      { id: 'fixed', type: 'image', src: 'https://example.com/fixed.png' },
    ])),
    sampleData: { brand: { name: 'Mi negocio', titleFont: 'Roboto', color0: '#ff0000', logoUrl: image }, assets: { headerLeft: image } },
  })
  const uploads = []
  const snapshot = await createPublishedTemplatePreview(input, async (file) => {
    uploads.push(file)
    return 'https://example.com/storage/image.png'
  })
  assert.equal(uploads.length, 1)
  assert.equal(uploads[0].type, 'image/png')
  assert.equal(snapshot.document.layers[0].fontFamily, 'Roboto')
  assert.equal(snapshot.document.layers[0].fill, '#ff0000')
  assert.equal(snapshot.document.layers[0].text, 'Mi negocio')
  assert.equal(snapshot.document.layers[1].src, 'https://example.com/storage/image.png')
  assert.equal(snapshot.document.layers[2].src, 'https://example.com/storage/image.png')
  assert.equal(snapshot.templateDocument.layers[1].src, '{{assets.headerLeft}}')
  assert.equal(snapshot.configuration.modality, 'BOTH')
  assert.equal(JSON.stringify(snapshot).includes('data:image/'), false)
  assert.equal(input.sampleData.assets.headerLeft, image)
  assert.equal(input.document.layers[0].text, '{{brand.name}}')
  input.sampleData.brand.color0 = '#000000'
  assert.equal(snapshot.document.layers[0].fill, '#ff0000')
  assert.equal(snapshot.sampleData.brand.color0, '#ff0000')
})

test('publication aborts when a local image cannot be uploaded', async () => {
  await assert.rejects(createPublishedTemplatePreview(template({
    exportConfiguration: { version: 1, print: null, image: null, social: { story: true, post: false } },
    sampleData: { assets: { headerLeft: 'data:image/png;base64,aGVsbG8=' } },
  }), async () => { throw new Error('Storage unavailable') }), /Storage unavailable/)
})

test('background fits the sheet on import and resize, without changing other layers', () => {
  const input = doc([
    { id: 'background', type: 'rect', x: 40, y: 20, width: 500, height: 300, scaleX: 2, scaleY: 3, rotation: 45, fill: '#123456' },
    { id: 'decoration', type: 'rect', x: 10, y: 30, width: 50, height: 70 },
  ])
  const parsed = parseTemplateDocument(input)
  assert.deepEqual([parsed.layers[0].x, parsed.layers[0].y, parsed.layers[0].width, parsed.layers[0].height], [0, 0, 1080, 1920])
  const resized = fitTemplateBackground({ ...parsed, width: 800, height: 2500 })
  assert.deepEqual([resized.layers[0].width, resized.layers[0].height, resized.layers[0].scaleX, resized.layers[0].scaleY, resized.layers[0].rotation], [800, 2500, 1, 1, 0])
  assert.equal(resized.layers[0].fill, '#123456')
  assert.deepEqual(resized.layers[1], parsed.layers[1])
  assert.equal(input.layers[0].width, 500)
})

test('image bindings remain editable and preview uploads survive switching modes', () => {
  const parsed = parseTemplateDocument(doc([
    { id: 'left', type: 'image', src: '{{assets.headerLeft}}' },
    { id: 'right', type: 'image', src: '{{assets.headerRight}}' },
    { id: 'logo', type: 'image', src: '{{brand.logoUrl}}', isLogo: true },
    { id: 'fixed', type: 'image', src: 'https://example.com/fixed.png' },
  ]))
  const data = { assets: { headerLeft: 'data:image/png;base64,bGVmdA==', headerRight: 'data:image/png;base64,cmlnaHQ=' }, brand: { logoUrl: 'https://example.com/logo.png' } }
  const edit = () => expandTemplateLayers(parsed.layers, data, { preserveImageBindings: true, preserveLogoBindings: true })
  const preview = () => expandTemplateLayers(parsed.layers, data, { preserveImageBindings: false, preserveLogoBindings: false })
  assert.equal(preview()[0].src, data.assets.headerLeft)
  assert.deepEqual(edit().map((layer) => layer.src), parsed.layers.map((layer) => layer.src))
  assert.equal(preview()[1].src, data.assets.headerRight)
  assert.equal(preview()[2].src, data.brand.logoUrl)
  assert.equal(preview()[3].src, 'https://example.com/fixed.png')
  assert.equal(data.assets.headerLeft, 'data:image/png;base64,bGVmdA==')
})

test('preview maps existing inventory characteristics and category names to template tags', () => {
  const parsed = parseTemplateDocument(doc([
    text('category', '{{category.title}}'),
    { id: 'products', type: 'list', source: '{{product.productList}}', children: [text('features', '{{product.features}}')] },
  ]))
  const data = { product: { productList: [{
    title: 'Hamburguesa clásica', category: 'Hamburguesas',
    characteristics: ['Pan artesanal', { texto: 'Carne de res' }, { text: 'Queso cheddar' }],
  }] } }
  const rendered = expandTemplateLayers(parsed.layers, data)
  assert.equal(rendered[0].text, 'Hamburguesas')
  assert.equal(rendered[1].children[0].children[0].text, 'Pan artesanal\nCarne de res\nQueso cheddar')
  assert.equal(data.product.productList[0].features, undefined)
  const authoring = expandTemplateLayers(parsed.layers, data, { preserveTextBindings: true })
  assert.equal(authoring[0].text, '{{category.title}}')
  assert.equal(authoring[1].children[0].children[0].text, '{{product.features}}')
  const explicit = expandTemplateLayers(parsed.layers, { ...data, category: { title: 'Especiales' } })
  assert.equal(explicit[0].text, 'Especiales')
})

test('nested category groups expose name as title without replacing explicit features', () => {
  const layers = parseTemplateDocument(doc([{
    id: 'categories', type: 'list', source: '{{groups}}', children: [
      text('category', '{{category.title}}'),
      { id: 'products', type: 'list', source: '{{item.products}}', children: [text('features', '{{product.features}}')] },
    ],
  }])).layers
  const rendered = expandTemplateLayers(layers, { groups: [{
    name: 'Servicios', products: [{ features: 'Atención personalizada', characteristics: ['Otro valor'] }],
  }] })
  const children = rendered[0].children[0].children
  assert.equal(children[0].text, 'Servicios')
  assert.equal(children[1].children[0].children[0].text, 'Atención personalizada')
})

test('authoring preserves text bindings in nested products; preview resolves them', () => {
  const parsed = parseTemplateDocument(doc([{
    id: 'products', type: 'list', source: '{{products}}', children: [
      text('name', '{{product.title}}'), text('price', '{{product.price}}'),
    ],
  }]))
  const data = { products: [{ title: 'Hamburguesa clásica', price: '$8.50' }] }
  const authoring = expandTemplateLayers(parsed.layers, data, { preserveTextBindings: true })
  const preview = expandTemplateLayers(parsed.layers, data, { preserveTextBindings: false })
  assert.equal(authoring[0].children[0].children[0].text, '{{product.title}}')
  assert.equal(authoring[0].children[0].children[1].text, '{{product.price}}')
  assert.equal(preview[0].children[0].children[0].text, 'Hamburguesa clásica')
  assert.equal(preview[0].children[0].children[1].text, '$8.50')
  assert.equal(parsed.layers[0].children[0].text, '{{product.title}}')
})

test('inspector edits survive reparsing legacy layers and itemTemplate aliases', () => {
  const parsed = parseTemplateDocument(doc([{
    id: 'list', type: 'list', source: '{{items}}',
    itemTemplate: { layout: 'flow', layers: [{
      id: 'group', type: 'group', layers: [text('title')],
    }] },
  }]))
  const edited = { ...parsed, layers: mapTemplateLayer(parsed.layers, 'title', { fontSize: 60, align: 'center' }) }
  const saved = parseTemplateDocument(edited)
  const title = saved.layers[0].children[0].children[0]
  assert.equal(title.fontSize, 60)
  assert.equal(title.align, 'center')
  assert.equal(saved.layers[0].itemTemplate, undefined)
  assert.equal(saved.layers[0].children[0].layers, undefined)
})

test('nested flow places features below titles and prices beside content; rows grow with font size', () => {
  const parsed = parseTemplateDocument(doc([{
    id: 'list', type: 'list', source: '{{items}}', height: 'auto', gap: 20,
    itemTemplate: { layout: 'flow', gap: 10, layers: [{
      id: 'row', type: 'group', layout: 'flow', direction: 'horizontal', height: 'auto', gap: 30,
      layers: [{
        id: 'content', type: 'group', layout: 'flow', direction: 'vertical', width: 400, height: 'auto', gap: 8,
        layers: [{ ...text('title', '{{item.title}}'), width: 400, height: 'auto' }, { ...text('features', '{{item.description}}'), width: 400, height: 'auto' }],
      }, { ...text('price'), width: 100 }],
    }] },
  }]))
  const data = { items: [{ title: 'Hamburguesa', description: 'Carne y vegetales' }, { title: 'BBQ', description: 'Salsa BBQ' }] }
  const before = expandTemplateLayers(parsed.layers, data)[0]
  const row = before.children[0].children[0]
  assert.equal(row.children[1].x, 430)
  const [title, features] = row.children[0].children
  assert.ok(features.y >= title.fontSize * 1.2 + 8)
  const after = expandTemplateLayers(mapTemplateLayer(parsed.layers, 'title', { fontSize: 80 }), data)[0]
  assert.ok(after.children[1].y > before.children[1].y)
  assert.ok(after.children[0].children[0].children[0].children[1].y > features.y)
})

test('imports home.html format, preserving metatags and extra declarative properties', () => {
  const input = doc([{ ...text('title'), fill: '{{brand.primaryColor}}', fontStyle: '900', productSlot: 1 }])
  const parsed = parseTemplateDocument(input)
  assert.equal(parsed.version, 1)
  assert.equal(parsed.background, '#FFFFFF')
  assert.equal(parsed.layers[0].fill, '{{brand.primaryColor}}')
  assert.equal(parsed.layers[0].productSlot, 1)
  parsed.layers[0].text = 'edited'
  assert.equal(input.layers[0].text, '{{product.price}}')
})

test('rejects unsupported versions, types, unsafe numbers and invalid repeaters', () => {
  assert.throws(() => parseTemplateDocument({ ...doc(), version: 2 }), /Versión/)
  assert.throws(() => parseTemplateDocument({ ...doc(), width: 9000 }), /width/)
  assert.throws(() => parseTemplateDocument(doc([{ ...text('bad'), type: 'html' }])), /Tipo/)
  assert.throws(() => parseTemplateDocument(doc([{ ...text('bad'), x: Infinity }])), /número/i)
  assert.throws(() => parseTemplateDocument(doc([{ ...text('bad'), opacity: 2 }])), /opacity/)
  assert.throws(() => parseTemplateDocument(doc([{ id: 'bad', type: 'repeat', source: '{{items}}', columns: 0 }])), /columns/)
  assert.throws(() => parseTemplateDocument(doc([{ id: 'bad', type: 'repeat' }])), /source/)
  assert.throws(() => parseTemplateDocument(doc([{ ...text('bad'), fill: [] }])), /fill/)
  assert.throws(() => parseTemplateDocument(doc(Array.from({ length: 501 }, (_, i) => text(`t${i}`)))), /500 capas/)
})

test('resolves flat/nested values and retains unknown tags, zero, false and empty strings', () => {
  const data = { 'brand.color0': '#000000', brand: { name: 'Marca' }, product: { price: 0, active: false, description: '' } }
  assert.equal(resolveTemplateString('{{brand.name}} / {{brand.color0}} / {{product.price}} / {{product.active}} / {{product.description}} / {{missing}}', data), 'Marca / #000000 / 0 / false /  / {{missing}}')
  assert.equal(resolveTemplateString('{{product}}', data), '{{product}}')
  assert.equal(templateValue(data, 'constructor.name'), undefined)
  assert.equal(templateValue({ list: [{ name: 'A' }] }, 'list.0.name'), 'A')
})

test('rejects prototype keys and non-object sample data', () => {
  assert.throws(() => parseTemplateData([]), /objeto JSON/)
  assert.throws(() => parseTemplateData(JSON.parse('{"__proto__":{"bad":1}}')), /Clave/)
  assert.throws(() => parseTemplateDocument(doc([JSON.parse('{"id":"bad","type":"text","constructor":{}}')])), /Clave/)
})

test('repeats products/services with grid, max items and independent row context', () => {
  const data = { 'product.price': '$999', items: [{ name: 'Producto', price: 5 }, { name: 'Servicio', price: 25 }, { name: 'Other', price: 1 }] }
  const layers = [{ id: 'list', type: 'repeat', x: 10, y: 20, width: 600, height: 500, source: '{{items}}', columns: 2, gap: 20, rowHeight: 100, limit: 2, children: [text('name', '{{item.name}}: {{product.price}} / {{service.price}}')] }]
  const original = JSON.stringify(layers)
  const rendered = expandTemplateLayers(layers, data)
  assert.equal(rendered[0].type, 'group')
  assert.equal(rendered[0].children.length, 2)
  assert.equal(rendered[0].children[1].x, 310)
  assert.equal(rendered[0].children[0].children[0].text, 'Producto: 5 / 5')
  assert.equal(rendered[0].children[1].children[0].text, 'Servicio: 25 / 25')
  assert.equal(JSON.stringify(layers), original)
  assert.deepEqual(repeatItems('{{missing}}', data), [])
})

test('supports category groups with a nested product repeater', () => {
  const data = { product: { productWithCategories: [{ name: 'Burgers', products: [{ name: 'Clásica', price: 8 }] }, { name: 'Pizzas', products: [{ name: 'Margarita', price: 11 }] }] } }
  const layers = [{
    id: 'categories', type: 'repeat', x: 0, y: 0, source: '{{product.productWithCategories}}',
    children: [text('category-title', '{{category.name}}'), {
      id: 'products', type: 'repeat', x: 0, y: 60, source: '{{item.products}}',
      children: [text('product', '{{category.name}} / {{item.name}}: {{item.price}}')],
    }],
  }]
  const expanded = expandTemplateLayers(layers, data)
  assert.equal(expanded[0].children[0].children[0].text, 'Burgers')
  assert.equal(expanded[0].children[1].children[1].children[0].children[0].text, 'Pizzas / Margarita: 11')
})

test('normalizes reusable itemTemplate ids while keeping document ids unique', () => {
  const input = doc([{
    id: 'product-list', type: 'list', x: 0, y: 0, width: 800, height: 600,
    source: '{{products}}', itemTemplate: {
      width: 800, height: 'auto', layout: 'flow', layers: [
        text('product-title', '{{item.title}}'),
        text('product-description', '{{item.description}}'),
      ],
    },
  }])
  const parsed = parseTemplateDocument(input)
  assert.equal(parsed.layers[0].children[0].id, 'product-title')
  const duplicated = parseTemplateDocument(doc([{
    id: 'invalid-list', type: 'list', x: 0, y: 0, source: '{{products}}',
    itemTemplate: { layers: [text('same'), text('same')] },
  }]))
  assert.equal(duplicated.layers[0].children[1].id, 'same__2')
})

test('bounds expanded nodes even with nested inventories', () => {
  const items = Array.from({ length: 100 }, (_, i) => ({ name: `Item ${i}` }))
  const nested = (depth) => depth ? [{ id: `level${depth}`, type: 'repeat', x: 0, y: 0, source: '{{items}}', limit: 100, children: nested(depth - 1) }] : [text('leaf', '{{item.name}}')]
  const result = expandTemplateLayers(nested(5), { items })
  const count = (layers) => layers.reduce((total, layer) => total + 1 + count(layer.children ?? []), 0)
  assert.ok(count(result) <= 2000)
})

test('collects tags and updates nested layers without mutating the original', () => {
  const original = parseTemplateDocument(doc([{ id: 'group', type: 'group', children: [text('price')] }]))
  const updated = mapTemplateLayer(original.layers, 'price', { text: '{{service.price}}' })
  assert.equal(original.layers[0].children[0].text, '{{product.price}}')
  assert.equal(updated[0].children[0].text, '{{service.price}}')
  assert.deepEqual(collectTemplateTags(original), ['product.price'])
})

test('restricts image URLs to http(s), relative URLs and image data', () => {
  for (const src of ['https://example.com/a.png', '/images/a.png', './a.png', 'data:image/png;base64,aaa', 'data:image/svg+xml,%3Csvg']) assert.equal(safeImageSource(src), src)
  for (const src of ['javascript:alert(1)', 'file:///etc/passwd', '//other.test/a', 'data:text/html,abc', '{{product.image}}']) assert.equal(safeImageSource(src), undefined)
})
