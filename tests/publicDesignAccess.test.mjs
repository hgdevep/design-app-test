import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

// Use the real SDK, clients, repositories and mappers with a local HTTP fixture.
// Only Vite's build-time environment and extensionless TS resolution are adapted.
const configUrl = new URL('../src/data/config/supabase/SupabaseConfig.ts', import.meta.url).href
const key = 'public-test-key'
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      return nextResolve(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context)
    }
    if (specifier.startsWith('.') && !/\.[a-z]+$/i.test(specifier) && context.parentURL?.includes('/src/')) {
      return nextResolve(`${specifier}.ts`, context)
    }
    return nextResolve(specifier, context)
  },
  load(url, context, nextLoad) {
    const result = nextLoad(url, context)
    if (url !== configUrl) return result
    return {
      ...result,
      source: result.source.toString()
        .replace('import.meta.env.VITE_SUPABASE_URL', "'https://public-design.example.test'")
        .replace('import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY', JSON.stringify(key)),
    }
  },
})
const { supabase, publicSupabase } = await import(configUrl)
const { SupabaseDesignRepository } = await import('../src/data/repositories/supabase/SupabaseDesignRepository.ts')
const { SupabasePaymentMethodRepository } = await import('../src/data/repositories/supabase/SupabasePaymentMethodRepository.ts')
const { SupabaseOrderRepository } = await import('../src/data/repositories/supabase/SupabaseOrderRepository.ts')
hooks.deregister()

test('inventory selection/order uses one atomic RPC, preserving IDs and never falling back to destructive REST writes', async () => {
  const original = globalThis.fetch
  const calls = []
  let denied = false
  globalThis.fetch = async (input, init) => {
    calls.push({ url: new URL(input instanceof Request ? input.url : input), method: init.method, body: JSON.parse(init.body) })
    return denied ? Response.json({ code: '42501', message: 'Denied' }, { status: 403 }) : new Response(null, { status: 204 })
  }
  try {
    const repository = new SupabaseDesignRepository(supabase)
    await repository.saveInventory('design', 'business', [{ id: 'two' }, { id: 'one' }])
    assert.equal(calls[0].url.pathname, '/rest/v1/rpc/guardarInventarioDiseno')
    assert.equal(calls[0].method, 'POST')
    assert.deepEqual(calls[0].body, { p_diseno_id: 'design', p_negocio_id: 'business', p_producto_ids: ['two', 'one'] })
    await repository.saveInventory('design', 'business', [])
    assert.deepEqual(calls[1].body.p_producto_ids, [])
    denied = true
    await assert.rejects(repository.saveInventory('design', 'business', [{ id: 'one' }]), /No se pudo guardar/)
    assert.equal(calls.length, 3)
  } finally { globalThis.fetch = original }
})

test('QR rollout preserves legacy public reads only when its relation is missing, without hiding permission failures', async () => {
  const previous = globalThis.fetch
  const calls = []
  const row = { id: 'legacy', codigoPublico: 'legacy-menu', negocioId: 'business', nombre: 'Menú', estado: 'ACTIVE',
    modalidad: 'DIGITAL', tieneInventario: false, categoria: null, estadisticas: null }
  try {
    globalThis.fetch = async (input) => {
      const url = new URL(input instanceof Request ? input.url : input)
      calls.push(url)
      if (url.searchParams.get('select').includes('DisenosCodigosQR')) {
        return Response.json({ code: 'PGRST200', message: "Could not find a relationship with 'DisenosCodigosQR' in the schema cache" }, { status: 400 })
      }
      return Response.json([row])
    }
    const repository = new SupabaseDesignRepository(publicSupabase)
    const result = await repository.getByPublicCode('legacy-menu')
    assert.equal(result.id, 'legacy')
    assert.equal(result.qrCode, null)
    assert.equal(calls.length, 2)
    assert.ok(calls.every((url) => url.searchParams.get('codigoPublico') === 'eq.legacy-menu'))
    calls.length = 0
    globalThis.fetch = async (input) => {
      calls.push(new URL(input instanceof Request ? input.url : input))
      return Response.json({ code: '42501', message: 'Permission denied' }, { status: 403 })
    }
    await assert.rejects(repository.getByPublicCode('legacy-menu'))
    assert.equal(calls.length, 1)
  } finally { globalThis.fetch = previous }
})

