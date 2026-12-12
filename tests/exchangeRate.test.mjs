import test from 'node:test'
import assert from 'node:assert/strict'
import { ExchangeRateMapper } from '../src/data/mappers/api/ExchangeRateMapper.ts'
import { ApiExchangeRateRepository } from '../src/data/repositories/api/ApiExchangeRateRepository.ts'
import { LocalExchangeRateRepository, EXCHANGE_RATE_KEY, EXCHANGE_RATE_CACHE_KEY, EXCHANGE_RATE_TTL, DEVELOPMENT_EXCHANGE_RATE_KEY } from '../src/data/repositories/local/LocalExchangeRateRepository.ts'
import { DevelopmentExchangeRateRepository } from '../src/data/repositories/local/DevelopmentExchangeRateRepository.ts'
import { GetExchangeRate } from '../src/data/useCases/GetExchangeRate.ts'
import { SaveDesignDocument } from '../src/data/useCases/SaveDesignDocument.ts'
import { parseTemplateDocument } from '../src/helpers/templateDocument.ts'
import { formatBolivarEquivalent } from '../src/helpers/exchangeRate.ts'

const response = { moneda: 'USD', fuente: 'oficial', nombre: 'Dólar', compra: null, venta: null, promedio: 939.5581, fechaActualizacion: '2026-12-15T00:00:00-04:00' }
const rate = { currency: 'usd', amount: 939.55 }
function fixture(initial = {}) {
  const values = new Map(Object.entries(initial))
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  let time = 10000000
  let calls = 0
  let fail = false
  const source = { getLatest: async () => { calls++; if (fail) throw new Error('API offline'); return ExchangeRateMapper.toEntity(response) } }
  const repository = new LocalExchangeRateRepository(source, () => storage, () => time)
  return {
    values, storage, source, repository, useCase: new GetExchangeRate(repository),
    calls: () => calls, now: () => time, advance: (ms) => { time += ms }, fail: () => { fail = true },
  }
}

test('mapea únicamente USD oficial y trunca, no redondea, a dos decimales', () => {
  assert.deepEqual(ExchangeRateMapper.toEntity(response), rate)
  for (const amount of [1.13, 939.5599, 939, 0.019]) {
    assert.equal(ExchangeRateMapper.toEntity({ ...response, promedio: amount }).amount, ({ 1.13: 1.13, 939.5599: 939.55, 939: 939, 0.019: 0.01 })[amount])
  }
  for (const value of [null, {}, { ...response, moneda: 'EUR' }, { ...response, fuente: 'paralelo' },
    ...[null, '939.55', NaN, Infinity, 1e308, 0, -1, 0.001].map((promedio) => ({ ...response, promedio }))]) {
    assert.throws(() => ExchangeRateMapper.toEntity(value), /no es válida/)
  }
})

test('usa la ruta oficial con el HttpClient compartido y propaga errores HTTP', async () => {
  const previousFetch = globalThis.fetch
  const calls = []
  try {
    globalThis.fetch = async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify(response)) }
    assert.deepEqual(await new ApiExchangeRateRepository().getLatest(), rate)
    assert.equal(calls[0].url, 'https://ve.dolarapi.com/v1/dolares/oficial/ultimo')
    assert.equal(calls[0].init.method, 'GET')
    assert.ok(calls[0].init.signal instanceof AbortSignal)
    globalThis.fetch = async () => new Response('', { status: 503 })
    await assert.rejects(new ApiExchangeRateRepository().getLatest(), /503/)
  } finally { globalThis.fetch = previousFetch }
})

