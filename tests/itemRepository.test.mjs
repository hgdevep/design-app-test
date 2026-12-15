import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

// Load the real repository/mapper, replacing only the Supabase transport.
const transportKey = Symbol.for('itemRepositoryTest.transport')
const configUrl = new URL('../src/data/config/supabase/SupabaseConfig.ts', import.meta.url).href
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context)
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    if (url === configUrl) return {
      format: 'module', shortCircuit: true,
      source: `export const supabase = { from(table) { return globalThis[Symbol.for('itemRepositoryTest.transport')].from(table) } }`,
    }
    return nextLoad(url, context)
  },
})
const { SupabaseItemRepository } = await import('../src/data/repositories/supabase/SupabaseItemRepository.ts')
hooks.deregister()

function fixture(tipo) {
  const metadata = { estado: 'ACTIVE', fechaCreacion: '2026-12-10', fechaEliminacion: null }
  const tables = {
    ProductosServicios: [
      { ...metadata, id: 'item', negocioId: 'business', categoriaId: 'category', tipo, nombre: 'Original', precio: 10, moneda: 'USD' },
      { ...metadata, id: 'other-item', negocioId: 'other-business', categoriaId: 'category', tipo, nombre: 'Otro', precio: 30, moneda: 'USD' },
    ],
    CategoriasProductosServicios: [
      { ...metadata, id: 'category', negocioId: null, tipo, nombre: 'Categoría original' },
      { ...metadata, id: 'new-category', negocioId: null, tipo, nombre: 'Otra categoría' },
    ],
    CaracteristicasProductosServicios: [
      { ...metadata, id: 'feature-1', productoServicioId: 'item', texto: 'Primera característica', orden: 0 },
      { ...metadata, id: 'feature-2', productoServicioId: 'item', texto: 'Segunda característica', orden: 1 },
      { ...metadata, id: 'other-feature', productoServicioId: 'other-item', texto: 'Otro detalle', orden: 0 },
    ],
    ImagenesProductosServicios: [
      { ...metadata, id: 'image', productoServicioId: 'item', url: 'https://example.com/image.jpg', orden: 0, esPrincipal: true },
    ],
  }
  const writes = []
  const transport = {
    from(table) {
      let operation = 'select'
      let values
      let single = false
      const filters = []
      const query = {
        select() { return query },
        update(input) { operation = 'update'; values = input; return query },
        insert(input) { operation = 'insert'; values = input; return query },
        eq(key, value) { filters.push((row) => row[key] === value); return query },
        in(key, value) { filters.push((row) => value.includes(row[key])); return query },
        order() { return query },
        maybeSingle() { single = true; return query },
        single() { single = true; return query },
        then(resolve, reject) {
          return Promise.resolve().then(() => {
            let rows = tables[table].filter((row) => filters.every((filter) => filter(row)))
            if (operation !== 'select') writes.push({ table, operation, values: structuredClone(values) })
            if (operation === 'update') rows.forEach((row) => Object.assign(row, values))
            if (operation === 'insert') {
              rows = (Array.isArray(values) ? values : [values]).map((value, index) => ({
                ...metadata, id: `insert-${tables[table].length + index}`, ...value,
              }))
              tables[table].push(...rows)
            }
            return { data: structuredClone(single ? rows[0] ?? null : rows), error: null }
          }).then(resolve, reject)
        },
      }
      return query
    },
  }
  globalThis[transportKey] = transport
  return { tables, writes, repository: new SupabaseItemRepository() }
}

const identity = { negocioId: 'business', id: 'item' }

for (const tipo of ['PRODUCT', 'SERVICE']) {
  for (const [input, expected] of [
    [{ price: 25 }, { precio: 25 }],
    [{ name: ' Nuevo nombre ' }, { nombre: 'Nuevo nombre' }],
    [{ categoria: 'Otra categoría' }, { categoriaId: 'new-category' }],
    [{ currency: 'EUR' }, { moneda: 'EUR' }],
    [{ name: 'Nuevo', price: 50 }, { nombre: 'Nuevo', precio: 50 }],
    [{ price: 25, characteristics: undefined }, { precio: 25 }],
  ]) {
    test(`${tipo}: ${JSON.stringify(input)} writes only supplied fields and preserves all related data`, async () => {
      const { repository, tables, writes } = fixture(tipo)
      const before = structuredClone(tables)
      const updated = await repository.update({ ...identity, ...input })
      assert.deepEqual(tables.ProductosServicios[0], { ...before.ProductosServicios[0], ...expected })
      assert.deepEqual(tables.ProductosServicios[1], before.ProductosServicios[1])
      assert.deepEqual(tables.CaracteristicasProductosServicios, before.CaracteristicasProductosServicios)
      assert.deepEqual(tables.ImagenesProductosServicios, before.ImagenesProductosServicios)
      assert.deepEqual(tables.CategoriasProductosServicios, before.CategoriasProductosServicios)
      assert.deepEqual(writes, [{ table: 'ProductosServicios', operation: 'update', values: expected }])
      assert.deepEqual(updated.characteristics.map((entry) => entry.id), ['feature-1', 'feature-2'])
      assert.equal(updated.images[0].id, 'image')
    })
  }

  for (const characteristics of [[' Editada ', 'Otra', ''], []]) {
    test(`${tipo}: explicit characteristics ${JSON.stringify(characteristics)} do not rewrite general fields or images`, async () => {
      const { repository, tables, writes } = fixture(tipo)
      const before = structuredClone(tables)
      const updated = await repository.update({ ...identity, characteristics })
      assert.deepEqual(tables.ProductosServicios, before.ProductosServicios)
      assert.deepEqual(tables.ImagenesProductosServicios, before.ImagenesProductosServicios)
      assert.deepEqual(tables.CaracteristicasProductosServicios.find((row) => row.id === 'other-feature'), before.CaracteristicasProductosServicios[2])
      assert.ok(writes.every((write) => write.table === 'CaracteristicasProductosServicios'))
      assert.deepEqual(updated.characteristics.map((entry) => entry.text), characteristics.map((value) => value.trim()).filter(Boolean))
    })
  }

  test(`${tipo}: an empty patch does not write anything`, async () => {
    const { repository, tables, writes } = fixture(tipo)
    const before = structuredClone(tables)
    await repository.update(identity)
    assert.deepEqual(tables, before)
    assert.deepEqual(writes, [])
  })

  test(`${tipo}: a stale read cannot overwrite another edit to unrelated fields`, async () => {
    const { repository, tables } = fixture(tipo)
    const getById = repository.getById.bind(repository)
    let firstRead = true
    repository.getById = async (...args) => {
      const item = await getById(...args)
      if (firstRead) {
        firstRead = false
        Object.assign(tables.ProductosServicios[0], { nombre: 'Edición concurrente', moneda: 'EUR' })
      }
      return item
    }
    const updated = await repository.update({ ...identity, price: 80 })
    assert.equal(updated.price, 80)
    assert.equal(updated.name, 'Edición concurrente')
    assert.equal(updated.currency, 'EUR')
  })
}

test('an inaccessible item is rejected without writes', async () => {
  const { repository, writes } = fixture('PRODUCT')
  await assert.rejects(repository.update({ ...identity, negocioId: 'wrong-business', price: 20 }), /No se encontró/)
  assert.deepEqual(writes, [])
})
