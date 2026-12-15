import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resetDesignImage, resetDesignTextLineHeights, resetDesignTypography, updateDesignBranding } from '../src/helpers/designBranding.ts'
import { changeDesignTextFont, changeDesignTextVariant, getDesignTextLineHeights, getFontVariantLabel, hasDesignPriceBindings, resolveDesignTextVariants } from '../src/helpers/designText.ts'
import { applyDesignImageOverrides, getEditableDesignImages, isSvgImage } from '../src/helpers/designImages.ts'
import { expandTemplateLayers, parseTemplateDocument } from '../src/helpers/templateDocument.ts'
import { buildDesignArtwork, buildDesignDocument, mobileDesignArtworkOptions } from '../src/helpers/designDocument.ts'
import { designPositionPatch, getDesignPositionLayers } from '../src/helpers/designPosition.ts'
import { createDocumentSaveQueue } from '../src/helpers/documentSaveQueue.ts'
import { SaveDesignDocument } from '../src/data/useCases/SaveDesignDocument.ts'
import { Router, RoutePath } from '../src/ui/routers/Router.ts'
import { getEditableDesignTexts, updateDesignTextValue } from '../src/helpers/designTextContent.ts'

const document = () => ({
  version: 1, width: 1080, height: 1528, background: '{{brand.color0}}',
  layers: [
    { id: 'text', type: 'text', x: 0, y: 0, text: 'Texto', fill: '{{brand.color1}}' },
    { id: 'logo', type: 'image', x: 0, y: 0, width: 100, height: 100, src: '{{brand.logoUrl}}', isLogo: true },
  ],
})

test('editable text content discovers only actual text.* bindings, deduplicates nested layers and reads published values', () => {
  const source = parseTemplateDocument({ ...document(), layers: [
    { id: 'title', type: 'text', x: 0, y: 0, text: 'Hola {{ text.title }} y {{text.custom.offer}}' },
    { id: 'literal', type: 'text', x: 0, y: 0, text: 'Fijo {{brand.name}} {{product.name}} {{text.__proto__.bad}}' },
    { id: 'image', type: 'image', x: 0, y: 0, src: '{{text.notText}}' },
    { id: 'group', type: 'group', x: 0, y: 0, children: [
      { id: 'subtitle', type: 'text', x: 0, y: 0, text: '{{text.subtitle}} {{text.title}}' },
      { id: 'list', type: 'list', x: 0, y: 0, source: 'items', itemTemplate: {
        layers: [{ id: 'paragraph', type: 'text', x: 0, y: 0, text: '{{text.paragraph0}}' }],
      } },
    ] },
  ] })
  const data = { text: { title: 'Título actual', subtitle: 'Subtítulo anidado', paragraph0: 'Primera\nSegunda', custom: { offer: 'Oferta' } }, 'text.subtitle': 'Valor plano' }
  const texts = getEditableDesignTexts(source, data)
  assert.deepEqual(texts.map((text) => [text.path, text.value]), [
    ['text.title', 'Título actual'], ['text.custom.offer', 'Oferta'],
    ['text.subtitle', 'Valor plano'], ['text.paragraph0', 'Primera\nSegunda'],
  ])
  assert.equal(texts.at(-1).multiline, true)
  assert.deepEqual(getEditableDesignTexts(document()), [])
  const blank = updateDesignTextValue(source, 'text.title', '')
  assert.equal(getEditableDesignTexts(blank, data)[0].value, '')
  assert.equal(updateDesignTextValue(source, 'text.unknown', 'No'), source)
  assert.equal(updateDesignTextValue(source, 'brand.name', 'No'), source)
})

