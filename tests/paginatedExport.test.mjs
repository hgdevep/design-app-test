import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pagination, paginatedDocument, paginatedProducts } from './fixtures/paginatedExport.mjs'
import { createPrintConfiguration, createImageConfiguration, parseTemplateExportConfiguration } from '../src/helpers/templateExportConfiguration.ts'
import { createExportConfiguration, validateExportConfiguration } from '../src/helpers/designExport.ts'
import { buildExportDocument, buildExportPages, selectExportPages, getExportFitWarning, getExportOutputPages } from '../src/helpers/designExportDocument.ts'
import { getPrintSheetLayout } from '../src/helpers/printImposition.ts'
import { createPublishedTemplatePreview } from '../src/helpers/templatePublication.ts'
import { decorativeHeaderDocument, decorativeHeaderSettings } from './fixtures/decorativeHeader.mjs'
import { renderTemplateDocument } from '../src/helpers/templateRenderer.ts'
import { paginateTemplate } from '../src/helpers/templatePagination.ts'
import { compactPrintDocument, compactPrintPagination, compactPrintProducts } from './fixtures/compactPrint.mjs'
import { positionedPrintDocument, positionedPrintPagination, positionedPrintProducts } from './fixtures/positionedPrint.mjs'
import { buildDesignArtwork, mobileDesignArtworkOptions } from '../src/helpers/designDocument.ts'
import { hasDesignPositionOffsets } from '../src/helpers/designPosition.ts'

