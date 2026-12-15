import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyCategoryInventory } from '../src/helpers/templatePublication.ts'
import { expandTemplateLayers, resolveTemplateString } from '../src/helpers/templateDocument.ts'
import { renderTemplateDocument } from '../src/helpers/templateRenderer.ts'
import { formatBolivarEquivalent } from '../src/helpers/exchangeRate.ts'
import { calculateOrderTotals } from '../src/helpers/orders.ts'
import { ItemMapper } from '../src/data/mappers/supabase/ItemMapper.ts'

const rate = { currency: 'usd', amount: 939.55 }
const config = { hasInventory: true, inventoryType: 'BOTH', uniqueItemType: null }
const item = { id: 'no-price', type: 'PRODUCTO', category: 'General', name: 'Sin importe',
  price: null, currency: 'USD', characteristics: [], images: [], order: 0 }

test('category inventory keeps unpriced products/services, with both price bindings empty', () => {
  const data = applyCategoryInventory({}, [item, { ...item, id: 'service', type: 'SERVICIO' }], config, rate)
  for (const row of data.inventory.inventoryList) {
    assert.equal(row.price, '')
    assert.equal(row.priceLocal, '')
  }
  for (const [type, namespace] of [['PRODUCT', 'product'], ['SERVICE', 'service']]) {
    const single = applyCategoryInventory({}, [{ ...item, type: type === 'PRODUCT' ? 'PRODUCTO' : 'SERVICIO' }],
      { ...config, uniqueItemType: type }, rate)
    assert.equal(single[namespace].price, '')
    assert.equal(single[namespace].priceLocal, '')
  }
  const priced = applyCategoryInventory({}, [{ ...item, price: 5 }], config, rate)
  assert.equal(priced.product.productList[0].price, '$5.00')
  assert.equal(priced.product.productList[0].priceLocal, 'Bs. 4.697,75')
  assert.equal(item.price, null)
})

test('SVG, raw nullable bindings and local equivalents never invent a zero or a metatag', () => {
  const layers = [
    { id: 'price', type: 'text', x: 0, y: 0, text: '{{product.price}}', hideIfEmpty: true },
    { id: 'local', type: 'text', x: 0, y: 40, text: '{{product.priceLocal}}', hideIfEmpty: true },
  ]
  const data = { product: { price: null, priceLocal: 'Stale local price' } }
  assert.deepEqual(expandTemplateLayers(layers, data), [])
  const svg = renderTemplateDocument({ version: 1, width: 600, height: 800, background: '#FFFFFF', layers }, data)
  assert.doesNotMatch(svg, /\{\{|Stale local price|\$0|Bs\.|>null</)
  assert.equal(expandTemplateLayers(layers, data, { preserveTextBindings: true })[0].text, '{{product.price}}')
  assert.equal(resolveTemplateString('{{item.price}}', { 'item.price': null }), '')
  assert.equal(formatBolivarEquivalent(null, 'USD', rate), null)
})

test('mappers preserve null and order totals do not treat unpriced items as free', () => {
  assert.equal(ItemMapper.toEntity({ id: 'item', precio: null }).price, null)
  assert.deepEqual(calculateOrderTotals([
    { id: 'unpriced', price: null, currency: 'EUR' }, { id: 'priced', price: 2.5, currency: 'USD' },
  ], { unpriced: 3, priced: 2 }), { USD: 5 })
})
