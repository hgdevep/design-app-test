import { createRoot } from 'react-dom/client'
import type { Order } from '../../src/data/entities/Order'
import type { BusinessProfile } from '../../src/data/entities/BusinessProfile'
import { BusinessMode } from '../../src/data/enums/BusinessMode'
import { ORDER_REFRESH_INTERVAL_MS } from '../../src/helpers/orders'
import { useFetch } from '../../src/ui/hooks/useFetch'
import { DashboardPage } from '../../src/ui/pages/DashboardPage/DashboardPage'
import { DashboardSkeleton } from '../../src/ui/pages/DashboardPage/DashboardSkeleton'
import { OrdersPage } from '../../src/ui/pages/OrdersPage/OrdersPage'
import '../../src/index.css'

// Advance only the production 60-second interval, not real wall-clock time.
const timers = new Map<number, () => void>()
const originalInterval = window.setInterval.bind(window)
const originalClear = window.clearInterval.bind(window)
const originalVisibility = Object.getOwnPropertyDescriptor(document, 'visibilityState')
let nextTimer = 1000000
let visible = true
window.setInterval = (handler, delay, ...args) => {
  if (delay === ORDER_REFRESH_INTERVAL_MS && typeof handler === 'function') {
    const id = nextTimer++
    timers.set(id, () => handler(...args))
    return id
  }
  return originalInterval(handler, delay, ...args)
}
window.clearInterval = (id) => {
  if (typeof id === 'number' && timers.delete(id)) return
  originalClear(id)
}
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visible ? 'visible' : 'hidden' })

const root = createRoot(document.getElementById('fixture')!)
const checks: string[] = []
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function until(predicate: () => boolean) {
  const deadline = Date.now() + 5000
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('Timeout')
    await frame()
  }
  await frame()
}
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
async function tick() {
  for (const timer of [...timers.values()]) timer()
  await frame()
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.trim() === label)
const cards = () => [...document.querySelectorAll('button h3')].map((node) => node.textContent)
const skeleton = () => !!document.querySelector('.animate-pulse')
const registeredAt = Date.now() - 3600000
function order(number: number): Order {
  return {
    id: `order-${String(number).padStart(3, '0')}`, number, businessId: 'business', designId: 'design',
    customerName: 'Ana Pérez', customerIdentification: '27513518', status: 'NEW',
    createdAt: new Date(registeredAt + number * 1000).toISOString(), totals: { USD: 4 },
    lines: [{ id: 'line', itemId: 'product', name: 'Producto', type: 'PRODUCT', quantity: 1,
      unitPrice: 4, currency: 'USD', subtotal: 4, order: 0 }],
  }
}
const business: BusinessProfile = {
  id: 'business', name: 'Negocio de prueba', activity: '', slogan: '', description: '', businessMode: BusinessMode.PHYSICAL,
  whatsapp: '', instagram: '', facebook: '', tiktok: '', phone: '', email: '', website: '', address: '', schedules: [],
  visualIdentity: { colors: [], logoUrl: null, typography: {} }, resources: [], availableFonts: [], registeredAt: '',
}
let homeCalls = 0
let homeRows: Order[] = []
let homeWait: ReturnType<typeof deferred<Order[]>> | null = null
let failHome = false
async function loadHome() {
  homeCalls++
  if (homeWait) return homeWait.promise
  if (failHome) throw new Error('Fallo de red simulado')
  return homeRows
}
export function HomeFixture({ enabled = true }: { enabled?: boolean }) {
  // Matches the root route's real hook/skeleton/dashboard wiring.
  const result = useFetch(() => loadHome(), { enabled, cacheKey: 'business:recent-orders', refreshIntervalMs: ORDER_REFRESH_INTERVAL_MS })
  if (!enabled) return <p>Otra pantalla</p>
  if (result.isLoading) return <DashboardSkeleton />
  return <DashboardPage profile={business} designs={[]} orders={result.data ?? []}
    ordersLoading={result.isLoading} ordersError={result.error?.message ?? null} onRetryOrders={result.refetch}
    onOrders={() => {}} onOpenOrder={() => {}} onDesigns={() => {}} onOpenDesign={() => {}}
    onInventory={() => {}} onBusiness={() => {}} onSignOut={async () => {}} />
}
let listRows = Array.from({ length: 21 }, (_, index) => order(21 - index))
const pageCalls: number[] = []
let listWait: ReturnType<typeof deferred<void>> | null = null
let failList = false
async function loadPage(page: number) {
  pageCalls.push(page)
  const rows = listRows.slice(page * 20, (page + 1) * 20)
  if (listWait) await listWait.promise
  if (failList) throw new Error('Fallo de red simulado')
  return rows
}

