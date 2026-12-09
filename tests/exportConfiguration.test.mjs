import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createImageConfiguration, createPrintConfiguration, createTemplateExportConfiguration, parseTemplateExportConfiguration, PAPER_SIZES } from '../src/helpers/templateExportConfiguration.ts'
import { createExportConfiguration, getDesignExportOptions, getExportCapabilities, getExportDimensions, getExportGrid, SOCIAL_PROFILES, validateExportConfiguration, withTemplateExportConfiguration } from '../src/helpers/designExport.ts'
import { buildExportDocument, buildExportPages, getExportFitWarning, getExportRenderBlocker } from '../src/helpers/designExportDocument.ts'
import { createPublishedTemplatePreview } from '../src/helpers/templatePublication.ts'
import { buildDesignArtwork, mobileDesignArtworkOptions } from '../src/helpers/designDocument.ts'

const capabilities = () => ({ ...createTemplateExportConfiguration(), print: createPrintConfiguration(), image: createImageConfiguration(), social: { story: true, post: true } })
const document = { version: 1, width: 300, height: 400, background: '#ffffff', layers: [{ id: 'title', type: 'text', x: 10, y: 10, text: 'Hola {{brand.name}}', fontSize: 20 }] }
const design = (configuration) => ({
  id: 'design', categorySlug: 'anything', categoryId: 'category', document,
  name: 'Diseño', hasInventory: false,
  previewDocument: { configuration: { exportConfiguration: configuration }, sampleData: { brand: { name: 'DUMMY' } }, templateDocument: document },
})

test('legacy designs fail closed; changing category never changes capabilities', () => {
  assert.deepEqual(getDesignExportOptions(design(null)), [])
  const config = capabilities()
  for (const categorySlug of ['menus', 'etiquetas', 'nueva-categoria']) {
    assert.deepEqual(getDesignExportOptions({ ...design(config), categorySlug }).map((option) => option.target), ['PRINT_PDF', 'IMAGE', 'SOCIAL'])
  }
  config.print = null; config.social = { story: false, post: false }
  assert.deepEqual(getDesignExportOptions(design(config)).map((option) => option.target), ['IMAGE'])
})

test('configuration validates imports, dimensions, limits and enum values', () => {
  const config = capabilities()
  assert.deepEqual(parseTemplateExportConfiguration(config), config)
  for (const mutate of [
    (c) => { c.version = 2 },
    (c) => { c.print.layouts = [] },
    (c) => { c.print.layouts = ['PAGINATED'] },
    (c) => { c.print.sizes.presets[0].width = NaN },
    (c) => { c.print.sizes.presets.push({ ...c.print.sizes.presets[0] }) },
    (c) => { c.print.sizes.presets = [] },
    (c) => { c.print.orientations = ['UNKNOWN'] },
    (c) => { c.print.safeZoneMm = 50; c.print.sizes.presets[0].width = 30 },
    (c) => { c.image.formats = ['SVG'] },
    (c) => { c.image.sizes.presets[0].width = 123.4 },
    (c) => { c.social.story = 'true' },
  ]) {
    const copy = structuredClone(config); mutate(copy)
    assert.throws(() => parseTemplateExportConfiguration(copy), /Exportación:/)
  }
  config.print.sizes.presets = []; config.print.sizes.allowCustom = true
  assert.doesNotThrow(() => parseTemplateExportConfiguration(config))
})

test('arbitrary finished sizes and Tabloid are supported independently of paper sheet size', () => {
  const c = capabilities()
  c.print.sizes.presets = [30, 40, 50].map((n) => ({ id: `s${n}`, name: `${n / 10} cm`, width: n, height: n }))
  c.print.sizes.allowCustom = true
  c.print.layouts = ['REPEATED_GRID']
  c.print.shapes = ['CIRCLE', 'SQUARE']
  const selected = createExportConfiguration(c, 'PRINT_PDF')
  assert.equal(selected.width, 30)
  assert.ok(validateExportConfiguration(selected, c))
  assert.deepEqual(getExportGrid(selected, c), { columns: 6, rows: 8, count: 48, width: 210, height: 297, margin: 5, gap: 3 })
  assert.ok(PAPER_SIZES.some((size) => size.id === 'TABLOID' && size.width === 279.4 && size.height === 431.8))
  assert.ok(PAPER_SIZES.some((size) => size.id === 'LETTER' && size.width === 215.9 && size.height === 279.4))
})