test('primera apertura solicita y guarda el JSON mínimo con expiración de una hora aparte', async () => {
  const f = fixture()
  assert.equal(f.useCase.getCached(), null)
  assert.deepEqual(await f.useCase.execute(), rate)
  assert.deepEqual(JSON.parse(f.values.get(EXCHANGE_RATE_KEY)), rate)
  assert.deepEqual(JSON.parse(f.values.get(EXCHANGE_RATE_CACHE_KEY)), { expiresAt: f.now() + EXCHANGE_RATE_TTL, failed: false })
  f.advance(EXCHANGE_RATE_TTL - 1)
  for (let i = 0; i < 5; i++) assert.deepEqual(await f.useCase.execute(), rate)
  assert.equal(f.calls(), 1)
  f.advance(1)
  await f.useCase.execute()
  assert.equal(f.calls(), 2)
})

test('reabrir con otra instancia y caché vigente no vuelve a pedir la tasa', async () => {
  const f = fixture()
  await f.useCase.execute()
  const reopened = new GetExchangeRate(new LocalExchangeRateRepository(f.source, () => f.storage, f.now))
  assert.deepEqual(reopened.getCached(), rate)
  await reopened.execute()
  assert.equal(f.calls(), 1)
})

test('solicitudes simultáneas comparten una petición, también durante el montaje estricto', async () => {
  let calls = 0
  let release
  const source = { getLatest: () => { calls++; return new Promise((resolve) => { release = resolve }) } }
  const f = fixture()
  const repository = new LocalExchangeRateRepository(source, () => f.storage, f.now)
  const first = repository.getLatest()
  const second = repository.getLatest()
  assert.equal(first, second)
  assert.equal(calls, 1)
  release(rate)
  assert.deepEqual(await first, rate)
})

test('fallo al vencer conserva la última tasa y registra el fallo sin repetir durante una hora', async () => {
  const f = fixture()
  await f.useCase.execute()
  f.advance(EXCHANGE_RATE_TTL)
  f.fail()
  assert.deepEqual(await f.useCase.execute(), rate)
  assert.deepEqual(JSON.parse(f.values.get(EXCHANGE_RATE_KEY)), rate)
  assert.deepEqual(JSON.parse(f.values.get(EXCHANGE_RATE_CACHE_KEY)), { expiresAt: f.now() + EXCHANGE_RATE_TTL, failed: true })
  const reopened = new LocalExchangeRateRepository(f.source, () => f.storage, f.now)
  await reopened.getLatest()
  assert.equal(f.calls(), 2)
  f.advance(EXCHANGE_RATE_TTL)
  assert.deepEqual(await reopened.getLatest(), rate)
  assert.equal(f.calls(), 3)
})

test('fallo en la primera apertura no inventa tasa; el fallo también se cachea al reabrir', async () => {
  const f = fixture()
  f.fail()
  assert.equal(await f.useCase.execute(), null)
  assert.equal(f.values.has(EXCHANGE_RATE_KEY), false)
  assert.equal(JSON.parse(f.values.get(EXCHANGE_RATE_CACHE_KEY)).failed, true)
  const reopened = new LocalExchangeRateRepository(f.source, () => f.storage, f.now)
  assert.equal(await reopened.getLatest(), null)
  assert.equal(f.calls(), 1)
  f.advance(EXCHANGE_RATE_TTL)
  assert.equal(await reopened.getLatest(), null)
  assert.equal(f.calls(), 2)
})

test('JSON/valores inválidos o tasa ausente con metadata de éxito fuerzan petición', async () => {
  for (const stored of ['{', 'null', '{"currency":"usd","amount":-1}', '{"currency":"eur","amount":2}']) {
    const f = fixture({ [EXCHANGE_RATE_KEY]: stored, [EXCHANGE_RATE_CACHE_KEY]: '{"expiresAt":99999999,"failed":false}' })
    assert.deepEqual(await f.useCase.execute(), rate)
    assert.equal(f.calls(), 1)
  }
  const f = fixture({ [EXCHANGE_RATE_KEY]: JSON.stringify(rate), [EXCHANGE_RATE_CACHE_KEY]: '{' })
  f.fail()
  assert.deepEqual(f.useCase.getCached(), rate)
  assert.deepEqual(await f.useCase.execute(), rate)
})

