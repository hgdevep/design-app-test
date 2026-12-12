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
hooks.deregister()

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
  assert.match(app, /publicDesignRepository = new SupabaseDesignRepository\(publicSupabase\)/)
  assert.match(app, /getPublicDesignInventory = new GetDesignInventory\(publicDesignRepository\)/)
  assert.match(app, /getPublicPaymentMethods = new GetPaymentMethods\(new SupabasePaymentMethodRepository\(publicSupabase\)\)/)
  const publicFetches = app.slice(app.indexOf('const publicDesignCode ='), app.indexOf('const recentDesignsFetch ='))
  assert.doesNotMatch(publicFetches, /\bdesignRepository\.|\bgetDesignInventory\.|\bgetPaymentMethods\./)
  assert.match(publicFetches, /getPublicDesignInventory\.execute\(publicDesign\)/)
  assert.match(publicFetches, /getPublicPaymentMethods\.execute/)
  assert.match(app, /onPaymentMethods=\{\(\) => void publicDesignRepository\.recordPublicEvent/)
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