test('grid never invents a fit; marks and bleed reduce capacity', () => {
  const c = capabilities()
  c.print.layouts = ['REPEATED_GRID']
  const selected = createExportConfiguration(c, 'PRINT_PDF')
  assert.equal(getExportGrid(selected, c).count, 0)
  assert.equal(validateExportConfiguration(selected, c), false)
  selected.width = 30; selected.height = 30; selected.sizeId = 'CUSTOM'
  c.print.sizes.allowCustom = true
  const plain = getExportGrid(selected, c).count
  c.print.bleedMm = 3; c.print.cropMarks = 'OPTIONAL'; selected.cropMarks = true
  assert.ok(getExportGrid(selected, c).count < plain)
})

test('custom dimensions, circle geometry, fixed orientations and crop policies are enforced at export', () => {
  const c = capabilities()
  const selected = createExportConfiguration(c, 'PRINT_PDF')
  assert.ok(validateExportConfiguration(selected, c))
  assert.equal(validateExportConfiguration({ ...selected, width: 900 }, c), false)
  assert.equal(validateExportConfiguration({ ...selected, sizeId: 'CUSTOM' }, c), false)
  assert.equal(validateExportConfiguration({ ...selected, orientation: 'LANDSCAPE' }, c), false)
  assert.equal(validateExportConfiguration({ ...selected, cropMarks: true }, c), false)
  c.print.cropMarks = 'REQUIRED'
  assert.equal(validateExportConfiguration(selected, c), false)
  c.print.cropMarks = 'OFF'; c.print.sizes.allowCustom = true; c.print.shapes = ['CIRCLE']
  assert.equal(validateExportConfiguration({ ...selected, shape: 'CIRCLE' }, c), false)
  assert.ok(validateExportConfiguration({ ...selected, sizeId: 'CUSTOM', width: 40, height: 40, shape: 'CIRCLE' }, c))
})

test('orientation respects native width/height or rotates a paper without distorting content', () => {
  const selected = createExportConfiguration(capabilities(), 'PRINT_PDF')
  selected.width = 50; selected.height = 30
  assert.deepEqual(getExportDimensions(selected), { width: 50, height: 30 })
  assert.deepEqual(getExportDimensions({ ...selected, orientation: 'PORTRAIT' }), { width: 30, height: 50 })
  assert.deepEqual(getExportDimensions({ ...selected, orientation: 'LANDSCAPE' }), { width: 50, height: 30 })
})

test('image presets use exact px and only configured formats; social placements use central sizes', () => {
  const c = capabilities()
  c.image.formats = ['WEBP']
  const image = createExportConfiguration(c, 'IMAGE')
  assert.equal(image.imageFormat, 'WEBP')
  assert.deepEqual(getExportDimensions(image), { width: 1080, height: 1080 })
  assert.equal(validateExportConfiguration({ ...image, imageFormat: 'JPG' }, c), false)
  c.social.story = false
  const social = createExportConfiguration(c, 'SOCIAL')
  assert.equal(social.socialProfileId, 'INSTAGRAM_POST')
  assert.deepEqual(getExportDimensions(social), { width: 1080, height: 1350 })
  assert.equal(validateExportConfiguration({ ...social, socialProfileId: 'INSTAGRAM_STORY' }, c), false)
})