test('text values survive save/reload, render escaped in all design views and leave frozen snapshots untouched', () => {
  const source = parseTemplateDocument({ ...document(), layers: [
    { id: 'title', type: 'text', x: 0, y: 0, width: 1000, fontSize: 20, text: '{{text.title}}' },
    { id: 'subtitle', type: 'text', x: 0, y: 50, width: 1000, text: '{{text.subtitle}}' },
  ] })
  const previewDocument = { templateDocument: source, sampleData: { 'text.title': 'Original plano', text: { subtitle: 'Original anidado' } } }
  const before = structuredClone(previewDocument)
  let changed = updateDesignTextValue(source, 'text.title', '<script> & nuevo')
  changed = parseTemplateDocument(JSON.parse(JSON.stringify(updateDesignTextValue(changed, 'text.subtitle', ''))))
  assert.deepEqual(changed.layers, source.layers)
  assert.deepEqual(getEditableDesignTexts(changed, previewDocument.sampleData).map((text) => text.value), ['<script> & nuevo', ''])
  const design = { document: changed, previewDocument }
  for (const html of [buildDesignArtwork(design), buildDesignDocument(design, { mobileTypography: true })]) {
    assert.match(html, /&lt;script&gt; &amp; nuevo/)
    assert.doesNotMatch(html, /<script>|Original plano|Original anidado|\{\{text\./)
  }
  assert.match(buildDesignArtwork(design, { preview: true }), /Original plano/)
  assert.deepEqual(previewDocument, before)
  for (const invalid of [null, [], { 'brand.name': 'No' }, { 'text.__proto__.x': 'No' }, { 'text.constructor': 'No' }, { 'text.title': 123 }]) {
    assert.throws(() => updateDesignBranding(source, { textValues: invalid }))
  }
})

test('price color controls require actual visible price tags, not saved colors or layer names', () => {
  const source = document()
  source.brandOverrides = { textColors: { price: '#D1020B' } }
  assert.equal(hasDesignPriceBindings(source), false)
  source.layers.push({ id: 'product-price', type: 'text', text: 'Escanea el QR' })
  assert.equal(hasDesignPriceBindings(source), false)
  for (const namespace of ['product', 'service', 'item', 'inventory']) {
    for (const field of ['price', 'priceLocal']) {
      const nested = { ...source, layers: [{ id: 'list', type: 'list', children: [
        { id: 'arbitrary', type: 'text', text: `{{ ${namespace}.${field} }}` },
      ] }] }
      assert.equal(hasDesignPriceBindings(nested), true)
      assert.equal(hasDesignPriceBindings({ ...nested, layers: [{ ...nested.layers[0], visible: false }] }), false)
    }
  }
  assert.equal(hasDesignPriceBindings({ ...source, layers: [
    { id: 'image', type: 'image', src: '{{product.price}}' },
    { id: 'hidden', type: 'text', text: '{{product.price}}', visible: false },
  ] }), false)
})

test('logo and palette changes modify only the document and preserve reusable bindings', () => {
  const source = document()
  const original = structuredClone(source)
  const colors = ['#aa0000', '#bb0000', '#cc0000']
  const changed = updateDesignBranding(source, { colors, logoUrl: 'https://example.com/selected-logo.png' })
  colors[0] = '#000000'
  assert.deepEqual(source, original)
  assert.equal(changed.brandOverrides.colors[0], '#aa0000')
  assert.deepEqual(changed.layers, source.layers)
  assert.equal(changed.layers[1].src, '{{brand.logoUrl}}')
  assert.deepEqual(parseTemplateDocument(changed).brandOverrides, changed.brandOverrides)
  const changedAgain = updateDesignBranding(changed, { colors: ['#000000'] })
  assert.equal(changedAgain.brandOverrides.logoUrl, changed.brandOverrides.logoUrl)
})

test('runtime renders design-specific choices instead of account defaults, but frozen preview is unchanged', () => {
  const source = document()
  const preview = { templateDocument: source, sampleData: { brand: { color0: '#111111', color1: '#ffffff', logoUrl: 'https://example.com/demo.png' } } }
  const frozen = structuredClone(preview)
  const design = { document: updateDesignBranding(source, {
    colors: ['#123456', '#654321'], logoUrl: 'https://example.com/selected-logo.png',
  }), previewDocument: preview, hasInventory: false }
  const options = { useBusinessBranding: true, colors: ['#abcdef', '#fedcba'], logoUrl: 'https://example.com/business-logo.png', products: [] }
  const html = buildDesignArtwork(design, options)
  assert.match(html, /fill="#123456"/)
  assert.match(html, /fill="#654321"/)
  assert.match(html, /selected-logo.png/)
  assert.doesNotMatch(html, /business-logo.png|fill="#abcdef"/)
  const thumbnail = buildDesignArtwork(design, { preview: true })
  assert.match(thumbnail, /demo.png/)
  assert.doesNotMatch(thumbnail, /selected-logo.png/)
  assert.deepEqual(preview, frozen)
  assert.deepEqual(options.colors, ['#abcdef', '#fedcba'])
})

test('invalid palettes and unsafe logo URLs cannot be persisted', () => {
  for (const patch of [
    { colors: ['red;display:none'] }, { colors: [] }, { colors: Array(25).fill('#111111') },
    { logoUrl: 'javascript:alert(1)' }, { logoUrl: 42 },
  ]) assert.throws(() => updateDesignBranding(document(), patch))
})

const textDocument = () => ({
  ...document(),
  layers: [{
    id: 'flow', type: 'group', x: 0, y: 0, width: 600, height: 'auto', layout: 'flow', gap: 10,
    children: ['title', 'subtitle', 'body'].map((role, index) => ({
      id: `example-${role}`, type: 'text', x: 0, y: 0, width: 600, height: 'auto',
      text: 'Primera línea\nSegunda línea', fontFamily: `{{brand.${role}Font}}`,
      fontSize: 20, fontStyle: index === 1 ? '700 italic' : '400', lineHeight: 1.2 + index * 0.1,
    })),
  }],
})

test('text weight and line spacing persist independently per role without mutating template layers or other overrides', () => {
  const source = updateDesignBranding(textDocument(), { colors: ['#123456'], textScales: { body: 1.2 } })
  const before = structuredClone(source)
  const patch = { textWeights: { title: 700, subtitle: 500, body: 400 }, textLineHeights: { title: 1, subtitle: 1.5, body: 1.8 } }
  const changed = updateDesignBranding(source, patch)
  const restored = parseTemplateDocument(JSON.parse(JSON.stringify(changed)))
  assert.deepEqual(restored.brandOverrides, { ...source.brandOverrides, ...patch })
  assert.deepEqual(restored.layers, source.layers)
  patch.textLineHeights.body = 2
  assert.equal(changed.brandOverrides.textLineHeights.body, 1.8)
  assert.deepEqual(source, before)
})

test('weight and interlineado validation rejects unsafe, unknown and out-of-range values but accepts old documents', () => {
  assert.doesNotThrow(() => parseTemplateDocument(textDocument()))
  for (const key of ['textWeights', 'textLineHeights']) {
    for (const invalid of [null, [], '700', { title: NaN }, { body: Infinity }, { body: '1.2' }, { price: 1 }, { unknown: 1 }]) {
      assert.throws(() => updateDesignBranding(document(), { [key]: invalid }))
    }
  }
  for (const weight of [0, 300, 600, 800, 700.1]) assert.throws(() => updateDesignBranding(document(), { textWeights: { title: weight } }))
  for (const spacing of [0, -1, 0.79, 3.01]) assert.throws(() => updateDesignBranding(document(), { textLineHeights: { title: spacing } }))
  for (const spacing of [0.8, 1.2, 3]) assert.doesNotThrow(() => updateDesignBranding(document(), { textLineHeights: { body: spacing } }))
})

test('shared renderer applies weights and spacing before flow layout in reference and mobile artwork, preserving italics and frozen previews', () => {
  const source = textDocument()
  const changed = updateDesignBranding(source, { textWeights: { title: 700, subtitle: 500, body: 400 }, textLineHeights: { body: 1.8 } })
  const design = { document: changed, hasInventory: false, previewDocument: { templateDocument: source, sampleData: {} } }
  const before = structuredClone(design)
  for (const fontScale of [1, 1.5]) {
    let expanded
    const html = buildDesignArtwork(design, { fontScale, pageLayout: (doc) => { expanded = doc; return [doc] } })
    assert.match(html, /font-weight="700" font-style="normal"/)
    assert.match(html, /font-weight="500" font-style="italic"/)
    assert.match(html, /font-weight="400" font-style="normal"/)
    const children = expanded.layers[0].children
    assert.equal(children[2].lineHeight, 1.8)
    assert.equal(children[0].lineHeight, source.layers[0].children[0].lineHeight)
    assert.equal(children[2].fontSize, 20 * fontScale)
    assert.ok(children[1].y >= children[0].y + children[0].height)
    const bodyText = [...html.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].at(-1)[1]
    const ys = [...bodyText.matchAll(/ y="([^"]+)"/g)].map((m) => Number(m[1]))
    assert.ok(Math.abs(ys[1] - ys[0] - 20 * fontScale * 1.8) < 0.001)
  }
  assert.doesNotMatch(buildDesignArtwork(design, { preview: true }), /font-weight="500"/)
  assert.deepEqual(design, before)
})

test('line spacing defaults follow nested template roles and section resets affect only their own settings', () => {
  const source = textDocument()
  assert.deepEqual(getDesignTextLineHeights(source), { title: 1.2, subtitle: 1.3, body: 1.4 })
  const changed = updateDesignBranding(source, {
    typography: { title: 'custom-font' }, textWeights: { body: 700 }, textLineHeights: { body: 2 },
    textScales: { subtitle: 1.5 }, textColors: { body: '#123456' },
  })
  assert.equal(getDesignTextLineHeights(changed).body, 2)
  const resetSpacing = resetDesignTextLineHeights(changed)
  assert.equal(getDesignTextLineHeights(resetSpacing).body, 1.4)
  assert.deepEqual(resetSpacing.brandOverrides.textWeights, { body: 700 })
  const resetFonts = resetDesignTypography(changed)
  assert.equal(resetFonts.brandOverrides.typography, undefined)
  assert.equal(resetFonts.brandOverrides.textWeights, undefined)
  assert.deepEqual(resetFonts.brandOverrides.textLineHeights, { body: 2 })
  assert.deepEqual(resetFonts.brandOverrides.textScales, { subtitle: 1.5 })
  assert.deepEqual(resetFonts.brandOverrides.textColors, { body: '#123456' })
})

const catalogFont = {
  id: 'catalog-font', name: 'Barlow', cssFamily: 'Barlow', providerKey: 'Barlow', provider: 'GOOGLE',
  variants: [
    { id: 'regular', weight: 400, style: 'normal', format: null, storagePath: null },
    { id: 'semibold-italic', weight: 600, style: 'italic', format: null, storagePath: null },
    { id: 'black', weight: 900, style: 'normal', format: null, storagePath: null },
  ],
}

test('catalog variant IDs preserve real weight/style, survive save/reload, and reset only typography', () => {
  const source = updateDesignBranding(textDocument(), { textWeights: { title: 700 }, textLineHeights: { body: 1.8 }, textColors: { body: '#123456' } })
  const before = structuredClone(source)
  const withFont = changeDesignTextFont(source, 'title', catalogFont)
  assert.equal(withFont.brandOverrides.textVariants.title, 'regular')
  assert.equal(withFont.brandOverrides.textWeights.title, undefined)
  const selected = changeDesignTextVariant(withFont, 'title', catalogFont, 'semibold-italic')
  const restored = parseTemplateDocument(JSON.parse(JSON.stringify(selected)))
  assert.equal(restored.brandOverrides.typography.title, catalogFont.id)
  assert.equal(restored.brandOverrides.textVariants.title, 'semibold-italic')
  const resolved = resolveDesignTextVariants(restored, [catalogFont])
  assert.equal(resolved.title.weight, 600)
  assert.equal(resolved.title.style, 'italic')
  const design = { document: restored, fonts: [catalogFont], hasInventory: false, previewDocument: { templateDocument: before, sampleData: {} } }
  for (const fontScale of [1, 1.5]) {
    const svg = buildDesignArtwork(design, { fontScale })
    assert.match(svg, /font-family="Barlow"[^>]*font-weight="600" font-style="italic"/)
  }
  const html = buildDesignDocument(design)
  assert.match(html, /family=Barlow/)
  assert.doesNotMatch(buildDesignArtwork(design, { preview: true }), /font-family="Barlow"/)
  const original = changeDesignTextVariant(restored, 'title', catalogFont, null)
  assert.equal(original.brandOverrides.textVariants.title, undefined)
  assert.equal(original.brandOverrides.typography.title, catalogFont.id)
  const reset = resetDesignTypography(restored)
  assert.equal(reset.brandOverrides.textVariants, undefined)
  assert.deepEqual(reset.brandOverrides.textLineHeights, { body: 1.8 })
  assert.deepEqual(reset.brandOverrides.textColors, { body: '#123456' })
  assert.deepEqual(source, before)
})

test('variants belong to the chosen font; changing families cannot retain another family variant', () => {
  const defaultFamilyVariant = changeDesignTextVariant(textDocument(), 'body', catalogFont, 'black')
  assert.equal(defaultFamilyVariant.brandOverrides.typography.body, catalogFont.id)
  assert.equal(resolveDesignTextVariants(defaultFamilyVariant, [catalogFont]).body.weight, 900)
  const selected = changeDesignTextVariant(changeDesignTextFont(textDocument(), 'body', catalogFont), 'body', catalogFont, 'black')
  assert.throws(() => changeDesignTextVariant(selected, 'body', catalogFont, 'foreign-variant'))
  assert.throws(() => changeDesignTextVariant(selected, 'body', undefined, 'black'))
  const onlyRegular = { ...catalogFont, id: 'regular-only', variants: [{ ...catalogFont.variants[0], id: 'only-regular' }] }
  const changed = changeDesignTextFont(selected, 'body', onlyRegular)
  assert.equal(changed.brandOverrides.textVariants.body, 'only-regular')
  assert.equal(resolveDesignTextVariants(changed, [catalogFont, onlyRegular]).body.weight, 400)
  assert.deepEqual(resolveDesignTextVariants({ ...changed, brandOverrides: { ...changed.brandOverrides, textVariants: { body: 'black' } } }, [catalogFont, onlyRegular]), {})
  const defaultFont = changeDesignTextFont(selected, 'body', null)
  assert.equal(defaultFont.brandOverrides.typography.body, undefined)
  assert.equal(defaultFont.brandOverrides.textVariants.body, undefined)
  for (const value of [null, [], 'regular', { title: 700 }, { body: '' }, { price: 'regular' }, { title: '<script>' }]) {
    assert.throws(() => updateDesignBranding(textDocument(), { textVariants: value }))
  }
  assert.equal(getFontVariantLabel(catalogFont.variants[1]), 'Seminegrita cursiva · 600')
})

test('position translations survive flow layout and JSON reload without baking runtime geometry into the blueprint', () => {
  const source = document()
  source.layers = [{
    id: 'flow', type: 'group', x: 10, y: 20, width: 500, height: 'auto', layout: 'flow', gap: 10, children: [
      { id: 'first', type: 'text', x: 0, y: 0, width: 400, text: 'Primero', fontSize: 20 },
      { id: 'second', type: 'text', x: 0, y: 0, width: 400, text: 'Segundo', fontSize: 20 },
    ],
  }]
  const original = structuredClone(source)
  const child = source.layers[0].children[1]
  Object.assign(child, designPositionPatch(child, 20, 15))
  const stored = parseTemplateDocument(JSON.parse(JSON.stringify(source)))
  assert.equal(stored.layers[0].children[1].y, 0)
  assert.equal(stored.layers[0].children[1].positionOffsetY, 15)
  const before = expandTemplateLayers(original.layers, {})
  const after = expandTemplateLayers(stored.layers, {})
  assert.equal(after[0].children[1].y, before[0].children[1].y + 15)
  assert.equal(after[0].children[1].x, before[0].children[1].x + 20)
  assert.deepEqual(after[0].children[0], before[0].children[0])
  // Materialized publication snapshots must not apply the offsets twice.
  assert.equal(after[0].children[1].positionOffsetY, undefined)
  assert.equal(expandTemplateLayers(after, {})[0].children[1].positionOffsetY, undefined)
  assert.equal(original.layers[0].children[1].positionOffsetY, undefined)
})

test('position conversion preserves responsive horizontal units and rejects invalid coordinates', () => {
  const layer = { id: 'text', type: 'text', x: 10, y: 30, positionOffsetX: 5, positionOffsetY: -2 }
  assert.deepEqual(designPositionPatch(layer, 20, 12, 0.5), { positionOffsetX: 45, positionOffsetY: 10 })
  assert.deepEqual(designPositionPatch(layer, -10, -3), { positionOffsetX: -5, positionOffsetY: -5 })
  for (const [dx, dy, ratio] of [[NaN, 0, 1], [0, Infinity, 1], [0, 0, 0], [0, 0, -1]]) {
    assert.throws(() => designPositionPatch(layer, dx, dy, ratio))
  }
  for (const value of [NaN, Infinity, '20', 100001]) {
    const invalid = document()
    invalid.layers[0].positionOffsetX = value
    assert.throws(() => parseTemplateDocument(invalid))
  }
})

test('position picker exposes whole inventory and logos, excludes locked/hidden descendants, and preserves sources', () => {
  const source = document()
  source.layers.push(
    { id: 'background', type: 'rect', x: 0, y: 0 },
    { id: 'whole-menu', type: 'list', x: 0, y: 0, source: '{{product.productWithCategories}}', children: [
      { id: 'nested-title', type: 'text', x: 0, y: 0, text: '{{category.title}}' },
    ] },
    { id: 'locked', type: 'group', x: 0, y: 0, locked: true, children: [{ id: 'locked-child', type: 'rect', x: 0, y: 0 }] },
    { id: 'hidden', type: 'group', x: 0, y: 0, visible: false, children: [{ id: 'hidden-child', type: 'rect', x: 0, y: 0 }] },
  )
  const original = structuredClone(source)
  const options = getDesignPositionLayers(source)
  assert.deepEqual(options.map((entry) => entry.id), ['text', 'logo', 'whole-menu', 'nested-title'])
  assert.match(options.find((entry) => entry.id === 'logo').label, /^Logotipo/)
  assert.match(options.find((entry) => entry.id === 'whole-menu').label, /^Inventario completo/)
  assert.equal(options.find((entry) => entry.id === 'nested-title').depth, 1)
  assert.equal(options.find((entry) => entry.id === 'whole-menu').layer.source, '{{product.productWithCategories}}')
  assert.deepEqual(source, original)
})

test('editable SVG preserves the same artwork, with opt-in escaped source mapping and responsive drag units', () => {
  const source = document()
  source.layers.push({
    id: 'product-categories', type: 'list', source: '{{product.productList}}', x: 100, y: 200,
    width: 800, height: 'auto', scaleX: 1.2, children: [
      { id: 'detail"&', type: 'text', x: 10, y: 0, width: 600, text: '{{product.title}}', positionOffsetX: 24, positionOffsetY: 12 },
    ],
  })
  source.layers.push(
    { id: 'horizontal', type: 'line', x: 0, y: 10, points: [[0, 0], [300, 0]], stroke: '#123456', strokeWidth: 1 },
    { id: 'vertical', type: 'line', x: 20, y: 0, points: [[0, 0], [0, 200]], stroke: '#123456', strokeWidth: 1 },
    { id: 'diagonal', type: 'line', x: 20, y: 0, rotation: 20, scaleX: 0.5, scaleY: 2, points: [[0, 0], [200, 100]], stroke: '#123456', strokeWidth: 1 },
  )
  const design = { document: source, hasInventory: true, inventoryType: 'PRODUCTS', previewDocument: { sampleData: {
    product: { productList: [{ title: 'Producto', name: 'Producto' }] },
  } } }
  const original = structuredClone(source)
  for (const options of [{}, mobileDesignArtworkOptions]) {
    const svg = buildDesignArtwork(design, options)
    const editable = buildDesignArtwork(design, { ...options, includeLayerMetadata: true })
    const stripped = editable.replace(/ data-(?:layer-id|source-id|position-scale-x)="[^"]*"/g, '')
      .replace(/<rect data-position-hit-area=""[^>]*\/>/g, '')
      .replace(/<polyline data-position-line-hit-area=""[^>]*\/>/g, '')
    assert.equal(stripped, svg)
    assert.doesNotMatch(svg, /data-position-line-hit-area/)
    assert.equal([...editable.matchAll(/data-position-line-hit-area=""[^>]*stroke-width="24" vector-effect="non-scaling-stroke"/g)].length, 3)
    assert.match(editable, /data-source-id="detail&quot;&amp;"/)
    const ratio = options.mobileResponsive ? (1080 - 2 * 48.6) / 1.2 / 800 : 1
    const scales = [...editable.matchAll(/data-position-scale-x="([^"]+)"/g)].map((match) => Number(match[1]))
    assert(scales.some((value) => Math.abs(value - ratio) < 1e-10))
  }
  assert.deepEqual(source, original)
})

test('image discovery includes every dynamic and static asset recursively, but keeps logos in their own tool', () => {
  const source = document()
  source.layers.push(
    { id: 'background', type: 'image', x: 0, y: 0, src: '/background.png' },
    { id: 'static', type: 'image', x: 0, y: 0, name: 'Adorno celestial', src: '/celestial.svg?v=1', tint: '{{brand.color1}}' },
    { id: 'nested', type: 'group', x: 0, y: 0, children: [
      { id: 'custom-slot', type: 'image', x: 0, y: 0, src: '{{assets.any.deeply.nestedName}}' },
      { id: 'photo', type: 'image', x: 0, y: 0, src: '/fixed.jpg' },
    ] },
  )
  const original = structuredClone(source)
  const images = getEditableDesignImages(source, { assets: { any: { deeply: { nestedName: '/dynamic.SVG#art' } } }, brand: { color1: '#123456' } })
  assert.deepEqual(images.map((image) => image.id), ['background', 'static', 'custom-slot', 'photo'])
  assert.equal(images[0].replaceable, false)
  assert.equal(images[1].label, 'Adorno celestial')
  assert.equal(images[1].replaceable, false)
  assert.equal(images[1].isSvg, true)
  assert.equal(images[1].tint, '#123456')
  assert.equal(images[2].replaceable, true)
  assert.equal(images[2].isSvg, true)
  assert.equal(images[2].url, '/dynamic.SVG#art')
  assert.equal(images[3].isSvg, false)
  assert.ok(isSvgImage('data:image/svg+xml;base64,PHN2Zy8+'))
  assert.equal(isSvgImage('/photo.png?name=.svg.txt'), false)
  assert.equal(isSvgImage('/photo.png?name=.svg'), false)
  assert.deepEqual(source, original)
})

test('SVG tint-only overrides survive saving, render in editor/public artwork, and reset without freezing bindings', () => {
  const source = document()
  source.layers.push(
    { id: 'static', type: 'image', x: 0, y: 0, width: 100, height: 100, src: '/static.svg', tint: '#112233' },
    { id: 'dynamic', type: 'image', x: 120, y: 0, width: 100, height: 100, src: '{{assets.custom}}' },
  )
  const original = structuredClone(source)
  const changed = updateDesignBranding(source, { imageOverrides: {
    static: { tint: '#abcdef' }, dynamic: { tint: '#654321', scale: 1.2 },
  } })
  const restored = parseTemplateDocument(JSON.parse(JSON.stringify(changed)))
  assert.deepEqual(restored.brandOverrides.imageOverrides, changed.brandOverrides.imageOverrides)
  assert.equal(restored.layers.at(-1).src, '{{assets.custom}}')
  const design = { document: restored, previewDocument: { templateDocument: source, sampleData: { assets: { custom: '/dynamic.svg' } } }, hasInventory: false }
  for (const fontScale of [1, 1.5]) {
    const svg = buildDesignArtwork(design, { fontScale })
    assert.match(svg, /feFlood flood-color="#abcdef"/)
    assert.match(svg, /feFlood flood-color="#654321"/)
    assert.match(svg, /href="\/static.svg"/)
    assert.match(svg, /href="\/dynamic.svg"/)
  }
  assert.equal(applyDesignImageOverrides(restored).layers.at(-1).scaleX, 1.2)
  const reset = resetDesignImage(restored, 'static')
  assert.equal(reset.brandOverrides.imageOverrides.static, undefined)
  assert.equal(reset.layers.at(-2).tint, '#112233')
  assert.ok(reset.brandOverrides.imageOverrides.dynamic)
  assert.deepEqual(source, original)
  for (const invalid of [{ tint: 'url(javascript:alert(1))' }, { tint: 'red' }, { scale: 0 }, { url: 'javascript:alert(1)' }]) {
    assert.throws(() => updateDesignBranding(source, { imageOverrides: { static: invalid } }))
  }
})

test('only dynamic images can be replaced; legacy overrides still load and fixed assets keep their source', () => {
  const source = document()
  source.layers.push(
    { id: 'static', type: 'image', x: 0, y: 0, src: '/fixed.svg' },
    { id: 'dynamic', type: 'image', x: 0, y: 0, src: '{{assets.anything}}' },
  )
  const changed = updateDesignBranding(source, { imageOverrides: {
    static: { url: '/not-allowed.svg', tint: '#123456', scale: 1 },
    dynamic: { url: '/replacement.svg', scale: 1.3 },
  } })
  const images = getEditableDesignImages(changed)
  assert.equal(images.find((image) => image.id === 'static').url, '/fixed.svg')
  const applied = applyDesignImageOverrides(changed)
  assert.equal(applied.layers.at(-2).src, '/fixed.svg')
  assert.equal(applied.layers.at(-2).tint, '#123456')
  assert.equal(applied.layers.at(-1).src, '/replacement.svg')
  assert.equal(applied.layers.at(-1).scaleY, 1.3)
})

test('save use case persists the validated document only, with business and design scoping', async () => {
  const calls = []
  const useCase = new SaveDesignDocument({
    saveDocument: async (...args) => { calls.push(args) },
  })
  const source = updateDesignBranding(document(), { colors: ['#112233'] })
  await useCase.execute('business', 'design', source)
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].slice(0, 2), ['business', 'design'])
  assert.deepEqual(calls[0][2].brandOverrides, source.brandOverrides)
  assert.ok(!Object.hasOwn(calls[0][2], 'previewDocument'))
  await assert.rejects(useCase.execute('', 'design', source))
  await assert.rejects(useCase.execute('business', 'design', { width: -1 }))
  assert.equal(calls.length, 1)
})