function worldLayer(layers, sourceId, x = 0, y = 0, sx = 1, sy = 1) {
  for (const layer of layers) {
    const nextX = x + layer.x * sx, nextY = y + layer.y * sy
    const scaleX = sx * (layer.scaleX ?? 1), scaleY = sy * (layer.scaleY ?? 1)
    if (layer.sourceId === sourceId) return { x: nextX, y: nextY, sx: scaleX, sy: scaleY, layer }
    const nested = layer.children && worldLayer(layer.children, sourceId, nextX, nextY, scaleX, scaleY)
    if (nested) return nested
  }
}
const approximately = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`)

const capabilities = () => ({
  version: 1, print: { ...createPrintConfiguration(), layouts: ['PAGINATED', 'SINGLE_PAGE'] },
  image: createImageConfiguration(), social: { story: true, post: true }, pagination: structuredClone(pagination),
})
const design = (c = capabilities()) => ({
  id: 'pagination-test', name: 'Menú real', document: structuredClone(paginatedDocument),
  categoryId: 'any-category', hasInventory: true, inventoryType: 'PRODUCTS', uniqueItemType: null,
  publishedTemplateExportConfiguration: c, previewDocument: { sampleData: { brand: { name: 'DUMMY' } } },
})
const branding = { fonts: [], typography: {}, colors: ['#222222'], businessName: 'Marca real', logoUrl: null }
const pages = (d, c, products = paginatedProducts) => buildExportPages(d, products, c, [], undefined, branding)
const pageText = (page) => [...page.html.matchAll(/<tspan[^>]*>([\s\S]*?)<\/tspan>/g)].map((match) => match[1]).join(' ').replace(/\s+/g, ' ')

test('Letter menu compacts four pages into two, with Clase 2 on the first and no missing details or font shrinking', () => {
  const c = capabilities()
  c.pagination = compactPrintPagination
  c.print.sizes.presets.push({ id: 'LETTER', name: 'Carta', width: 215.9, height: 279.4 })
  const d = { ...design(c), document: structuredClone(compactPrintDocument) }
  const before = structuredClone({ d, products: compactPrintProducts })
  const selected = { ...createExportConfiguration(c, 'PRINT_PDF'), sizeId: 'LETTER', width: 215.9, height: 279.4 }
  const original = pages(d, { ...selected, printTextLayout: 'ORIGINAL' }, compactPrintProducts)
  const compact = pages(d, { ...selected, printTextLayout: 'COMPACT' }, compactPrintProducts)
  assert.equal(original.length, 4)
  assert.equal(compact.length, 2)
  assert.match(pageText(compact[0]), /Clase 1/)
  assert.match(pageText(compact[0]), /Clase 2/)
  assert.doesNotMatch(pageText(original[0]), /Clase 2/)
  for (const product of compactPrintProducts) {
    const matchingPages = compact.filter((page) => pageText(page).includes(product.name))
    assert.equal(matchingPages.length, 1, product.name)
    for (const feature of product.characteristics) assert.ok(pageText(matchingPages[0]).includes(feature.text), feature.text)
  }
  for (const composed of [compact, original]) {
    assert.ok(composed.every((page) => page.width === 215.9 && page.height === 279.4))
    assert.match(composed[0].html, /font-size="25"/)
    assert.match(composed[0].html, /font-size="43.4"/)
  }
  assert.deepEqual({ d, products: compactPrintProducts }, before)
  // Old sessionStorage selections benefit from the corrected default too.
  assert.equal(pages(d, { ...selected, printTextLayout: undefined }, compactPrintProducts).length, 4)
})

test('compact print is validated and never leaks into single-piece, image or social output', () => {
  const c = capabilities()
  const selected = createExportConfiguration(c, 'PRINT_PDF')
  assert.equal(selected.printTextLayout, 'ORIGINAL')
  for (const value of [undefined, 'COMPACT', 'ORIGINAL']) assert.ok(validateExportConfiguration({ ...selected, printTextLayout: value }, c))
  for (const value of ['anything', null, true, 1]) assert.equal(validateExportConfiguration({ ...selected, printTextLayout: value }, c), false)
  for (const target of ['IMAGE', 'SOCIAL']) {
    const digital = createExportConfiguration(c, target)
    assert.equal(digital.printTextLayout, undefined)
    assert.equal(validateExportConfiguration({ ...digital, printTextLayout: 'COMPACT' }, c), false)
  }
  assert.equal(validateExportConfiguration({ ...selected, composition: 'SINGLE_PAGE' }, c), false)
  assert.equal(validateExportConfiguration({ ...selected, composition: 'SINGLE_PAGE', printTextLayout: undefined }, c), true)
})

test('per-design text weights and spacing reach print, image and social pages before pagination without rewriting source layers', () => {
  const c = capabilities()
  c.pagination = compactPrintPagination
  const d = { ...design(c), document: structuredClone(compactPrintDocument) }
  d.document.brandOverrides.textWeights = { title: 700, subtitle: 400, body: 500 }
  d.document.brandOverrides.textLineHeights = { title: 1.1, subtitle: 1.3, body: 1.6 }
  const before = structuredClone(d)
  for (const target of ['PRINT_PDF', 'IMAGE', 'SOCIAL']) {
    const selected = createExportConfiguration(c, target)
    const composed = pages(d, selected, compactPrintProducts)
    const html = composed.map((page) => page.html).join('')
    const body = [...html.matchAll(/<text\b[^>]*font-size="25"[^>]*>[\s\S]*?<\/text>/g)]
    assert.ok(body.length > 0, target)
    for (const [text] of body) {
      assert.match(text, /font-weight="500"/)
      const ys = [...text.matchAll(/<tspan[^>]* y="([^"]+)"/g)].map((match) => Number(match[1]))
      if (ys.length > 1) approximately(ys[1] - ys[0], 25 * 1.6)
    }
    const contents = composed.map(pageText)
    for (const product of compactPrintProducts) {
      assert.equal(contents.filter((text) => text.includes(product.name)).length, 1)
      for (const feature of product.characteristics) assert.ok(contents.some((text) => text.includes(feature.text)))
    }
  }
  assert.deepEqual(d, before)
})

test('resolved per-design catalog family and real italic variant appear in every export destination and font manifest', () => {
  const c = capabilities()
  c.pagination = compactPrintPagination
  const d = { ...design(c), document: structuredClone(compactPrintDocument), fonts: [{
    id: 'chosen-family', name: 'Barlow', cssFamily: 'Barlow', providerKey: 'Barlow', provider: 'GOOGLE',
    variants: [{ id: 'chosen-variant', weight: 600, style: 'italic', format: null, storagePath: null }],
  }] }
  d.document.brandOverrides.typography = { body: 'chosen-family' }
  d.document.brandOverrides.textVariants = { body: 'chosen-variant' }
  const before = structuredClone(d)
  for (const target of ['PRINT_PDF', 'IMAGE', 'SOCIAL']) {
    const composed = pages(d, createExportConfiguration(c, target), compactPrintProducts)
    assert.ok(composed.length > 0)
    for (const page of composed) {
      assert.match(page.html, /font-family="Barlow"[^>]*font-weight="600" font-style="italic"/)
      assert.match(page.html, /fonts.googleapis.com[^"]*family=Barlow/)
    }
  }
  assert.deepEqual(d, before)
})

test('positioned PDF keeps the first-page canvas anchor, without an automatic header gap or a second body inset', () => {
  const c = capabilities()
  c.pagination = positionedPrintPagination
  const d = { ...design(c), document: structuredClone(positionedPrintDocument) }
  const original = structuredClone({ d, products: positionedPrintProducts })
  let editor, reference
  buildDesignArtwork(d, { products: positionedPrintProducts, ...mobileDesignArtworkOptions,
    pageLayout: (document) => { editor = document; return [document] } })
  for (const headerInset of [false, true]) {
    for (const [width, height] of [[210, 297], [215.9, 279.4]]) {
      const settings = { ...c.pagination, headerInset }
      let composed
      buildDesignArtwork(d, { products: positionedPrintProducts, alignInventoryToHeader: true,
        pageLayout: (document) => {
          reference = document
          composed = paginateTemplate(document, settings, width, height, 10, { preservePosition: true })
          return composed
        } })
      const offset = headerInset ? 10 : 0
      const scale = (width - offset * 2) / 1080
      for (const sourceId of ['header-left-image', 'header-right-image', 'brand-logo', 'category-banner', 'product-title', 'product-price']) {
        const source = worldLayer(reference.layers, sourceId)
        const printed = worldLayer(composed[0].layers, sourceId)
        approximately(printed.x, offset + source.x * scale)
        approximately(printed.y, offset + source.y * scale)
        approximately(printed.sx, source.sx * scale)
        approximately(printed.sy, source.sy * scale)
      }
      // The banner's top anchor matches the mobile editor despite print using
      // reference font sizes. It is allowed to overlap the decorative header.
      const banner = worldLayer(composed[0].layers, 'category-banner')
      approximately((banner.y - offset) / scale, worldLayer(editor.layers, 'category-banner').y)
      assert.ok(worldLayer(editor.layers, 'category-banner').y < 352)
      assert.equal(worldLayer(composed[0].layers, 'product-features').layer.fontSize, 25)
      const flatText = (layers) => layers.flatMap((layer) => [layer.text ?? '', ...flatText(layer.children ?? [])])
      for (const product of positionedPrintProducts) {
        assert.equal(composed.filter((page) => flatText(page.layers).includes(product.name)).length, 1)
      }
      // Continuations rebase at the page margin, not at a repeated negative
      // displacement from the first-page header.
      const second = composed[1].layers.find((layer) => layer.id === 'page-content')
      approximately(second.y + second.children[0].y * second.scaleY, 10)
    }
  }
  assert.deepEqual({ d, products: positionedPrintProducts }, original)
})

test('export pipeline honors saved PDF positions in both text layouts without changing page size, typography or digital pagination', () => {
  const c = capabilities()
  c.pagination = positionedPrintPagination
  const d = { ...design(c), document: structuredClone(positionedPrintDocument) }
  const selected = createExportConfiguration(c, 'PRINT_PDF')
  const scale = selected.width / d.document.width
  for (const printTextLayout of ['COMPACT', 'ORIGINAL']) {
    const composed = pages(d, { ...selected, printTextLayout }, positionedPrintProducts)
    assert.match(composed[0].html, new RegExp(`scale\\(${scale} ${scale}\\)`))
    assert.equal(composed[0].width, selected.width)
    assert.equal(composed[0].height, selected.height)
    assert.match(composed[0].html, /font-size="25"/)
    for (const product of positionedPrintProducts) assert.equal(composed.filter((page) => pageText(page).includes(product.name)).length, 1)
  }
  const digital = createExportConfiguration(c, 'IMAGE')
  const digitalScale = (digital.width - 2 * c.pagination.marginPx) / d.document.width
  assert.match(pages(d, digital, positionedPrintProducts)[0].html, new RegExp(`scale\\(${digitalScale} ${digitalScale}\\)`))
  assert.equal(hasDesignPositionOffsets(d.document), true)
  assert.equal(hasDesignPositionOffsets(compactPrintDocument), false)
  assert.equal(hasDesignPositionOffsets(null), false)
  const zero = structuredClone(compactPrintDocument)
  zero.layers[3].positionOffsetY = 0
  assert.equal(hasDesignPositionOffsets(zero), false)
})

test('positioned PDF does not reanchor manually lowered header art or silently crop an off-page first block', () => {
  const source = structuredClone(positionedPrintDocument)
  for (const id of positionedPrintPagination.headerLayerIds) {
    const layer = source.layers.find((entry) => entry.id === id)
    layer.positionOffsetY = (layer.positionOffsetY ?? 0) + 100
  }
  const d = { ...design(), document: source }
  let reference, composed
  buildDesignArtwork(d, { products: positionedPrintProducts, alignInventoryToHeader: true,
    pageLayout: (document) => {
      reference = document
      composed = paginateTemplate(document, positionedPrintPagination, 210, 297, 10, { preservePosition: true })
      return composed
    } })
  approximately(worldLayer(composed[0].layers, 'header-left-image').y, worldLayer(reference.layers, 'header-left-image').y * 210 / 1080)
  const invalid = structuredClone(reference)
  invalid.layers.find((layer) => layer.id === 'product-categories').y = -1000
  assert.throws(() => paginateTemplate(invalid, positionedPrintPagination, 210, 297, 10, { preservePosition: true }), /fuera de la primera página/)
  assert.throws(() => paginateTemplate(reference, positionedPrintPagination, 210, 297, 110, { preservePosition: true }), /márgenes/)
})

test('compact text reflows only bound inventory details inside the content list, before height measurement', () => {
  const document = structuredClone(compactPrintDocument)
  document.layers[1] = { ...document.layers[1], type: 'text', text: '{{product.features}}', fontSize: 20, lineHeight: 2 }
  let expanded
  renderTemplateDocument(document, {
    product: { features: 'Encabezado\nNo cambiar', productWithCategories: [{ title: 'Categoría', products: [{ title: 'Producto', features: 'Uno\nDos\nTres' }] }] },
  }, {
    compactInventoryText: 'product-categories',
    pageLayout: (doc) => { expanded = doc; return [doc] },
  })
  const all = (layers) => layers.flatMap((layer) => [layer, ...all(layer.children ?? [])])
  const features = all(expanded.layers).find((layer) => layer.sourceId === 'product-features')
  assert.equal(features.text, 'Uno; Dos; Tres')
  assert.equal(features.lineHeight, 1.2)
  assert.equal(features.fontSize, 25)
  assert.ok(features.height < 3 * 25 * 2)
  assert.equal(expanded.layers[1].text, 'Encabezado\nNo cambiar')
  assert.equal(expanded.layers[1].lineHeight, 2)
  assert.equal(document.layers[4].children[1].children[0].children[0].children[1].text, '{{product.features}}')
})

test('paginated exports apply the template product maximum before composing pages', () => {
  const d = design()
  d.document.inventoryLimits = { products: 3 }
  const selected = createExportConfiguration(capabilities(), 'PRINT_PDF')
  const html = pages(d, selected).map((page) => page.html).join('')
  for (const [index, product] of paginatedProducts.entries()) {
    assert.equal(html.includes(product.name), index < 3)
  }
  assert.equal(paginatedProducts.length > 3, true)
  d.document.inventoryLimits.products = null
  const unlimited = pages(d, selected).map((page) => page.html).join('')
  for (const product of paginatedProducts) assert.equal(unlimited.includes(product.name), true)
})

test('pagination is explicitly configured; imports and selections fail closed', () => {
  const c = capabilities()
  assert.deepEqual(parseTemplateExportConfiguration(c), c)
  assert.equal(createExportConfiguration(c, 'IMAGE').composition, 'PAGINATED')
  assert.equal(createExportConfiguration(c, 'SOCIAL').composition, 'PAGINATED')
  for (const mutate of [
    (c) => { delete c.pagination },
    (c) => { c.pagination.headerLayerIds.push('categories') },
    (c) => { c.pagination.footerLayerIds = ['title'] },
    (c) => { c.pagination.marginMm = -1 },
    (c) => { c.pagination.marginPx = Infinity },
    (c) => { c.pagination.contentLayerId = '' },
    (c) => { c.pagination.image = 'true' },
  ]) { const copy = structuredClone(c); mutate(copy); assert.throws(() => parseTemplateExportConfiguration(copy)) }
  const selected = createExportConfiguration(c, 'IMAGE')
  for (const choice of [[], [0, 0], [-1], [100], [NaN], ['1']]) assert.equal(validateExportConfiguration({ ...selected, pages: choice }, c), false)
  assert.equal(validateExportConfiguration({ ...selected, pages: [0, 1] }, c), true)
})

test('PDF uses full page width, semantic products, explicit page breaks and no lost rows beyond 20', () => {
  const d = design(), selected = createExportConfiguration(capabilities(), 'PRINT_PDF')
  const before = JSON.stringify(d)
  const composed = pages(d, selected)
  assert.ok(composed.length > 1)
  for (const page of composed) {
    assert.equal(page.width, 210); assert.equal(page.height, 297)
    assert.match(page.html, /@page\{size:210mm 297mm/)
    assert.match(page.html, /viewBox="0 0 210 297"/)
    assert.match(page.html, /Marca real/); assert.match(page.html, /Pie de página/)
    assert.match(page.html, /#222222/)
    assert.doesNotMatch(page.html, /DUMMY/)
    // Source width 800 -> usable 190 mm, independent of the full menu height.
    assert.match(page.html, /scale\(0.2375 0.2375\)/)
    for (const category of ['Comidas', 'Bebidas']) if (page.html.includes(category)) assert.match(page.html, /Producto único/)
  }
  const all = composed.map((page) => page.html).join('')
  assert.match(composed.find((page) => page.html.includes('Comidas')).html, /Producto único 01/)
  assert.match(composed.find((page) => page.html.includes('Bebidas')).html, /Producto único 18/)
  for (const product of paginatedProducts) assert.equal(all.split(product.name).length - 1, 1, `Missing/duplicated ${product.name}`)
  assert.equal(JSON.stringify(d), before)
  const pdf = buildExportDocument(d, paginatedProducts, selected, [], undefined, branding)
  assert.equal((pdf.match(/class="export-page"/g) ?? []).length, composed.length)
  assert.match(pdf, /break-after:page/); assert.match(pdf, /last-child\{break-after:auto/)
})

test('image, post and story are composed to their own dimensions, not resized PDF pages', () => {
  const c = capabilities(), d = design(c)
  const selections = ['PRINT_PDF', 'IMAGE', 'SOCIAL'].map((target) => createExportConfiguration(c, target))
  const post = { ...selections[2], socialProfileId: 'INSTAGRAM_POST' }
  const story = { ...selections[2], socialProfileId: 'INSTAGRAM_STORY' }
  const printPages = pages(d, selections[0]), imagePages = pages(d, selections[1])
  const postPages = pages(d, post), storyPages = pages(d, story)
  assert.match(postPages[0].html, /@page\{size:1080px 1350px/)
  assert.match(storyPages[0].html, /@page\{size:1080px 1920px/)
  assert.notEqual(postPages.length, storyPages.length)
  assert.ok(imagePages.length >= printPages.length)
  for (const composed of [imagePages, postPages, storyPages]) {
    const all = composed.map((page) => page.html).join('')
    for (const product of paginatedProducts) assert.equal(all.split(product.name).length - 1, 1)
  }
})

test('selection preserves original numbering/order for images and PDF; stale pages are rejected', () => {
  const c = capabilities(), selected = createExportConfiguration(c, 'IMAGE'), composed = pages(design(c), selected)
  assert.ok(composed.length > 2)
  assert.deepEqual(selectExportPages(composed, { ...selected, pages: [2, 0] }).map((page) => page.index), [0, 2])
  assert.equal(selectExportPages(composed, selected).length, composed.length)
  assert.throws(() => selectExportPages(composed, { ...selected, pages: [99] }), /selección de páginas/)
  assert.deepEqual(selectExportPages(composed, { ...selected, target: 'PRINT_PDF', pages: [1] }).map((page) => page.index), [1])
  assert.throws(() => selectExportPages(composed, { ...selected, target: 'PRINT_PDF', pages: [99] }), /selección de páginas/)
})

test('PDF contains only the chosen original pages; a fresh export selects all by default', () => {
  const c = capabilities(), d = design(c), selected = createExportConfiguration(c, 'PRINT_PDF')
  assert.equal(selected.pages, undefined)
  const composed = pages(d, selected)
  const subset = buildExportDocument(d, paginatedProducts, { ...selected, pages: [2, 0] }, [], undefined, branding)
  const expected = selectExportPages(composed, { ...selected, pages: [2, 0] })
  assert.equal((subset.match(/class="export-page"/g) ?? []).length, 2)
  assert.ok(subset.indexOf('Menú real · 1') < subset.indexOf('Menú real · 3'))
  for (const product of paginatedProducts) {
    const included = expected.some((page) => page.html.includes(product.name))
    assert.equal(subset.includes(product.name), included, `Incorrect page selection for ${product.name}`)
  }
  assert.equal((buildExportDocument(d, paginatedProducts, selected, [], undefined, branding).match(/class="export-page"/g) ?? []).length, composed.length)
})

test('products never split; oversized blocks, missing roles, clipping and complex layouts fail visibly', () => {
  for (const mutate of [
    (d) => { d.document.layers[2].children[1].rowHeight = 9000 },
    (d) => { d.document.layers[2].rotation = 30 },
    (d) => { d.document.layers[2].overflow = 'clip' },
    (d) => { d.document.layers[2].type = 'repeat'; d.document.layers[2].columns = 2 },
    (d) => { d.document.layers.push({ id: 'unassigned', type: 'text', x: 0, y: 0, text: 'No perder', fontSize: 20 }) },
    (d) => { d.publishedTemplateExportConfiguration.pagination.contentLayerId = 'missing' },
  ]) {
    const d = design(); mutate(d)
    assert.throws(() => pages(d, createExportConfiguration(capabilities(), 'PRINT_PDF')), /Paginación:/)
  }
})

test('long descriptions increase row height and never overlap adjacent products', () => {
  const products = structuredClone(paginatedProducts)
  products[0].characteristics[0].text = 'Descripción larga '.repeat(70)
  const c = createExportConfiguration(capabilities(), 'PRINT_PDF')
  const normal = pages(design(), c)
  const long = pages(design(), c, products)
  assert.ok(long.length >= normal.length)
  assert.equal(long.map((page) => page.html).join('').split(products[0].name).length - 1, 1)
})

test('empty inventory has one branded page, not dummy products; header/footer repetition is configurable', () => {
  const c = capabilities(), selected = createExportConfiguration(c, 'PRINT_PDF')
  assert.equal(pages(design(c), selected, []).length, 1)
  c.pagination.repeatHeader = false; c.pagination.repeatFooter = false
  const composed = pages(design(c), selected)
  const all = composed.map((page) => page.html).join('')
  assert.equal(all.split('Marca real').length - 1, 1)
  assert.equal(all.split('Pie de página').length - 1, 1)
  assert.match(composed[0].html, /Marca real/)
  assert.match(composed.at(-1).html, /Pie de página/)
})

test('pagination is not auto-enabled for long fixed artwork; no mutation of device output', () => {
  const c = capabilities(); c.print.layouts = ['SINGLE_PAGE']; delete c.pagination
  const d = design(c), selected = createExportConfiguration(c, 'PRINT_PDF')
  const single = pages(d, selected)
  assert.equal(single.length, 1)
  assert.match(getExportFitWarning(single, selected), /muy reducido/)
  assert.equal(createExportConfiguration(c, 'SOCIAL').composition, 'SINGLE_PAGE')
})

test('nested characteristics remain inside an atomic product, not spread over two pages', () => {
  const d = design(), selected = createExportConfiguration(capabilities(), 'PRINT_PDF')
  d.document.layers[2].children[1].children.push({
    id: 'features', type: 'list', source: '{{product.characteristics}}', x: 0, y: 80, height: 'auto', width: 760, gap: 10,
    children: [{ id: 'feature', type: 'text', x: 0, y: 0, width: 760, text: '{{item}}', fontSize: 20, fill: '#ffffff' }],
  })
  const products = structuredClone(paginatedProducts)
  products[0].characteristics = Array.from({ length: 8 }, (_, i) => ({ text: `Característica exclusiva ${i}` }))
  const composed = pages(d, selected, products)
  const productPage = composed.find((page) => page.html.includes('Producto único 01'))
  for (let i = 0; i < 8; i++) assert.match(productPage.html, new RegExp(`Característica exclusiva ${i}`))
})

test('publication validates explicit list and header/footer bindings without uploading invalid artwork', async () => {
  const input = { name: 'Paginated', description: '', categoryId: 'any', hasInventory: true, inventoryType: 'PRODUCTS', uniqueProductService: false,
    uniqueItemType: null, modality: 'BOTH', document: paginatedDocument, sampleData: {}, exportConfiguration: capabilities() }
  const valid = await createPublishedTemplatePreview(input, async () => { throw new Error('No uploads') })
  assert.deepEqual(valid.configuration.exportConfiguration.pagination, pagination)
  const invalid = structuredClone(input)
  invalid.exportConfiguration.pagination.contentLayerId = 'deleted-list'
  await assert.rejects(createPublishedTemplatePreview(invalid, async () => { throw new Error('Should not upload') }), /Paginación:/)
})

test('decorative header sits at page edge without shifting artwork down for a negative logo; body keeps its margins', () => {
  const source = structuredClone(decorativeHeaderDocument)
  const original = JSON.stringify(source)
  let composed
  renderTemplateDocument(source, { product: { productWithCategories: [{ title: 'Categoría', products: [{ title: 'Producto' }] }] } }, {
    pageLayout: (doc) => {
      composed = paginateTemplate(doc, decorativeHeaderSettings, 1080, 1350, 48)
      return composed
    },
  })
  const header = composed[0].layers.find((layer) => layer.id === 'page-header')
  const content = composed[0].layers.find((layer) => layer.id === 'page-content')
  assert.equal(header.x, 0); assert.equal(header.y, 0); assert.equal(header.scaleX, 1)
  assert.equal(header.children.find((layer) => layer.id === 'left-art').y, 0)
  assert.equal(header.children.find((layer) => layer.id === 'logo').y, -26)
  assert.equal(content.x, 48); assert.equal(content.y, 48)
  assert.ok(content.y + content.children[0].y * content.scaleY > 320, 'Category overlaps the header')
  assert.equal(JSON.stringify(source), original)
})

test('mobile inventory reserves header height after scaling, independent of category id; desktop stays unchanged', () => {
  const source = structuredClone(decorativeHeaderDocument)
  source.layers.at(-1).id = 'renamed-inventory'
  let mobile, desktop
  const data = { product: { productWithCategories: [{ title: 'Categoría', products: [{ title: 'Producto' }] }] } }
  const original = JSON.stringify(source)
  renderTemplateDocument(source, data, { fontScale: 1.5, logoScale: 1.1, mobileResponsive: true,
    pageLayout: (doc) => { mobile = doc; return [doc] } })
  renderTemplateDocument(source, data, { pageLayout: (doc) => { desktop = doc; return [doc] } })
  assert.equal(mobile.layers.find((layer) => layer.id === 'renamed-inventory').y, 344)
  assert.equal(desktop.layers.find((layer) => layer.id === 'renamed-inventory').y, 285)
  assert.equal(mobile.layers.find((layer) => layer.id === 'left-art').y, 0)
  assert.equal(JSON.stringify(source), original)
})

test('header inside margins remains an explicit alternative for a letterhead', () => {
  const settings = { ...decorativeHeaderSettings, headerInset: true }
  let composed
  renderTemplateDocument(decorativeHeaderDocument, {}, { pageLayout: (doc) => {
    composed = paginateTemplate(doc, settings, 210, 297, 10)
    return composed
  } })
  const header = composed[0].layers.find((layer) => layer.id === 'page-header')
  assert.equal(header.x, 10); assert.equal(header.y, 10)
  assert.equal(header.scaleX, 190 / 1080)
  const c = capabilities()
  c.pagination.headerInset = 'true'
  assert.throws(() => parseTemplateExportConfiguration(c), /encabezado/)
})

test('PDF 1/2/4 per sheet validates old choices and rejects tampered or digital N-up settings', () => {
  const c = capabilities(), selected = createExportConfiguration(c, 'PRINT_PDF')
  for (const count of [undefined, 1, 2, 4]) assert.ok(validateExportConfiguration({ ...selected, pagesPerSheet: count }, c))
  for (const count of [0, 3, 8, -1, NaN, '2', null]) assert.equal(validateExportConfiguration({ ...selected, pagesPerSheet: count }, c), false)
  for (const target of ['IMAGE', 'SOCIAL']) assert.equal(validateExportConfiguration({ ...createExportConfiguration(c, target), pagesPerSheet: 2 }, c), false)
  assert.equal(validateExportConfiguration({ ...selected, composition: 'SINGLE_PAGE', pagesPerSheet: 2 }, c), false)
})

test('six selected logical pages produce six, three or two physical sheets without duplicating blank slots', () => {
  const c = capabilities(), d = design(c), selected = createExportConfiguration(c, 'PRINT_PDF')
  const composed = pages(d, selected)
  assert.ok(composed.length >= 6)
  for (const count of [1, 2, 4]) {
    const choice = { ...selected, pages: [0, 1, 2, 3, 4, 5], pagesPerSheet: count }
    const output = getExportOutputPages(composed, choice)
    assert.equal(output.length, Math.ceil(6 / count))
    if (count > 1) {
      assert.deepEqual(output.flatMap((sheet) => sheet.sourcePageIndices), [0, 1, 2, 3, 4, 5])
      assert.equal((output.at(-1).html.match(/class="export-sheet-slot"/g) ?? []).length, 2)
      const html = buildExportDocument(d, paginatedProducts, choice, [], undefined, branding)
      assert.equal((html.match(/class="export-sheet"/g) ?? []).length, Math.ceil(6 / count))
      const source = composed.slice(0, 6).map((page) => page.html).join('')
      for (const product of paginatedProducts) assert.equal(html.split(product.name).length - 1, source.includes(product.name) ? 1 : 0)
      const masks = [...html.matchAll(/<clipPath id="([^"]+)"/g)].map((match) => match[1])
      assert.equal(new Set(masks).size, masks.length)
    }
  }
})

test('selection precedes imposition, preserves source order, and never recomposes or mutates the logical pages', () => {
  const c = capabilities(), selected = createExportConfiguration(c, 'PRINT_PDF'), composed = pages(design(c), selected)
  const before = JSON.stringify(composed)
  const output = getExportOutputPages(composed, { ...selected, pages: [5, 0, 2], pagesPerSheet: 2 })
  assert.deepEqual(output.map((page) => page.sourcePageIndices), [[0, 2], [5]])
  assert.equal(output.length, 2)
  assert.equal(JSON.stringify(composed), before)
  assert.equal((output[1].html.match(/class="export-sheet-slot"/g) ?? []).length, 1)
  assert.match(output[0].html, /@page\{size:297mm 210mm/)
  assert.match(output[0].html, /break-after:auto!important/)
})

test('sheet geometry fits complete pages without stretching and optimizes orientation', () => {
  for (const [width, height] of [[210, 297], [297, 210], [215.9, 279.4], [30, 200]]) {
    for (const count of [1, 2, 4]) {
      const layout = getPrintSheetLayout(width, height, count)
      assert.equal(layout.columns * layout.rows, count)
      assert.ok(width * layout.scale <= layout.cellWidth + 1e-8)
      assert.ok(height * layout.scale <= layout.cellHeight + 1e-8)
      assert.ok(layout.scale > 0 && layout.scale <= 1)
    }
  }
  assert.deepEqual([getPrintSheetLayout(210, 297, 2).width, getPrintSheetLayout(210, 297, 2).height], [297, 210])
  assert.deepEqual([getPrintSheetLayout(297, 210, 2).width, getPrintSheetLayout(297, 210, 2).height], [210, 297])
  assert.equal(getPrintSheetLayout(210, 297, 4).scale, 0.5)
})