async function run() {
  check(ORDER_REFRESH_INTERVAL_MS === 60000, 'El intervalo de producción es exactamente 60 segundos')
  homeWait = deferred<Order[]>()
  root.render(<HomeFixture />)
  await until(() => homeCalls === 1)
  check(skeleton() && timers.size === 0, 'Inicio muestra skeleton solo en primera carga y no duplica la petición inicial')
  homeWait.resolve([]); homeWait = null
  await until(() => document.body.textContent?.includes('Haz crecer tu imagen.') === true)
  check(timers.size === 1 && homeCalls === 1, 'Inicio activa un único temporizador sin pedir de nuevo inmediatamente')
  const timerID = [...timers.keys()][0]
  homeWait = deferred<Order[]>()
  await tick()
  check(homeCalls === 2 && !skeleton(), 'Polling de Inicio mantiene la bienvenida visible sin skeletons')
  await tick()
  check(homeCalls === 2, 'Una petición lenta no se solapa con el siguiente ciclo')
  homeRows = [order(4)]
  homeWait.resolve(homeRows); homeWait = null
  await until(() => cards().includes('Pedido #004'))
  check(!skeleton() && [...timers.keys()][0] === timerID, 'Nuevo pedido aparece en Últimos pedidos sin reiniciar el temporizador')
  failHome = true
  await tick()
  check(cards().includes('Pedido #004') && !skeleton() && !document.querySelector('[role="alert"]'),
    'Fallo de refresco conserva los últimos pedidos sin reemplazarlos por errores o skeletons')
  failHome = false
  visible = false
  const callsBeforeHidden = homeCalls
  await tick()
  check(homeCalls === callsBeforeHidden, 'Pestaña oculta no hace peticiones periódicas')
  visible = true
  document.dispatchEvent(new Event('visibilitychange'))
  await until(() => homeCalls === callsBeforeHidden + 1)
  check(true, 'Volver a primer plano actualiza la pantalla activa')

  homeWait = deferred<Order[]>()
  const oldWait = homeWait
  await tick()
  root.render(<HomeFixture enabled={false} />)
  await until(() => timers.size === 0)
  oldWait.resolve([order(999)]); homeWait = null
  await tick()
  const callsAfterLeaving = homeCalls
  await tick()
  check(homeCalls === callsAfterLeaving && document.body.textContent?.includes('Otra pantalla'),
    'Salir de Inicio detiene el polling e ignora su respuesta pendiente')
  root.render(<HomeFixture />)
  await until(() => cards().includes('Pedido #004'))
  check(!cards().includes('Pedido #999'), 'Una respuesta tardía de la ruta abandonada no reemplaza el snapshot')

  root.render(<OrdersPage businessId="business" loadPage={loadPage} onOpen={() => {}} onBack={() => {}} />)
  await until(() => !!button('Cargar más pedidos'))
  check(cards().length === 20 && timers.size === 1, 'Listado carga 20 pedidos y mantiene un solo temporizador')
  listWait = deferred<void>()
  button('Cargar más pedidos')!.click()
  await until(() => !!button('Cargando más…'))
  check(!skeleton() && cards().length === 20, 'Cargar más conserva tarjetas sin skeletons')
  listWait.resolve(); listWait = null
  await until(() => cards().length === 21)
  listRows = [order(22), ...listRows]
  listWait = deferred<void>()
  const callsBeforePolling = pageCalls.length
  await tick()
  check(!skeleton() && cards().length === 21, 'Listado conserva todas las páginas mientras refresca')
  await tick()
  check(pageCalls.length === callsBeforePolling + 2, 'No se solapan ciclos de polling del listado paginado')
  listWait.resolve(); listWait = null
  await until(() => cards().length === 22)
  check(cards()[0] === 'Pedido #022' && new Set(cards()).size === 22 && !button('Cargar más pedidos'),
    'Nuevo pedido se agrega arriba, sin duplicados ni reiniciar las páginas cargadas')
  check(pageCalls.slice(-2).join(',') === '0,1', 'Polling revalida ambas páginas, no solo la última')
  failList = true
  await tick()
  check(cards().length === 22 && !skeleton() && !document.querySelector('[role="alert"]'),
    'Fallo del listado conserva las tarjetas y no activa skeletons')

  root.render(<p>Detalle del pedido</p>)
  await until(() => timers.size === 0)
  const finalCalls = pageCalls.length
  await tick()
  check(pageCalls.length === finalCalls, 'Detalle y otras rutas no continúan consultando el listado')
}

run().then(() => {
  document.getElementById('results')!.textContent = `PASS (${checks.length})\n${checks.join('\n')}`
  document.documentElement.dataset.testStatus = 'passed'
}).catch((error) => {
  document.getElementById('results')!.textContent = `FAIL: ${error.stack}\n${checks.join('\n')}`
  document.documentElement.dataset.testStatus = 'failed'
  console.error(error)
}).finally(() => {
  root.unmount()
  window.setInterval = originalInterval
  window.clearInterval = originalClear
  if (originalVisibility) Object.defineProperty(document, 'visibilityState', originalVisibility)
  else Reflect.deleteProperty(document, 'visibilityState')
})
