import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateOrderTotals, isValidCustomerName, mergeOrderPages, normalizeCustomerIdentification, ORDER_REFRESH_INTERVAL_MS, validateCustomerIdentification, formatOrderNumber } from '../src/helpers/orders.ts'
import { businessSocialUrl } from '../src/helpers/businessSocialLinks.ts'
import { ManageOrders } from '../src/data/useCases/ManageOrders.ts'
import { OrderMapper } from '../src/data/mappers/supabase/OrderMapper.ts'
import { Router, RoutePath } from '../src/ui/routers/Router.ts'

test('cédula normalizada y validación sin descartar letras silenciosamente', () => {
  assert.equal(normalizeCustomerIdentification(' 27.513.518 '), '27513518')
  assert.equal(validateCustomerIdentification('27.513.518'), '27513518')
  for (const value of ['', '1234', 'abc27513518', '27513518x', '1234567890123']) {
    assert.throws(() => validateCustomerIdentification(value), /cédula válida/)
  }
})

test('nombre y apellido requieren dos partes, longitud válida y letras; admite acentos, guiones y apóstrofes', () => {
  for (const name of ['Ana Pérez', '  José Luis de la Cruz  ', 'María-José D’Ángelo', "Sean O'Connor", 'Zoë García']) {
    assert.equal(isValidCustomerName(name), true, name)
  }
  for (const name of ['', '   ', 'A', 'Ana', '123 456', 'Ana 123', 'Ana <script>', 'Ana 🙂', `${'a'.repeat(157)} Pérez`]) {
    assert.equal(isValidCustomerName(name), false, name)
  }
})

test('totales independientes por moneda y sin errores de coma flotante', () => {
  const items = [
    { id: 'a', price: 0.1, currency: 'USD' },
    { id: 'b', price: 0.2, currency: 'USD' },
    { id: 'c', price: 100, currency: 'VES' },
  ]
  assert.deepEqual(calculateOrderTotals(items, { a: 1, b: 1, c: 2 }), { USD: 0.3, VES: 200 })
  assert.deepEqual(calculateOrderTotals(items, { a: -2, b: 1.5, c: 1000 }), {})
  assert.deepEqual(calculateOrderTotals(items, { absent: 20 }), {})
  assert.equal(formatOrderNumber(1), '#001')
  assert.equal(formatOrderNumber(1234), '#1234')
})

test('polling usa 60 segundos y las páginas actualizadas conservan orden sin duplicar IDs', () => {
  assert.equal(ORDER_REFRESH_INTERVAL_MS, 60000)
  const pages = [
    [{ id: 'new', createdAt: '2026-12-12T12:03:00Z' }, { id: 'b', createdAt: '2026-12-12T12:02:00Z', status: 'NEW' }],
    [{ id: 'b', createdAt: '2026-12-12T12:02:00Z', status: 'COMPLETED' }, { id: 'a', createdAt: '2026-12-12T12:02:00Z' }],
  ]
  const original = structuredClone(pages)
  const merged = mergeOrderPages(pages)
  assert.deepEqual(merged.map(({ id }) => id), ['new', 'b', 'a'])
  assert.equal(merged[1].status, 'COMPLETED')
  assert.deepEqual(pages, original)
})

test('redes sociales: enlaces seguros y solo redes declaradas', () => {
  assert.equal(businessSocialUrl('whatsapp', '0414-1234567'), 'https://wa.me/584141234567')
  assert.equal(businessSocialUrl('instagram', '@mi.negocio'), 'https://instagram.com/mi.negocio')
  assert.equal(businessSocialUrl('tiktok', '@minegocio'), 'https://tiktok.com/@minegocio')
  assert.equal(businessSocialUrl('instagram', 'javascript:alert(1)'), null)
  assert.equal(businessSocialUrl('instagram', 'https://evil.test/instagram.com'), null)
  assert.equal(businessSocialUrl('instagram', 'https://instagram.com.evil.test'), null)
})

test('caso de uso valida cliente y cantidades antes de consultar persistencia', async () => {
  const requests = []
  const repository = {
    customerExists: async (code, identification) => { requests.push({ code, identification }); return true },
    request: async (input) => { requests.push(input); return { id: 'order', number: 1 } },
    getPage: async () => [],
    getById: async () => null,
  }
  const useCase = new ManageOrders(repository)
  assert.equal(await useCase.customerExists('menu', '27.513.518'), true)
  assert.deepEqual(requests[0], { code: 'menu', identification: '27513518' })
  const input = { publicCode: 'menu', identification: '27.513.518', customerName: ' Ana Pérez ', requestId: 'request', items: [{ itemId: 'product', quantity: 2 }] }
  assert.deepEqual(await useCase.request(input), { id: 'order', number: 1 })
  assert.equal(requests[1].customerName, 'Ana Pérez')
  assert.equal(requests[1].identification, '27513518')
  for (const patch of [{ items: [] }, { customerName: '' }, { customerName: 'Ana' }, { customerName: 'Ana 123' }, { items: [{ itemId: 'p', quantity: 0 }] },
    { items: [{ itemId: 'p', quantity: 1 }, { itemId: 'p', quantity: 2 }] },
    { items: [{ itemId: '', quantity: 1 }] }, { requestId: ' ' }, { publicCode: '' }]) {
    assert.throws(() => useCase.request({ ...input, ...patch }))
  }
  assert.equal(requests.length, 2)
  assert.throws(() => useCase.getPage('business', -1))
  assert.throws(() => useCase.getPage('business', 0, 100))
  assert.throws(() => useCase.getById('', 'order'))
  assert.throws(() => useCase.getById('business', ''))
  assert.throws(() => useCase.lookupCustomer('', '27513518'))
  assert.throws(() => useCase.getCustomerOrders('', '27513518'))
})

test('mapper conserva snapshot de cliente, precios, monedas y orden de líneas', () => {
  const row = {
    id: 'order', numero: 3, negocioId: 'business', disenoId: 'design', clienteNombre: 'Ana Pérez',
    clienteCedula: '27513518', estado: 'NEW', fechaRegistro: '2026-12-12', totales: { USD: '10.00', VES: 100 },
    detalle: [
      { id: 'second', productoServicioId: 'service', nombre: 'Servicio', tipo: 'SERVICE', cantidad: 1, precioUnitario: '100.00', moneda: 'VES', subtotal: '100.00', orden: 1 },
      { id: 'first', productoServicioId: 'product', nombre: 'Producto original', tipo: 'PRODUCT', cantidad: 2, precioUnitario: '5.00', moneda: 'USD', subtotal: '10.00', orden: 0 },
    ],
  }
  const entity = OrderMapper.toEntity(row)
  assert.deepEqual(entity.totals, { USD: 10, VES: 100 })
  assert.equal(entity.customerIdentification, '27513518')
  assert.equal(entity.lines[0].name, 'Producto original')
  assert.equal(entity.lines[0].unitPrice, 5)
  assert.deepEqual(OrderMapper.toReceipt({ id: 'order', numero: 3 }), { id: 'order', number: 3 })
})

test('router diferencia listado y detalle de pedidos', () => {
  const previous = globalThis.window
  try {
    globalThis.window = { location: { pathname: '/manage/orders' } }
    const router = new Router()
    assert.equal(router.currentPath(), RoutePath.Orders)
    window.location.pathname = '/manage/orders/order-uuid'
    assert.equal(router.currentPath(), RoutePath.Order)
  } finally { globalThis.window = previous }
})