test('autosave serializes old and new writes and skips unchanged snapshots', async () => {
  const initial = { value: 0 }
  const started = Promise.withResolvers()
  const release = Promise.withResolvers()
  const calls = []
  let stored = initial
  const writer = createDocumentSaveQueue(initial)
  const persist = async (snapshot) => {
    calls.push(snapshot.value)
    if (snapshot.value === 1) { started.resolve(); await release.promise }
    stored = snapshot
  }
  await writer.save(initial, persist)
  assert.deepEqual(calls, [])
  const first = writer.save({ value: 1 }, persist)
  const second = writer.save({ value: 2 }, persist)
  await started.promise
  assert.deepEqual(calls, [1])
  release.resolve()
  await Promise.all([first, second])
  assert.equal(stored.value, 2)
  await writer.save({ value: 2 }, persist)
  assert.deepEqual(calls, [1, 2])
})

test('failed autosave can be retried without permanently blocking the queue', async () => {
  let attempts = 0
  const writer = createDocumentSaveQueue({ value: 0 })
  const persist = async () => {
    if (++attempts === 1) throw new Error('Sin conexión')
  }
  await assert.rejects(writer.save({ value: 1 }, persist), /Sin conexión/)
  await writer.save({ value: 1 }, persist)
  assert.equal(attempts, 2)
})

test('BasicEditor has its own protected route; legacy view links migrate without changing AdminEditor', () => {
  const original = globalThis.window
  const replacements = []
  globalThis.window = {
    location: { pathname: '/designs/design-id/editor', search: '?test=1', hash: '#color' },
    history: { replaceState: (...args) => replacements.push(args[2]) },
  }
  try {
    const router = new Router()
    assert.equal(router.currentPath(), RoutePath.BasicEditor)
    assert.deepEqual(replacements, [])
    window.location.pathname = '/designs/design-id/view'
    assert.equal(router.currentPath(), RoutePath.BasicEditor)
    assert.deepEqual(replacements, ['/designs/design-id/editor?test=1#color'])
    window.location.pathname = '/admin/editor'
    assert.equal(router.currentPath(), RoutePath.AdminEditor)
    window.location.pathname = '/v/public-code'
    assert.equal(router.currentPath(), RoutePath.Home)
    assert.equal('PublicDesign' in RoutePath, false, 'Public viewer belongs exclusively to liveapp')
  } finally { globalThis.window = original }
})