test('public design, branding, inventory, payments and metrics never inherit a private session', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  let published = true
  const user = { id: '10000000-0000-0000-0000-000000000002', aud: 'authenticated', app_metadata: {}, user_metadata: {} }
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })}.${encode('test-signature')}`
  const design = {
    id: 'design', codigoPublico: 'public-menu', negocioId: 'another-business',
    nombre: 'Menú', estado: 'ACTIVE', modalidad: 'BOTH', tieneInventario: true,
    categoria: null, estadisticas: null,
  }
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const authorization = new Headers(init?.headers).get('Authorization')
    calls.push({ url, authorization })
    if (url.pathname === '/auth/v1/user') return Response.json(user)
    // Reproduce existing RLS: another business's session sees no design.
    const rows = authorization === `Bearer ${token}` || !published ? [] : ({
      Disenos: [design],
      Negocios: [{ nombre: 'Public business' }],
      IdentidadesVisualesNegocios: [],
      ColoresIdentidadVisualNegocios: [{ color: '#123456', orden: 0 }],
      RecursosVisualesNegocios: [{ url: 'https://example.test/logo.png' }],
      DisenosInventario: [], MetodosPagoNegocios: [], Bancos: [], EstadisticasDisenos: [],
    }[url.pathname.split('/').at(-1)] ?? [])
    return Response.json(rows)
  }
  try {
    const signedIn = await supabase.auth.setSession({ access_token: token, refresh_token: 'private-refresh-token' })
    assert.equal(signedIn.error, null)
    assert.equal(await new SupabaseDesignRepository().getByPublicCode('public-menu'), null)

    calls.length = 0
    const repository = new SupabaseDesignRepository(publicSupabase)
    assert.equal((await repository.getByPublicCode('public-menu')).publicCode, 'public-menu')
    const branding = await repository.getPublicBranding('another-business')
    assert.equal(branding.businessName, 'Public business')
    assert.equal(branding.logoUrl, 'https://example.test/logo.png')
    await repository.getInventory({ designId: 'design', businessId: 'another-business', itemType: null, limit: null })
    await new SupabasePaymentMethodRepository(publicSupabase).getByBusiness('another-business')
    await repository.recordPublicEvent('public-menu', 'VIEW')
    published = false
    assert.equal(await repository.getByPublicCode('unpublished-menu'), null)
    assert.ok(calls.length >= 9)
    assert.ok(calls.every(({ authorization }) => authorization === `Bearer ${key}`))
    assert.ok(calls.every(({ url }) => !url.pathname.startsWith('/auth/')))
    assert.equal((await publicSupabase.auth.getSession()).data.session, null)
    assert.equal((await supabase.auth.getSession()).data.session.access_token, token)
    assert.equal(publicSupabase.auth.persistSession, false)
    assert.equal(publicSupabase.auth.autoRefreshToken, false)
    assert.equal(publicSupabase.auth.detectSessionInUrl, false)
    assert.notEqual(publicSupabase.auth.storageKey, supabase.auth.storageKey)
  } finally {
    globalThis.fetch = originalFetch
    await supabase.auth.stopAutoRefresh()
    await publicSupabase.auth.stopAutoRefresh()
  }
})

test('the public route wires every data source and metric to the isolated client', async () => {
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(app, /PublicDesignPage|RoutePath.PublicDesign|publicDesignFetch/)
  const live = await readFile(new URL('../../design-app-liveapp/src/App.tsx', import.meta.url), 'utf8')
  assert.match(live, /repository = new SupabasePublicDesignRepository\(publicSupabase\)/)
  assert.match(live, /getInventory = new GetDesignInventory\(repository\)/)
  assert.match(live, /getPayments = new GetPaymentMethods\(new SupabasePaymentMethodRepository\(publicSupabase\)\)/)
  assert.match(live, /new ManageOrders\(new SupabaseOrderRepository\(publicSupabase\)\)/)
  assert.match(live, /onPaymentMethods=\{\(\) => void repository\.recordPublicEvent/)
})

test('solo Últimos pedidos de / y /manage/orders activan el refresco de 60 segundos', async () => {
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  const recent = app.slice(app.indexOf('const recentOrdersFetch ='), app.indexOf('const currentOrderId ='))
  const detail = app.slice(app.indexOf('const orderFetch ='), app.indexOf('const loadBusinessFonts ='))
  assert.match(recent, /path === RoutePath\.Home/)
  assert.match(recent, /refreshIntervalMs: ORDER_REFRESH_INTERVAL_MS/)
  assert.doesNotMatch(detail, /refreshIntervalMs/)
  const list = await readFile(new URL('../src/ui/pages/OrdersPage/OrdersPage.tsx', import.meta.url), 'utf8')
  assert.match(list, /refreshIntervalMs: ORDER_REFRESH_INTERVAL_MS/)
  assert.match(app, /path === RoutePath\.Orders && businessProfile && <OrdersPage/)
  const publicPage = await readFile(new URL('../../design-app-liveapp/src/ui/pages/PublicDesignPage/PublicDesignPage.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(publicPage, /refreshIntervalMs|ORDER_REFRESH_INTERVAL_MS/)
})

test('design font overrides resolve only selected catalog families/variants using the same public client', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  const document = { version: 1, width: 1080, height: 1528, background: '#FFFFFF', layers: [],
    brandOverrides: { typography: { title: 'chosen-font', body: 'chosen-font' }, textVariants: { title: 'chosen-variant' } } }
  const row = { id: 'design', codigoPublico: 'menu', negocioId: 'business', nombre: 'Menu', documento: document, categoria: null, estadisticas: null }
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    calls.push({ url, authorization: new Headers(init?.headers).get('Authorization') })
    return Response.json(url.pathname.endsWith('/FuentesTipograficas')
      ? [{ id: 'chosen-font', proveedor: 'GOOGLE', claveProveedor: 'Barlow', nombre: 'Barlow', familiaCss: 'Barlow',
        variantes: [{ id: 'chosen-variant', peso: 600, estilo: 'italic', formato: null, rutaStorage: null }] }]
      : [row])
  }
  try {
    const repo = new SupabaseDesignRepository(publicSupabase)
    for (const result of [await repo.getByPublicCode('menu'), await repo.getById('business', 'design'), ...(await repo.getAll('business'))]) {
      assert.equal(result.fonts[0].id, 'chosen-font')
      assert.equal(result.fonts[0].variants[0].weight, 600)
      assert.equal(result.fonts[0].variants[0].style, 'italic')
      assert.deepEqual(result.document, document)
    }
    const fonts = calls.filter(({ url }) => url.pathname.endsWith('/FuentesTipograficas'))
    assert.equal(fonts.length, 3)
    assert.ok(fonts.every(({ url }) => url.searchParams.get('id') === 'in.(chosen-font)'))
    assert.ok(fonts.every(({ url }) => url.searchParams.get('select').includes('VariantesFuentes')))
    assert.ok(calls.every(({ authorization }) => authorization === `Bearer ${key}`))
  } finally { globalThis.fetch = originalFetch }
})

test('POS can be created, updated and listed without a bank record; duplicate errors are understandable', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  let row = { id: 'pos', negocioId: 'business', tipo: 'PUNTO_VENTA', bancoId: null, tipoIdentificacion: null,
    identificacion: null, telefono: null, beneficiario: null, numeroCuenta: null, fechaRegistro: 'today' }
  let duplicate = false
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const method = init?.method ?? 'GET'
    calls.push({ url, method })
    if (url.pathname.endsWith('/Bancos')) return Response.json([])
    if (method === 'POST' && duplicate) return Response.json({ code: '23505', message: 'duplicate key' }, { status: 409 })
    if (method === 'POST' || method === 'PATCH') {
      row = { ...row, ...JSON.parse(init.body) }
      return Response.json(row)
    }
    return Response.json([row])
  }
  try {
    const repository = new SupabasePaymentMethodRepository(publicSupabase)
    const input = { businessId: 'business', type: 'PUNTO_VENTA', bankId: null, identificationType: null, identification: null,
      phone: null, beneficiary: null, accountNumber: null }
    const created = await repository.create(input)
    assert.equal(created.type, 'PUNTO_VENTA')
    assert.equal(created.bank, null)
    const updated = await repository.update('business', 'pos', input)
    assert.equal(updated.type, 'PUNTO_VENTA')
    assert.equal(calls.length, 2, 'Creating/updating POS must not query a bank')
    assert.equal(calls[1].url.searchParams.get('negocioId'), 'eq.business')
    assert.equal(calls[1].url.searchParams.get('id'), 'eq.pos')
    const methods = await repository.getByBusiness('business')
    assert.equal(methods.length, 1, 'A missing bank must not drop POS from the list')
    assert.equal(methods[0].bank, null)
    duplicate = true
    await assert.rejects(repository.create(input), /ya tiene punto de venta/)
  } finally { globalThis.fetch = originalFetch }
})

test('public orders use the real Clientes/Pedidos/PedidosDetalle tables with scoped GET and one atomic POST', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  const row = {
    id: 'order', numero: 3, clienteNombre: 'Ana Pérez', clienteCedula: '27513518', estado: 'NEW',
    fechaRegistro: '2026-12-12', totales: { USD: '10.00' },
    detalle: [{ nombre: 'Segundo', cantidad: 1, orden: 1 }, { nombre: 'Primero', cantidad: 2, orden: 0 }],
  }
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const headers = new Headers(init?.headers)
    calls.push({ url, headers, method: init?.method ?? 'GET', body: init?.body && JSON.parse(init.body) })
    if (url.pathname.endsWith('/Clientes')) return Response.json([{ nombresApellidos: 'Ana Pérez' }])
    if (url.pathname.endsWith('/Pedidos') && init?.method === 'POST') return Response.json([{ id: 'order', numero: 3 }])
    if (url.pathname.endsWith('/Pedidos')) return Response.json([row])
    throw new Error(`Unexpected orders endpoint: ${url.pathname}`)
  }
  try {
    const repo = new SupabaseOrderRepository(publicSupabase)
    assert.equal(await repo.customerExists('menu', '27513518'), true)
    assert.deepEqual(await repo.lookupCustomer('menu', '27513518'), { exists: true, name: 'Ana Pérez' })
    const history = await repo.getCustomerOrders('menu', '27513518')
    assert.equal(history[0].number, 3)
    assert.match(calls[2].url.searchParams.get('fechaRegistro'), /^gte\./, 'Public history only queries orders from the last 36 hours')
    assert.deepEqual(history[0].totals, { USD: 10 })
    assert.deepEqual(history[0].lines, [{ name: 'Primero', quantity: 2 }, { name: 'Segundo', quantity: 1 }])
    const receipt = await repo.request({
      publicCode: 'menu', identification: '27513518', customerName: 'Ana Pérez', requestId: 'request',
      items: [{ itemId: 'product', quantity: 2, price: 0 }],
    })
    assert.deepEqual(receipt, { id: 'order', number: 3 })
    assert.deepEqual(calls.map(({ method }) => method), ['GET', 'GET', 'GET', 'POST'])
    assert.ok(calls.every(({ url }) => !url.pathname.includes('/rpc/')))
    assert.deepEqual(calls.map(({ url }) => url.pathname), ['/rest/v1/Clientes', '/rest/v1/Clientes', '/rest/v1/Pedidos', '/rest/v1/Pedidos'])
    assert.ok(calls.every(({ headers }) => headers.get('Authorization') === `Bearer ${key}`))
    assert.ok(calls.every(({ headers }) => JSON.parse(headers.get('x-order-context')).identification === '27513518'))
    assert.ok(calls.every(({ url }) => !url.toString().includes('27513518')), 'Identity must not be in URL/history')
    assert.deepEqual(calls.at(-1).body, {
      clienteCedula: '27513518', clienteNombre: 'Ana Pérez', solicitudId: 'request',
      solicitudItems: [{ productoServicioId: 'product', cantidad: 2 }],
    })
    assert.equal(calls.at(-1).url.searchParams.get('select'), 'id,numero')
    assert.ok(calls[2].url.searchParams.get('select').includes('detalle:PedidosDetalle(nombre,cantidad,orden)'))
    assert.deepEqual(JSON.parse(calls.at(-1).headers.get('x-order-context')), { code: 'menu', identification: '27513518', requestId: 'request' })
  } finally { globalThis.fetch = originalFetch }
})

test('public order context stays on each request during concurrent lookups, and history paginates beyond 100', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const context = JSON.parse(new Headers(init?.headers).get('x-order-context') ?? 'null')
    calls.push({ url, context })
    if (url.pathname.endsWith('/Clientes')) return Response.json(context.code === 'menu-a' ? [{ nombresApellidos: 'Ana' }] : [])
    if (url.pathname.endsWith('/Pedidos')) {
      const offset = Number(url.searchParams.get('offset'))
      return Response.json(Array.from({ length: offset === 0 ? 100 : 1 }, (_, index) => ({
        id: `order-${offset + index}`, numero: offset + index + 1, clienteNombre: 'Ana', clienteCedula: '27513518',
        estado: 'NEW', fechaRegistro: '2026-12-12', totales: { USD: 1 }, detalle: [],
      })))
    }
    return Response.json([])
  }
  try {
    const repo = new SupabaseOrderRepository(publicSupabase)
    const [first, second] = await Promise.all([repo.lookupCustomer('menu-a', '27513518'), repo.lookupCustomer('menu-b', '12345678')])
    assert.deepEqual(first, { exists: true, name: 'Ana' })
    assert.deepEqual(second, { exists: false, name: null })
    assert.deepEqual(calls.slice(0, 2).map(({ context }) => context), [
      { code: 'menu-a', identification: '27513518' }, { code: 'menu-b', identification: '12345678' },
    ])
    assert.equal((await repo.getCustomerOrders('menu-a', '27513518')).length, 101)
    assert.deepEqual(calls.slice(2).map(({ url }) => url.searchParams.get('offset')), ['0', '100'])
    assert.ok(calls.slice(2).every(({ url }) => /^gte\./.test(url.searchParams.get('fechaRegistro') ?? '')), 'Every public history page uses the 36-hour cutoff')
    // The shared client's headers must not retain a previous customer's context.
    await publicSupabase.from('Disenos').select('id').limit(1)
    assert.equal(calls.at(-1).context, null)
  } finally { globalThis.fetch = originalFetch }
})

test('business orders use GET with business/id filters, stable pagination and no public customer context', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    calls.push({ url, method: init?.method ?? 'GET', headers: new Headers(init?.headers) })
    return Response.json([])
  }
  try {
    const repo = new SupabaseOrderRepository()
    assert.deepEqual(await repo.getPage('business', 2, 20), [])
    assert.equal(await repo.getById('business', 'order'), null)
    assert.ok(calls.every(({ url, method }) => url.pathname === '/rest/v1/Pedidos' && method === 'GET'))
    assert.ok(calls.every(({ url, headers }) => url.searchParams.get('negocioId') === 'eq.business' && !headers.has('x-order-context')))
    assert.equal(calls[0].url.searchParams.get('offset'), '40')
    assert.equal(calls[0].url.searchParams.get('limit'), '20')
    assert.equal(calls[0].url.searchParams.get('order'), 'fechaRegistro.desc,id.desc')
    assert.equal(calls[1].url.searchParams.get('id'), 'eq.order')
    assert.ok(calls[1].url.searchParams.get('select').includes('detalle:PedidosDetalle('))
  } finally { globalThis.fetch = originalFetch }
})

test('REST orders preserve safe errors, reject HTTP failures and reuse the same idempotency token on retry', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  let message = 'Este diseño no admite pedidos.'
  let failing = true
  globalThis.fetch = async (input, init) => {
    calls.push({ method: init?.method ?? 'GET', body: init?.body && JSON.parse(init.body) })
    return failing
      ? Response.json({ code: 'P0001', message }, { status: 400 })
      : Response.json([{ id: 'saved', numero: 4 }])
  }
  try {
    const repo = new SupabaseOrderRepository(publicSupabase)
    const input = { publicCode: 'menu', identification: '27513518', requestId: 'same-request', items: [{ itemId: 'product', quantity: 1 }] }
    await assert.rejects(repo.lookupCustomer('menu', '27513518'), /No se pudo consultar/)
    await assert.rejects(repo.getCustomerOrders('menu', '27513518'), /No se pudieron cargar/)
    await assert.rejects(repo.request(input), /Este diseño no admite pedidos/)
    message = 'secret SQL internals'
    await assert.rejects(repo.request(input), /No se pudo guardar el pedido/)
    failing = false
    assert.deepEqual(await repo.request(input), { id: 'saved', number: 4 })
    assert.ok(calls.filter(({ method }) => method === 'POST').every(({ body }) => body.solicitudId === 'same-request'))
  } finally { globalThis.fetch = originalFetch }
})

test('an idempotent POST skipped by the table trigger GETs the original receipt without UPDATE/upsert', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const headers = new Headers(init?.headers)
    calls.push({ url, method: init?.method ?? 'GET', context: headers.get('x-order-context') })
    return Response.json(init?.method === 'POST' ? [] : [{ id: 'original', numero: 2 }])
  }
  try {
    const repo = new SupabaseOrderRepository(publicSupabase)
    assert.deepEqual(await repo.request({
      publicCode: 'menu', identification: '27513518', requestId: 'same-request', items: [{ itemId: 'product', quantity: 1 }],
    }), { id: 'original', number: 2 })
    assert.deepEqual(calls.map(({ method }) => method), ['POST', 'GET'])
    assert.ok(calls.every(({ url }) => url.pathname === '/rest/v1/Pedidos'))
    assert.equal(calls[0].context, calls[1].context)
    assert.equal(calls[1].url.searchParams.get('solicitudId'), 'eq.same-request')
  } finally { globalThis.fetch = originalFetch }
})