test('stale or malformed session selections cannot bypass published capabilities', () => {
  const c = capabilities()
  for (const value of [null, {}, { version: 1 }, { ...createExportConfiguration(c, 'IMAGE'), width: Infinity }, { ...createExportConfiguration(c, 'PRINT_PDF'), cropMarks: 'true' }]) {
    assert.equal(validateExportConfiguration(value, c), false)
  }
  assert.equal(getExportCapabilities(design({ version: 17 })), null)
  assert.equal(getExportCapabilities({ previewDocument: { version: 1 } }), null)
})

test('a malformed old design snapshot falls back to the direct template configuration row', () => {
  const config = capabilities()
  const value = getExportCapabilities({
    previewDocument: { configuration: { exportConfiguration: { version: 99 } } },
    publishedTemplateExportConfiguration: config,
  })
  assert.deepEqual(value, config)
})

test('the exact table response enriches one export design used by cards, validation and renderer', () => {
  const [row] = JSON.parse(readFileSync(new URL('./fixtures/exportConfigurationResponse.json', import.meta.url), 'utf8'))
  const config = parseTemplateExportConfiguration(row.configuracion)
  for (const oldConfig of [null, createTemplateExportConfiguration(), { ...capabilities(), print: null }]) {
    const original = design(oldConfig)
    const before = JSON.stringify(original)
    const enriched = withTemplateExportConfiguration(original, config)
    assert.deepEqual(getDesignExportOptions(enriched).map((option) => option.target), ['PRINT_PDF', 'IMAGE', 'SOCIAL'])
    const selected = createExportConfiguration(getExportCapabilities(enriched), 'PRINT_PDF')
    selected.sizeId = 'TABLOID'; selected.width = 279.4; selected.height = 431.8
    assert.ok(validateExportConfiguration(selected, getExportCapabilities(enriched)))
    assert.equal(getExportRenderBlocker(enriched, selected), null)
    assert.match(buildExportDocument(enriched, [], selected), /@page\{size:279.4mm 431.8mm/)
    assert.equal(JSON.stringify(original), before, 'The export view mutated the stored design')
  }
})

test('publication freezes capabilities independently of later draft edits', async () => {
  const c = capabilities()
  const snapshot = await createPublishedTemplatePreview({
    name: 'Una', description: '', categoryId: 'category', modality: 'BOTH',
    hasInventory: false, inventoryType: null, uniqueItemType: null, uniqueProductService: false,
    document, sampleData: {}, exportConfiguration: c,
  }, async () => { throw new Error('No uploads expected') })
  c.print.sizes.presets[0].width = 500
  assert.equal(snapshot.configuration.exportConfiguration.print.sizes.presets[0].width, 210)
  assert.ok(getDesignExportOptions({ previewDocument: snapshot }).length === 3)
})

test('new publication requires at least one explicit destination', async () => {
  await assert.rejects(createPublishedTemplatePreview({
    name: 'Una', categoryId: 'category', modality: 'DIGITAL', hasInventory: false,
    document, sampleData: {}, exportConfiguration: createTemplateExportConfiguration(),
  }, async () => ''), /al menos una salida/)
})

test('preview and output share physical geometry and real branding, not thumbnails or dummy names', () => {
  const c = capabilities()
  const d = design(c)
  const selected = createExportConfiguration(c, 'PRINT_PDF')
  const original = JSON.stringify(d)
  const html = buildExportDocument(d, [], selected, [], undefined, { fonts: [], typography: {}, colors: [], businessName: 'REAL', logoUrl: null })
  assert.match(html, /@page\{size:210mm 297mm/)
  assert.match(html, /Hola REAL/)
  assert.doesNotMatch(html, /DUMMY/)
  assert.doesNotMatch(html, /dashed|sticker-stage/)
  assert.equal(JSON.stringify(d), original)
  assert.equal(getExportRenderBlocker(d, selected), null)
  c.print.bleedMm = 3
  assert.match(getExportRenderBlocker(design(c), selected), /sangrado real/)
})

test('repeat geometry reserves margins and emits unique SVG masks and optional exterior marks', () => {
  const c = capabilities()
  c.print.layouts = ['REPEATED_GRID']; c.print.cropMarks = 'OPTIONAL'
  c.print.sizes.presets = [{ id: 's', name: '30', width: 30, height: 30 }]
  const selected = { ...createExportConfiguration(c, 'PRINT_PDF'), cropMarks: true }
  const html = buildExportDocument(design(c), [], selected)
  assert.equal((html.match(/class="export-cell"/g) ?? []).length, getExportGrid(selected, c).count)
  assert.match(html, /class="export-marks"/)
  assert.match(html, /left:5mm;top:5mm;width:40mm;height:40mm/)
})

test('literal dollar replacement tokens remain text, never duplicated HTML', () => {
  const c = capabilities()
  const d = design(c)
  d.document = { ...document, layers: [{ ...document.layers[0], text: '$& $$ $1' }] }
  const html = buildExportDocument(d, [], createExportConfiguration(c, 'IMAGE'))
  assert.match(html, /\$&amp; \$\$ \$1/)
  assert.equal((html.match(/<body>/g) ?? []).length, 1)
  assert.equal((html.match(/class="export-page"/g) ?? []).length, 1)
})

test('digital single-page exports extend the original background to the full target aspect without cropping or stretching artwork', () => {
  const c = capabilities()
  const d = design(c)
  d.document = {
    version: 1, width: 1080, height: 1782, background: '#ffffff',
    layers: [
      { id: 'background', type: 'rect', x: 0, y: 0, width: 1080, height: 1782, fill: '{{brand.color1}}' },
      { id: 'footer', type: 'rect', x: 40, y: 1950, width: 100, height: 140, fill: '#ffcc00' },
    ],
  }
  const before = structuredClone(d)
  const branding = { fonts: [], typography: {}, colors: ['#000000', '#000d28'], businessName: 'Real', logoUrl: null }
  const choices = [
    ...SOCIAL_PROFILES.map((profile) => ({ ...createExportConfiguration(c, 'SOCIAL'), socialProfileId: profile.id })),
    createExportConfiguration(c, 'IMAGE'),
  ]
  for (const selected of choices) {
    const [page] = buildExportPages(d, [], selected, [], undefined, branding)
    const viewport = page.html.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number)
    const [x, y, width, height] = viewport
    assert.ok(Math.abs(width / height - page.width / page.height) < 1e-10)
    assert.ok(x <= 0 && y <= 0 && width >= 1080 && height >= 2090)
    assert.match(page.html, /width="1080" height="1920"|width="1080" height="1350"|width="1200" height="630"|width="1080" height="1080"/)
    assert.ok(page.html.includes(`translate(${x} ${y}) rotate(0) scale(1 1)`))
    assert.ok(page.html.includes(`<rect width="${width}" height="${height}" fill="#000d28"/>`), 'Painted background, not the white document fallback, covers the gutters')
    assert.match(page.html, /translate\(40 1950\) rotate\(0\) scale\(1 1\)/, 'Artwork positions and aspect ratios are unchanged')
    assert.match(page.html, /data-artwork-width="1080" data-artwork-height="2090"/)
  }
  assert.deepEqual(d, before)
  const print = buildExportPages(d, [], createExportConfiguration(c, 'PRINT_PDF'), [], undefined, branding)[0]
  assert.match(print.html, /viewBox="0 0 1080 2090"/)
  assert.doesNotMatch(print.html, /data-artwork-width/)
})

test('full-bleed digital canvas preserves image backgrounds and the warning for very tall single-page artwork', () => {
  const c = capabilities()
  const d = design(c)
  d.document = {
    version: 1, width: 1080, height: 2400, background: '#123456',
    layers: [{ id: 'background', type: 'image', x: 0, y: 0, width: 1080, height: 2400, src: '/background.svg', fit: 'contain' }],
  }
  const choice = createExportConfiguration(c, 'SOCIAL')
  const [page] = buildExportPages(d, [], choice)
  assert.match(page.html, /preserveAspectRatio="xMidYMid slice"/, 'Only backdrop images cover; artwork is not cropped')
  assert.match(page.html, /<rect x="-135" y="0" width="1350" height="2400" fill="#123456"/)
  d.document.height = 8000
  const pages = buildExportPages(d, [], choice)
  assert.match(getExportFitWarning(pages, choice), /muy reducido/)
})

test('single-page digital output reuses mobile artwork, overrides and item order exactly; print remains reference sized', () => {
  const c = capabilities()
  const d = design(c)
  d.hasInventory = true
  d.inventoryType = 'SERVICES'
  d.document = {
    version: 1, width: 360, height: 640, background: '#000d28',
    brandOverrides: { textScales: { subtitle: 0.8 }, textColors: { price: '#ff0000' } },
    layers: [
      { id: 'title', type: 'text', x: 20, y: 0, width: 320, text: '{{brand.name}}', fontSize: 30, fontRole: 'title' },
      { id: 'services', type: 'list', x: 20, y: 100, width: 320, height: 500, source: '{{service.serviceList}}',
        layout: 'flow', itemTemplateGap: 8, gap: 12, children: [
          { id: 'subtitle', type: 'text', x: 0, y: 0, width: 320, text: '{{service.title}}', fontSize: 20, fontRole: 'subtitle' },
          { id: 'price', type: 'text', x: 0, y: 0, width: 320, text: '{{service.price}}', fontSize: 24, fontRole: 'title' },
        ] },
    ],
  }
  const fonts = [
    { id: 'title', cssFamily: 'Cormorant Garamond', provider: 'GOOGLE', providerKey: 'Cormorant Garamond', variants: [] },
    { id: 'subtitle', cssFamily: 'Montserrat', provider: 'GOOGLE', providerKey: 'Montserrat', variants: [] },
  ]
  const typography = { titleFontId: 'title', subtitleFontId: 'subtitle', bodyFontId: null }
  const branding = { fonts, typography, colors: [], businessName: "Jade's", logoUrl: null }
  const products = ['Lecturas de tarot', 'Sesiones de relajación', 'Masaje Holístico'].map((name, index) => ({
    id: String(index), name, tipo: 'SERVICE', price: index + 10, currency: 'USD', categoria: 'Servicios', characteristics: [], images: [],
  }))
  const before = structuredClone(d)
  const expected = buildDesignArtwork(d, { ...branding, useBusinessBranding: true, products, ...mobileDesignArtworkOptions, svgIdPrefix: 'export-cell' })
  const expectedBody = expected.slice(expected.indexOf('>') + 1, expected.lastIndexOf('</svg>'))
  const page = buildExportPages(d, products, createExportConfiguration(c, 'SOCIAL'), fonts, typography, branding)[0]
  const svg = page.html.match(/<svg\b[\s\S]*?<\/svg>/)[0]
  assert.equal(svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>')), expectedBody)
  assert.ok(svg.indexOf('Lecturas de tarot') < svg.indexOf('Sesiones de relajación'))
  assert.ok(svg.indexOf('Sesiones de relajación') < svg.indexOf('Masaje Holístico'))
  assert.match(svg, /font-family="Cormorant Garamond" font-size="45"/)
  assert.match(svg, /font-family="Montserrat" font-size="24"/)
  assert.match(svg, /fill="#ff0000"/)
  const print = buildExportPages(d, products, createExportConfiguration(c, 'PRINT_PDF'), fonts, typography, branding)[0]
  assert.match(print.html, /font-family="Cormorant Garamond" font-size="30"/)
  assert.deepEqual(d, before)
})

test('export implementation has no category-specific rendering branches', () => {
  for (const path of ['src/helpers/designExport.ts', 'src/helpers/designExportDocument.ts', 'src/ui/pages/DesignsPage/DesignExportPage.tsx', 'src/ui/pages/DesignsPage/DesignExportPreviewPage.tsx']) {
    assert.doesNotMatch(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), /categorySlug|=== ['"]menus|=== ['"]etiquetas/)
  }
})
