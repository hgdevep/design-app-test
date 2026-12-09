import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createImageConfiguration, createPrintConfiguration, createTemplateExportConfiguration, parseTemplateExportConfiguration, PAPER_SIZES } from '../src/helpers/templateExportConfiguration.ts'
import { createExportConfiguration, getDesignExportOptions, getExportCapabilities, getExportDimensions, getExportGrid, validateExportConfiguration, withTemplateExportConfiguration } from '../src/helpers/designExport.ts'
import { buildExportDocument, getExportRenderBlocker } from '../src/helpers/designExportDocument.ts'
import { createPublishedTemplatePreview } from '../src/helpers/templatePublication.ts'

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

test('export implementation has no category-specific rendering branches', () => {
  for (const path of ['src/helpers/designExport.ts', 'src/helpers/designExportDocument.ts', 'src/ui/pages/DesignsPage/DesignExportPage.tsx', 'src/ui/pages/DesignsPage/DesignExportPreviewPage.tsx']) {
    assert.doesNotMatch(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), /categorySlug|=== ['"]menus|=== ['"]etiquetas/)
  }
})
