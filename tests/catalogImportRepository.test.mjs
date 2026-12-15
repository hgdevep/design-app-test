import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'

const configUrl = new URL('../src/data/config/supabase/SupabaseConfig.ts', import.meta.url).href
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context)
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier) && context.parentURL?.includes('/src/')) return nextResolve(`${specifier}.ts`, context)
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    const result = nextLoad(url, context)
    if (url !== configUrl) return result
    return { ...result, source: result.source.toString()
      .replace('import.meta.env.VITE_SUPABASE_URL', "'https://catalog.example.test'")
      .replace('import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY', "'test-key'") }
  },
})
const { SupabaseItemRepository } = await import('../src/data/repositories/supabase/SupabaseItemRepository.ts')
const { SupabaseCatalogScanRepository } = await import('../src/data/repositories/supabase/SupabaseCatalogScanRepository.ts')
hooks.deregister()

test('bulk import retries partial/lost writes without duplicate items, features or destructive updates', async () => {
  const original = globalThis.fetch
  const calls = []
  const products = new Map()
  const features = new Map()
  let failFeatures = true
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const table = url.pathname.split('/').at(-1)
    const body = init?.body ? JSON.parse(init.body) : null
    calls.push({ url, method: init?.method ?? 'GET', body })
    if (table === 'CategoriasProductosServicios') return Response.json([
      { id: 'cat', nombre: 'Combos', tipo: 'PRODUCT', negocioId: null, estado: 'ACTIVE' },
    ])
    assert.equal(new Headers(init.headers).get('Prefer').includes('resolution=ignore-duplicates'), true)
    assert.equal(url.searchParams.get('on_conflict'), 'id')
    const target = table === 'ProductosServicios' ? products : features
    for (const row of body) if (!target.has(row.id)) target.set(row.id, row)
    if (table === 'CaracteristicasProductosServicios' && failFeatures) {
      failFeatures = false
      return Response.json({ message: 'Response lost after commit' }, { status: 400 })
    }
    return new Response(null, { status: 201 })
  }
  try {
    const repo = new SupabaseItemRepository()
    const input = [{ id: 'stable-item-id', action: 'CREATE', negocioId: 'business', tipo: 'PRODUCT', categoria: 'Combos',
      name: 'Combo', price: null, currency: 'VES', characteristics: [{ id: 'stable-feature-id', text: 'Con papas' }] }]
    await assert.rejects(repo.importItems(input))
    await repo.importItems(input)
    assert.equal(products.size, 1)
    assert.equal(features.size, 1)
    assert.equal(products.get('stable-item-id').precio, null)
    assert.equal(products.get('stable-item-id').moneda, 'VES')
    assert.equal(features.get('stable-feature-id').texto, 'Con papas')
    assert.equal(calls.filter((call) => call.method === 'POST').length, 4)
    assert.ok(calls.every((call) => !['DELETE', 'PATCH'].includes(call.method)))
    const count = calls.length
    await assert.rejects(repo.importItems([...input, { ...input[0], negocioId: 'other' }]), /mismo negocio/)
    assert.equal(calls.length, count)
  } finally { globalThis.fetch = original }
})

test('scan sends businessId/imageDataUrl to deployed function, mapping the response and propagating errors', async () => {
  const originalReader = globalThis.FileReader
  globalThis.FileReader = class {
    readAsDataURL() { this.result = 'data:image/jpeg;base64,test'; this.onload() }
  }
  const calls = []
  let error = null
  const client = { functions: { invoke: async (...args) => {
    calls.push(args)
    return { error, data: { schemaVersion: '3.3', requiresConfirmation: true, warnings: [], inventorySummary: { create: 1, update: 0 }, items: [
      { type: 'PRODUCT', name: 'Combo', category: 'Combos', price: 8, currency: 'USD', characteristics: [],
        sourceDescription: null, evidence: 'Combo', priceEvidence: 'Ref. 8', requiresReview: false, issues: [],
        inventoryMatch: { action: 'CREATE', existingItemId: null, existingCategoryId: null, existingPrice: null, existingCurrency: null } },
    ] } }
  } } }
  try {
    const repo = new SupabaseCatalogScanRepository(client)
    const result = await repo.scan('current-business', new File(['photo'], 'photo.jpg', { type: 'image/jpeg' }))
    assert.deepEqual(calls[0], ['structure-catalog', { body: { businessId: 'current-business', imageDataUrl: 'data:image/jpeg;base64,test' } }])
    assert.equal(result.items[0].name, 'Combo')
    error = new Error('Function failed')
    await assert.rejects(repo.scan('current-business', new File(['photo'], 'photo.jpg')), /escanear/)
  } finally { globalThis.FileReader = originalReader }
})