test('storage bloqueado o lleno conserva el caché en memoria y no interrumpe los pedidos', async () => {
  for (const storage of [
    () => { throw new Error('SecurityError') },
    () => ({ getItem: () => null, setItem: () => { throw new Error('QuotaExceeded') } }),
  ]) {
    const f = fixture()
    const repository = new LocalExchangeRateRepository(f.source, storage, f.now)
    assert.deepEqual(await repository.getLatest(), rate)
    assert.deepEqual(repository.getCached(), rate)
    assert.deepEqual(await repository.getLatest(), rate)
    assert.equal(f.calls(), 1)
  }
})

test('Bs. es una referencia únicamente para USD; sin tasa y otras monedas quedan sin conversión', () => {
  assert.equal(formatBolivarEquivalent(10, 'USD', rate), 'Bs. 9.395,50')
  assert.equal(formatBolivarEquivalent(0.1, 'usd', rate), 'Bs. 93,96')
  assert.equal(formatBolivarEquivalent(0, 'USD', rate), 'Bs. 0,00')
  for (const currency of ['VES', 'EUR', 'COP']) assert.equal(formatBolivarEquivalent(10, currency, rate), null)
  assert.equal(formatBolivarEquivalent(10, 'USD', null), null)
  assert.equal(formatBolivarEquivalent(Infinity, 'USD', rate), null)
})

test('Mostrar tasa de cambio es on por defecto; off persiste por diseño con el guardado existente', async () => {
  const initial = { version: 1, width: 600, height: 900, background: '#FFFFFF', layers: [] }
  assert.equal(parseTemplateDocument(initial).showExchangeRate !== false, true)
  const saved = []
  const save = new SaveDesignDocument({ saveDocument: async (...args) => saved.push(args) })
  await save.execute('business', 'design', { ...initial, showExchangeRate: false })
  assert.equal(parseTemplateDocument(JSON.parse(JSON.stringify(saved[0][2]))).showExchangeRate, false)
  await save.execute('business', 'other-design', { ...initial, showExchangeRate: true })
  assert.equal(saved[1][2].showExchangeRate, true)
  assert.equal(initial.showExchangeRate, undefined)
  for (const invalid of [null, 'false', 0]) {
    await assert.rejects(save.execute('business', 'design', { ...initial, showExchangeRate: invalid }), /booleano/)
  }
})

test('development guarda 939.55 sin hacer HTTP, incluso si antes se cacheó un fallo de la API', async () => {
  const f = fixture({ [EXCHANGE_RATE_CACHE_KEY]: '{"expiresAt":99999999,"failed":true}' })
  const previousFetch = globalThis.fetch
  try {
    globalThis.fetch = () => { throw new Error('Development no debe consultar HTTP') }
    const repository = new LocalExchangeRateRepository(new DevelopmentExchangeRateRepository(), () => f.storage, f.now, 'development')
    assert.deepEqual(await repository.getLatest(), rate)
    assert.deepEqual(JSON.parse(f.values.get(DEVELOPMENT_EXCHANGE_RATE_KEY)), rate)
    assert.equal(f.values.has(EXCHANGE_RATE_KEY), false)
    assert.deepEqual(await repository.getLatest(), rate)
  } finally { globalThis.fetch = previousFetch }
})

test('production no lee ni utiliza el valor temporal guardado en development', async () => {
  const f = fixture()
  const development = new LocalExchangeRateRepository(new DevelopmentExchangeRateRepository(), () => f.storage, f.now, 'development')
  await development.getLatest()
  f.fail()
  assert.equal(f.repository.getCached(), null)
  assert.equal(await f.repository.getLatest(), null)
  assert.equal(f.calls(), 1)
  assert.equal(f.values.has(EXCHANGE_RATE_KEY), false)
  assert.deepEqual(development.getCached(), rate)
})
