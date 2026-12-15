import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getInventoryListLayout, moveInventoryEntry, orderInventoryItems, replaceInventorySubset } from '../src/helpers/designInventoryOrder.ts'
import { SaveDesignInventory } from '../src/data/useCases/SaveDesignInventory.ts'
import { applyCategoryInventory, configureTemplateInventory } from '../src/helpers/templatePublication.ts'
import { renderTemplateDocument } from '../src/helpers/templateRenderer.ts'

const design = (source, extra = {}) => ({ uniqueProductService: false, uniqueItemType: null,
  document: { layers: [{ id: 'wrapper', type: 'group', children: [{ id: 'list', type: 'repeat', source }] }] },
  ...extra })

test('ordering is available only for real product/service/inventory list bindings, with or without categories', () => {
  for (const source of ['product.productList', 'product.productLists', 'service.serviceList', 'service.serviceLists',
    'inventory.inventoryList', 'inventory.inventoryLists', 'product.productWithCategories', 'service.serviceWithCategories', 'inventory.inventoryWithCategories']) {
    assert.equal(getInventoryListLayout(design(`{{ ${source} }}`)).hasList, true, source)
    assert.equal(getInventoryListLayout(design(source, { uniqueProductService: true })).hasList, false)
  }
  for (const source of ['item.products', 'product.features', 'service.characteristics', 'other.list', '']) {
    assert.equal(getInventoryListLayout(design(source)).hasList, false, source)
  }
  assert.equal(getInventoryListLayout({ ...design('inventory.inventoryList'), uniqueItemType: 'PRODUCT' }).hasList, false)
  assert.equal(getInventoryListLayout({ ...design('product.productList'), document: { layers: [] } }).hasList, false)
  assert.equal(getInventoryListLayout({ ...design('product.productList'), document: { layers: [
    { type: 'group', visible: false, children: [{ type: 'list', source: 'product.productList' }] },
  ] } }).hasList, false)
  assert.equal(getInventoryListLayout(design('inventory.inventoryWithCategories')).categorizedInventory, true)
  assert.equal(getInventoryListLayout(design('inventory.inventoryList')).categorizedInventory, false)
})

test('reordering respects saved IDs, keeps hidden types in place and never mutates the catalog', () => {
  const items = [{ id: 'burger1' }, { id: 'delivery' }, { id: 'burger2' }, { id: 'dog' }]
  const before = structuredClone(items)
  assert.deepEqual(orderInventoryItems(items, ['dog', 'burger2', 'missing', 'dog']).map((item) => item.id),
    ['dog', 'burger2', 'burger1', 'delivery'])
  const products = [items[0], items[2], items[3]]
  const reordered = moveInventoryEntry(products, 2, 0)
  assert.deepEqual(replaceInventorySubset(items, reordered).map((item) => item.id), ['dog', 'delivery', 'burger1', 'burger2'])
  assert.deepEqual(items, before)
  assert.equal(moveInventoryEntry(items, 0, -1), items)
})

test('save use case preserves ordered IDs and rejects duplicates, other businesses and deleted products', async () => {
  const calls = []
  const save = new SaveDesignInventory({ saveInventory: async (...input) => calls.push(input) })
  const first = { id: 'one', negocioId: 'business', status: 'ACTIVE' }
  const second = { ...first, id: 'two' }
  await save.execute('business', 'design', [second, first])
  assert.deepEqual(calls[0], ['design', 'business', [second, first]])
  await save.execute('business', 'design', [])
  for (const items of [[first, first], [{ ...first, negocioId: 'other' }], [{ ...first, status: 'DELETED' }]]) {
    assert.throws(() => save.execute('business', 'design', items), /no es válido/)
  }
  assert.equal(calls.length, 2)
})

test('all list aliases preserve category/item order, including interleaved mixed inventory', () => {
  const items = [
    { id: 'delivery', type: 'SERVICIO', category: 'Entrega', name: 'Servicio primero' },
    { id: 'dog', type: 'PRODUCTO', category: 'Perros', name: 'Perro segundo' },
    { id: 'burger2', type: 'PRODUCTO', category: 'Hamburguesas', name: 'Doble tercero' },
    { id: 'burger1', type: 'PRODUCTO', category: 'Hamburguesas', name: 'Clásica cuarto' },
  ].map((item) => ({ ...item, price: null, currency: 'USD', characteristics: [], images: [] }))
  const config = { hasInventory: true, inventoryType: 'BOTH', uniqueItemType: null }
  const data = applyCategoryInventory({}, items, config)
  assert.deepEqual(data.inventory.inventoryList.map((item) => item.id), items.map((item) => item.id))
  assert.deepEqual(data.product.productWithCategories.map((group) => group.name), ['Perros', 'Hamburguesas'])
  assert.deepEqual(data.product.productWithCategories[1].products.map((item) => item.id), ['burger2', 'burger1'])
  assert.deepEqual(data.service.serviceWithCategories.map((group) => group.name), ['Entrega'])
  assert.deepEqual(data.inventory.inventoryWithCategories.map((group) => group.name), ['Entrega', 'Perros', 'Hamburguesas'])
  for (const source of ['inventory.inventoryList', 'inventory.inventoryLists']) {
    const svg = renderTemplateDocument({ version: 1, width: 600, height: 1000, background: '#fff', layers: [
      { id: 'list', type: 'list', x: 0, y: 0, width: 600, source, children: [
        { id: 'name', type: 'text', x: 0, y: 0, width: 600, text: '{{item.name}}' },
      ] },
    ] }, data)
    const positions = items.map((item) => svg.indexOf(item.name))
    assert.ok(positions.every((value, index) => value >= 0 && (!index || value > positions[index - 1])))
  }
  const limited = configureTemplateInventory(data, config, { products: 1, services: 1 })
  assert.equal(limited.product.productList[0].id, 'dog')
  assert.deepEqual(limited.inventory.inventoryList.map((item) => item.id), ['delivery', 'dog'])
  assert.equal(data.inventory.inventoryList.length, 4)
})
