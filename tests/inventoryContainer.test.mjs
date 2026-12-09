import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renderTemplateDocument } from '../src/helpers/templateRenderer.ts'
import { buildDesignArtwork, buildDesignDocument } from '../src/helpers/designDocument.ts'

const items = Array.from({ length: 8 }, (_, index) => ({ title: `ITEM_${index + 1}`, price: '$10', type: 'SERVICIO' }))
const doc = (source, patch = {}) => ({
  version: 1, width: 600, height: 800, background: '#fff',
  layers: [{
    id: 'inventory', type: 'list', source: `{{${source}}}`, x: 0, y: 0, width: 400,
    height: 300, rowHeight: 100, gap: 0,
    children: [{ id: 'title', type: 'text', x: 0, y: 0, width: 400, fontSize: 20, text: '{{item.title}}' }],
    ...patch,
  }],
})
const count = (svg) => (svg.match(/ITEM_\d/g) ?? []).length
const render = (source, patch = {}, options = {}) => renderTemplateDocument(doc(source, patch), { [source]: items }, { fitInventoryToContainer: true, ...options })

test('all product/service/inventory aliases show only full items fitting their original fixed container', () => {
  for (const source of ['product.productList', 'product.productLists', 'service.serviceList', 'service.serviceLists', 'inventory.inventoryList', 'inventory.inventoryLists']) {
    assert.equal(count(render(source)), 3, source)
    assert.equal(count(render(source, { height: 299 })), 2)
    assert.equal(count(render(source, { height: 99 })), 0, 'Never draw a cut-off first item')
    assert.equal(count(render(source, { height: 800, limit: 3 })), 3, 'Explicit count maximum wins even when more fit')
    assert.equal(count(render(source, { height: 800, limit: null })), 8, 'Unlimited draws all if there is room')
  }
})

test('business maxima and per-list maxima are both respected before applying the geometric fit', () => {
  const source = doc('service.serviceList', { height: 800, limit: 4 })
  const before = structuredClone(source)
  source.inventoryLimits = { services: 3 }
  assert.equal(count(renderTemplateDocument(source, { service: { serviceList: items } }, { fitInventoryToContainer: true })), 3)
  source.layers[0].height = 250
  assert.equal(count(renderTemplateDocument(source, { service: { serviceList: items } }, { fitInventoryToContainer: true })), 2)
  assert.deepEqual(source.layers[0].children, before.layers[0].children)
  assert.equal(items.length, 8, 'The inventory is not changed')
})

test('auto-height lists use the remaining parent/canvas height, including scales and nested fixed groups', () => {
  assert.equal(count(render('service.serviceList', { height: 'auto', y: 500 })), 3)
  assert.equal(count(render('service.serviceList', { height: 'auto', y: 500, scaleY: 2 })), 1)
  const source = doc('service.serviceList', { height: 'auto', y: 30, scaleY: 2 })
  source.layers = [{ id: 'container', type: 'group', x: 0, y: 100, height: 450, width: 500, children: source.layers }]
  assert.equal(count(renderTemplateDocument(source, { service: { serviceList: items } }, { fitInventoryToContainer: true })), 2)
})

test('font scaling and multiline names recalculate how many whole items fit without modifying JSON', () => {
  const source = doc('service.serviceList', { height: 210, rowHeight: 10, gap: 10, width: 150 })
  source.layers[0].children[0].width = 150
  const data = { service: { serviceList: items.map((item) => ({ ...item, title: `${item.title} con nombre largo` })) } }
  const original = structuredClone(source)
  const reference = count(renderTemplateDocument(source, data, { fitInventoryToContainer: true }))
  const mobile = count(renderTemplateDocument(source, data, { fitInventoryToContainer: true, fontScale: 1.5 }))
  assert.ok(reference > mobile)
  assert.ok(mobile >= 1)
  assert.deepEqual(source, original)
})

test('repeaters keep complete grid rows and reserve the configured bottom padding', () => {
  assert.equal(count(render('service.serviceList', { type: 'repeat', columns: 2, height: 250 })), 4)
  assert.equal(count(render('service.serviceList', { contentPaddingY: 20 })), 2)
})

test('mobile header movement is accounted for before fitting rows into the remaining canvas', () => {
  const source = doc('service.serviceList', { height: 'auto', y: 100 })
  source.layers.unshift({ id: 'heading', type: 'rect', x: 0, y: 0, width: 600, height: 350 })
  assert.equal(count(renderTemplateDocument(source, { service: { serviceList: items } }, { fitInventoryToContainer: true, mobileResponsive: true })), 4)
})

test('public documents opt into container fit; reference artwork and paginated exports do not silently lose items', () => {
  const source = doc('service.serviceList')
  const design = { document: source, previewDocument: { templateDocument: source, sampleData: { service: { serviceList: items } } } }
  assert.equal(count(buildDesignDocument(design, { fitInventoryToContainer: true })), 3, 'Public device policy')
  assert.equal(count(buildDesignDocument(design)), 8, 'Reference shells/thumbnails do not opt in')
  assert.equal(count(buildDesignArtwork(design, { fitInventoryToContainer: true })), 3, 'BasicEditor policy')
  assert.equal(count(buildDesignArtwork(design)), 8, 'Non-paginated reference artwork stays opt-in')
  assert.equal(count(renderTemplateDocument(source, { service: { serviceList: items } }, { fitInventoryToContainer: true, pageLayout: (expanded) => [expanded] })), 8)
})