test('mixed imports CREATE only new products and UPDATE existing products/features in place, including after a lost response', async () => {
  const original = globalThis.fetch
  const calls = []
  const originalProduct = { id: 'existing', negocioId: 'business', tipo: 'PRODUCT', nombre: 'Anterior', precio: 5, moneda: 'USD', fechaCreacion: 'original-date', estado: 'ACTIVE' }
  const products = new Map([['existing', originalProduct]])
  const features = new Map([['old-feature', { id: 'old-feature', productoServicioId: 'existing', texto: 'Anterior', estado: 'ACTIVE' }]])
  let failFeatures = true
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const table = url.pathname.split('/').at(-1)
    const method = init?.method ?? 'GET'
    const body = init?.body ? JSON.parse(init.body) : null
    calls.push({ url, table, method, body })
    if (table === 'CategoriasProductosServicios') return Response.json([{ id: 'cat', nombre: 'Combos', tipo: 'PRODUCT', negocioId: null, estado: 'ACTIVE' }])
    if (table === 'ProductosServicios' && method === 'GET') {
      assert.equal(url.searchParams.get('negocioId'), 'eq.business')
      assert.equal(url.searchParams.get('estado'), 'eq.ACTIVE')
      return Response.json([{ id: 'existing' }])
    }
    if (table === 'ProductosServicios' && method === 'PATCH') {
      assert.equal(url.searchParams.get('id'), 'eq.existing')
      assert.equal(url.searchParams.get('negocioId'), 'eq.business')
      assert.equal(url.searchParams.get('estado'), 'eq.ACTIVE')
      assert.equal(url.searchParams.get('select'), 'id')
      assert.equal('id' in body || 'negocioId' in body || 'fechaCreacion' in body || 'estado' in body, false)
      products.set('existing', { ...products.get('existing'), ...body })
      return Response.json({ id: 'existing' })
    }
    if (table === 'ProductosServicios' && method === 'POST') {
      assert.deepEqual(body.map((row) => row.id), ['new-item'])
      for (const row of body) if (!products.has(row.id)) products.set(row.id, row)
      return new Response(null, { status: 201 })
    }
    if (table === 'CaracteristicasProductosServicios' && method === 'POST') {
      for (const row of body) if (!features.has(row.id)) features.set(row.id, row)
      if (failFeatures) {
        failFeatures = false
        return Response.json({ message: 'Lost response' }, { status: 400 })
      }
      return new Response(null, { status: 201 })
    }
    if (table === 'CaracteristicasProductosServicios' && method === 'GET') {
      assert.equal(url.searchParams.get('productoServicioId'), 'in.(existing)')
      return Response.json([...features.values()].filter((row) => row.productoServicioId === 'existing' && row.estado === 'ACTIVE'))
    }
    if (table === 'CaracteristicasProductosServicios' && method === 'PATCH') {
      assert.equal(url.searchParams.get('id'), 'in.(old-feature)')
      assert.equal(url.searchParams.get('productoServicioId'), 'in.(existing)')
      assert.equal(body.estado, 'DELETED')
      features.set('old-feature', { ...features.get('old-feature'), ...body })
      return new Response(null, { status: 204 })
    }
    throw new Error(`Unexpected request ${method} ${table}`)
  }
  try {
    const repo = new SupabaseItemRepository()
    const inputs = [
      { id: 'new-item', action: 'CREATE', negocioId: 'business', tipo: 'PRODUCT', categoria: 'Combos', name: 'Nuevo', price: 8, currency: 'USD', characteristics: [] },
      { id: 'existing', action: 'UPDATE', negocioId: 'business', tipo: 'PRODUCT', categoria: 'Combos', name: 'Actualizado', price: 9.5, currency: 'VES', characteristics: [{ id: 'new-feature', text: 'Detalle nuevo' }] },
    ]
    await assert.rejects(repo.importItems(inputs))
    await repo.importItems(inputs)
    assert.equal(products.size, 2)
    assert.equal(products.get('existing').nombre, 'Actualizado')
    assert.equal(products.get('existing').precio, 9.5)
    assert.equal(products.get('existing').moneda, 'VES')
    assert.equal(products.get('existing').fechaCreacion, 'original-date')
    assert.equal(features.get('old-feature').estado, 'DELETED')
    assert.deepEqual([...features.values()].filter((row) => row.estado === 'ACTIVE').map((row) => row.id), ['new-feature'])
    assert.ok(calls.every((call) => call.method !== 'DELETE' && !call.table.includes('Imagenes')))
  } finally { globalThis.fetch = original }
})

test('missing, deleted or foreign UPDATE targets fail before any writes and never fall back to CREATE', async () => {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    calls.push({ url, method: init?.method ?? 'GET' })
    assert.equal(url.pathname.split('/').at(-1), 'ProductosServicios')
    assert.equal(url.searchParams.get('negocioId'), 'eq.business')
    assert.equal(url.searchParams.get('estado'), 'eq.ACTIVE')
    return Response.json([])
  }
  try {
    const input = { id: 'missing', action: 'UPDATE', negocioId: 'business', tipo: 'PRODUCT', categoria: 'Combos', name: 'Duplicado', price: null, currency: 'USD', characteristics: [] }
    await assert.rejects(new SupabaseItemRepository().importItems([input]), /ya no está disponible/)
    assert.ok(calls.every((call) => call.method === 'GET'))
  } finally { globalThis.fetch = original }
})

test('UPDATE with no extracted characteristics retires old features without inserting products or features', async () => {
  const original = globalThis.fetch
  const calls = []
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const table = url.pathname.split('/').at(-1)
    const method = init?.method ?? 'GET'
    calls.push({ url, method, body: init?.body ? JSON.parse(init.body) : null })
    if (table === 'CategoriasProductosServicios') return Response.json([{ id: 'cat', nombre: 'Combos', tipo: 'PRODUCT', negocioId: null, estado: 'ACTIVE' }])
    if (table === 'ProductosServicios') return Response.json(method === 'PATCH' ? { id: 'existing' } : [{ id: 'existing' }])
    if (method === 'GET') return Response.json([{ id: 'old', productoServicioId: 'existing' }])
    assert.equal(url.searchParams.get('id'), 'in.(old)')
    return new Response(null, { status: 204 })
  }
  try {
    await new SupabaseItemRepository().importItems([{ id: 'existing', action: 'UPDATE', negocioId: 'business', tipo: 'PRODUCT', categoria: 'Combos', name: 'Sin descripción', price: null, currency: 'USD', characteristics: [] }])
    assert.ok(calls.every((call) => call.method !== 'POST'))
    assert.equal(calls.find((call) => call.method === 'PATCH').body.precio, null)
    assert.equal(calls.at(-1).body.estado, 'DELETED')
  } finally { globalThis.fetch = original }
})
