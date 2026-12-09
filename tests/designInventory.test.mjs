import assert from 'node:assert/strict'
import { getDesignItems } from '../src/helpers/designInventory.ts'
import { test } from 'node:test'
import { GetDesignInventory } from '../src/data/useCases/GetDesignInventory.ts'
import { loadDesignInventory } from '../src/data/repositories/supabase/designInventoryQuery.ts'

const design = {
  id: 'design', businessId: 'business', hasInventory: true,
  uniqueProductService: false, uniqueItemType: null, inventoryType: 'BOTH',
}

test('designs without inventory do not invoke any inventory repository request', async () => {
  let calls = 0
  const useCase = new GetDesignInventory({ getInventory: async () => { calls++; return [] } })
  assert.deepEqual(await useCase.execute({ ...design, hasInventory: false }), [])
  assert.deepEqual(await useCase.execute(null), [])
  assert.equal(calls, 0)
})

test('unique product/service requests one record of the selected type', async () => {
  const calls = []
  const useCase = new GetDesignInventory({ getInventory: async (query) => { calls.push(query); return [] } })
  for (const type of ['PRODUCT', 'SERVICE']) {
    await useCase.execute({ ...design, uniqueProductService: true, uniqueItemType: type })
  }
  assert.deepEqual(calls.map((query) => [query.limit, query.itemType]), [[1, 'PRODUCT'], [1, 'SERVICE']])
  assert.ok(calls.every((query) => query.designId === 'design' && query.businessId === 'business'))
})

test('non-unique designs request enabled inventory without a single-item limit', async () => {
  const calls = []
  const useCase = new GetDesignInventory({ getInventory: async (query) => { calls.push(query); return [] } })
  for (const type of ['PRODUCTS', 'SERVICES', 'BOTH']) await useCase.execute({ ...design, inventoryType: type })
  assert.deepEqual(calls.map((query) => [query.limit, query.itemType]), [[null, 'PRODUCT'], [null, 'SERVICE'], [null, null]])
})

function clientWithPages(pages) {
  const calls = []
  let page = 0
  const client = {
    from(table) {
      const operations = [['from', table]]
      calls.push(operations)
      const query = {}
      for (const method of ['select', 'eq', 'order', 'limit', 'range']) {
        query[method] = (...args) => { operations.push([method, ...args]); return query }
      }
      query.then = (resolve, reject) => Promise.resolve(pages[page++]).then(resolve, reject)
      return query
    },
  }
  return { client, calls }
}

const row = (id = 'p') => ({
  orden: 0,
  producto: {
    id, nombre: id, negocioId: 'business', tipo: 'PRODUCT', precio: 10, moneda: 'USD', estado: 'ACTIVE',
    categoria: { nombre: 'Categoría' },
    caracteristicas: [{ texto: 'Segundo', orden: 2 }, { texto: 'Primero', orden: 1 }],
    imagenes: [{ url: 'second', orden: 2 }, { url: 'first', orden: 1 }],
  },
})

test('provider joins enabled DisenosInventario and applies limit(1) before requesting', async () => {
  const { client, calls } = clientWithPages([{ data: [row()], error: null }])
  const items = await loadDesignInventory(client, { designId: 'design', businessId: 'business', itemType: 'PRODUCT', limit: 1 })
  const operations = calls[0]
  assert.deepEqual(operations[0], ['from', 'DisenosInventario'])
  for (const filter of [
    ['disenoId', 'design'], ['estado', 'ACTIVE'], ['producto.negocioId', 'business'],
    ['producto.estado', 'ACTIVE'], ['producto.tipo', 'PRODUCT'],
    ['producto.caracteristicas.estado', 'ACTIVE'], ['producto.imagenes.estado', 'ACTIVE'],
  ]) assert.ok(operations.some((operation) => JSON.stringify(operation) === JSON.stringify(['eq', ...filter])))
  assert.ok(operations.some((operation) => operation[0] === 'limit' && operation[1] === 1))
  assert.ok(!operations.some((operation) => operation[0] === 'range'))
  assert.equal(calls.length, 1)
  assert.deepEqual(items[0].characteristics.map((item) => item.text), ['Primero', 'Segundo'])
  assert.deepEqual(items[0].images.map((item) => item.url), ['first', 'second'])
})

test('all enabled records are paginated beyond the API page cap, preserving order', async () => {
  const { client, calls } = clientWithPages([
    { data: Array.from({ length: 500 }, (_, index) => row(`p${index}`)), error: null },
    { data: [row('last')], error: null },
  ])
  const items = await loadDesignInventory(client, { designId: 'design', businessId: 'business', itemType: null, limit: null })
  assert.equal(items.length, 501)
  assert.equal(items.at(-1).id, 'last')
  assert.deepEqual(calls.map((operations) => operations.find((op) => op[0] === 'range')), [['range', 0, 499], ['range', 500, 999]])
  assert.ok(calls.every((operations) => !operations.some((op) => op[0] === 'limit')))
})

test('query errors are not replaced with demo inventory', async () => {
  const error = new Error('Denied')
  const { client } = clientWithPages([{ data: null, error }])
  await assert.rejects(loadDesignInventory(client, { designId: 'design', businessId: 'business', itemType: null, limit: null }), /Denied/)
})
test('selected design order wins over catalogue order without changing either source', () => {
  const items = [{ id: 'c' }, { id: 'a' }, { id: 'disabled' }, { id: 'b' }]
  const design = { hasInventory: true, inventoryProductIds: ['a', 'b', 'missing', 'c'] }
  const before = structuredClone({ items, design })
  assert.deepEqual(getDesignItems(design, items).map((item) => item.id), ['a', 'b', 'c'])
  assert.deepEqual({ items, design }, before)
})
