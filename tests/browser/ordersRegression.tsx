import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Design } from '../../src/data/entities/Design'
import type { Item } from '../../src/data/entities/Item'
import type { Order, RequestOrderInput } from '../../src/data/entities/Order'
import { PublicDesignPage } from '../../src/ui/pages/PublicDesignPage/PublicDesignPage'
import { OrdersPage } from '../../src/ui/pages/OrdersPage/OrdersPage'
import { OrderDetailPage } from '../../src/ui/pages/OrdersPage/OrderDetailPage'
import { SettingsSheet } from '../../src/ui/pages/BasicEditor/SettingsSheet'
import { DashboardPage } from '../../src/ui/pages/DashboardPage/DashboardPage'
import type { BusinessProfile } from '../../src/data/entities/BusinessProfile'
import { BusinessMode } from '../../src/data/enums/BusinessMode'
import '../../src/index.css'

const product: Item = {
  id: 'product', negocioId: 'business', categoriaId: 'category', categoria: 'Hamburguesas', tipo: 'PRODUCT',
  name: 'Clase 1', price: 5, currency: 'USD', status: 'ACTIVE', createdAt: '', deletedAt: null, characteristics: [], images: [],
}
const design: Design = {
  id: 'local-design', publicCode: 'local', businessId: 'business', categoryId: 'category', categoryName: 'Menú',
  categorySlug: 'menus', name: 'Menú de prueba', description: '', modality: 'DIGITAL', status: 'ACTIVE',
  hasInventory: true, inventoryType: 'BOTH', uniqueProductService: false, uniqueItemType: null,
  inventoryProductIds: ['product'], templateId: null,
  document: { version: 1, width: 600, height: 900, background: '#FFFFFF', layers: [] },
  previewDocument: null, showPaymentMethods: true, allowOrderRequests: true, thumbnailUrl: null,
  documentMiniatures: {}, publishedAt: null, createdAt: '', updatedAt: '', stats: null,
}
const order: Order = {
  id: 'order', businessId: 'business', designId: 'local-design', number: 1,
  customerName: 'Ana Pérez', customerIdentification: '27513518', status: 'NEW', createdAt: '2026-12-12T12:00:00Z',
  totals: { USD: 10 }, lines: [{ id: 'line', itemId: product.id, name: product.name, type: 'PRODUCT',
    quantity: 2, unitPrice: 5, currency: 'USD', subtotal: 10, order: 0 }],
}
const business: BusinessProfile = {
  id: 'business', name: 'Negocio local', activity: '', slogan: '', description: '', businessMode: BusinessMode.PHYSICAL,
  whatsapp: '', instagram: '', facebook: '', tiktok: '', phone: '', email: '', website: '', address: '', schedules: [],
  visualIdentity: { colors: [], logoUrl: null, typography: {} }, resources: [], availableFonts: [], registeredAt: '',
}
const root = createRoot(document.getElementById('fixture')!)
const requests: RequestOrderInput[] = []
const lookup: string[] = []
let existing = false
let failNext = false
let releaseRequest: (() => void) | null = null
let releaseSetting: (() => void) | null = null
let loadPageCount = 0
const checks: string[] = []
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function until(predicate: () => boolean, label = 'estado esperado') {
  const end = Date.now() + 5000
  while (!predicate()) { if (Date.now() > end) throw new Error(`Timeout: ${label}`); await frame() }
  await frame()
}
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.trim() === label)!
const byLabel = (label: string) => document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!
function fill(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
export function PublicFixture({ allowOrders = true }: { allowOrders?: boolean }) {
  return <PublicDesignPage design={{ ...design, allowOrderRequests: allowOrders }} products={[product, { ...product, id: 'service', tipo: 'SERVICE', categoriaId: 'services', categoria: 'Servicios', name: 'Entrega', price: 2 }]}
    branding={{ fonts: [], typography: {}, colors: ['#BA6D65'], businessName: 'Negocio local', activity: 'Restaurante',
      slogan: 'Hecho para ti', description: 'Descripción del negocio', socialLinks: [{ network: 'instagram', url: 'https://instagram.com/local' }] }}
    paymentMethods={[{ id: 'pos', businessId: 'business', type: 'PUNTO_VENTA', bank: null, identification: null,
      identificationType: null, phone: null, beneficiary: null, accountNumber: null, registeredAt: '' }]}
    onPaymentMethods={() => {}} onCustomerLookup={async (identification) => { lookup.push(identification); return { exists: existing, name: existing ? 'Ana Pérez' : null } }}
    onCustomerOrders={async () => requests.length ? [order] : []}
    onRequestOrder={async (input) => {
      requests.push(input)
      await new Promise<void>((resolve) => { releaseRequest = resolve })
      if (failNext) { failNext = false; throw new Error('Error de red de prueba') }
      return { id: 'order', number: requests.length }
    }} />
}
export function SettingsFixture() {
  const [enabled, setEnabled] = useState(false)
  return <SettingsSheet showPaymentMethods={true} allowOrderRequests={enabled} onPaymentMethods={async () => {}}
    onOrderRequests={async (value) => { await new Promise<void>((resolve) => { releaseSetting = resolve }); setEnabled(value) }}
    onBack={() => {}} onClose={() => {}} />
}
export function DashboardFixture({ orders }: { orders: Order[] }) {
  return <DashboardPage profile={business} designs={[]} orders={orders} ordersLoading={false} ordersError={null}
    onRetryOrders={() => {}} onOrders={() => {}} onOpenOrder={() => {}} onDesigns={() => {}} onOpenDesign={() => {}}
    onInventory={() => {}} onBusiness={() => {}} onSignOut={async () => {}} />
}

async function run() {
  localStorage.clear()
  root.render(<PublicFixture />)
  await until(() => !!button('Mi pedido'))
  check(['Menú', 'Mi pedido', 'Pagar', 'Negocio'].every((name) => button(name)), 'Barra inferior con cuatro opciones')
  button('Negocio').click()
  await until(() => !!document.querySelector('[role="dialog"]'))
  check(document.body.textContent?.includes('Hecho para ti') && document.body.textContent.includes('Restaurante'), 'Sheet con actividad, eslogan y descripción del negocio')
  check(document.querySelector('a[aria-label="Instagram"]')?.getAttribute('href') === 'https://instagram.com/local', 'Iconos de redes con enlaces')
  byLabel('Cerrar').click(); await frame()
  button('Pagar').click()
  await until(() => !!document.querySelector('[role="dialog"]'))
  check(document.body.textContent?.includes('Acércate a la caja'), 'Pagar reutiliza el sheet de métodos de pago')
  byLabel('Cerrar').click(); await frame()
  button('Mi pedido').click()
  await until(() => !!byLabel('Agregar uno de Clase 1'))
  check(!button('Limpiar selección') && !button('Copiar mi pedido'), 'Sin acciones de limpiar o copiar pedido')
  check(button('Solicitar pedido').disabled, 'No se puede solicitar sin selección')
  byLabel('Agregar uno de Clase 1').click(); await frame()
  byLabel('Agregar uno de Clase 1').click(); await frame()
  byLabel('Quitar uno de Clase 1').click(); await frame()
  check(document.querySelector('output')?.textContent === '1', 'Controles + y − actualizan la cantidad')
  button('Solicitar pedido').click()
  await until(() => !!document.querySelector('input'))
  fill(document.querySelector('input[placeholder="Ej. 18473629"]')!, '27.513.518'); await frame()
  await until(() => !!document.querySelector('input[autocomplete="name"]'))
  check(requests.length === 0 && lookup[0] === '27513518', 'Cédula normalizada; nuevo cliente requiere nombre antes de guardar')
  fill(document.querySelector('input[autocomplete="name"]')!, 'Ana Pérez'); await frame()
  button('Solicitar pedido').click()
  await until(() => !!releaseRequest)
  check(!!document.querySelector('[role="status"][aria-label="Guardando pedido"]'), 'Backdrop Guardando pedido visible durante la solicitud')
  check(button('Solicitar pedido').disabled && byLabel('Cerrar').disabled, 'Bloqueo de dobles envíos y cierre mientras guarda')
  releaseRequest!(); releaseRequest = null
  await until(() => !!button('De acuerdo, gracias'))
  check(requests[0].customerName === 'Ana Pérez' && requests[0].items[0].quantity === 1, 'Primer pedido incluye nombre y cantidades')
  button('De acuerdo, gracias').click(); await frame()
  existing = true
  button('Mi pedido').click()
  await until(() => !!button('Nuevo pedido'))
  check(document.body.textContent?.includes('Pedido #001'), 'Mi pedido lista solicitudes consultadas del negocio')
  button('Nuevo pedido').click()
  await until(() => !!byLabel('Agregar uno de Clase 1'))
  byLabel('Agregar uno de Clase 1').click(); await frame()
  button('Solicitar pedido').click(); await frame()
  fill(document.querySelector('input[placeholder="Ej. 18473629"]')!, '27513518'); await frame()
  failNext = true
  await until(() => !!button('Soy yo, continuar'))
  check(document.querySelectorAll('input').length === 1 && document.body.textContent?.includes('Ana Pérez'), 'Cliente existente muestra el nombre consultado')
  button('Soy yo, continuar').click()
  await until(() => !!releaseRequest)
  check(document.body.textContent?.includes('Ana Pérez'), 'Cliente existente solicita directamente con sus datos')
  releaseRequest!(); releaseRequest = null
  await until(() => !!document.querySelector('[role="alert"]'))
  check(!document.querySelector('[aria-label="Guardando pedido"]'), 'Fallo muestra error y retira el backdrop')
  const retryId = requests.at(-1)!.requestId
  button('Soy yo, continuar').click()
  await until(() => !!releaseRequest)
  check(requests.at(-1)!.requestId === retryId, 'Reintento conserva token para impedir pedidos duplicados')
  releaseRequest!(); releaseRequest = null
  await until(() => !!button('De acuerdo, gracias'))
  button('De acuerdo, gracias').click(); await frame()
  root.render(<PublicFixture allowOrders={false} />)
  await frame()
  check(!button('Mi pedido'), 'Switch desactivado oculta Mi pedido')
  root.render(<SettingsFixture />)
  await until(() => !!byLabel('Solicitar pedidos'))
  byLabel('Solicitar pedidos').click()
  await until(() => !!releaseSetting)
  check(byLabel('Solicitar pedidos').disabled, 'Configuración bloqueada durante el guardado')
  releaseSetting!()
  await until(() => byLabel('Solicitar pedidos').getAttribute('aria-checked') === 'true')
  check(true, 'Switch refleja el valor guardado')
  root.render(<OrdersPage businessId="business" loadPage={async (page) => {
    loadPageCount++
    return page === 0 ? Array.from({ length: 20 }, (_, index) => ({ ...order, id: `order-${index}`, number: index + 1 })) : [{ ...order, id: 'last', number: 21 }]
  }} onOpen={() => root.render(<OrderDetailPage order={order} onBack={() => {}} />)} onBack={() => {}} />)
  await until(() => !!button('Cargar más pedidos'))
  button('Cargar más pedidos').click()
  await until(() => document.body.textContent?.includes('#021') === true)
  check(loadPageCount === 2 && !button('Cargar más pedidos'), 'Listado paginado conserva pedidos previos y detecta el final')
  check(!button('Marcar como recibido'), 'Listado sin Marcar como recibido')
  ;[...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.includes('Pedido #001'))!.click()
  await until(() => document.body.textContent?.includes('Ana Pérez') === true)
  check(document.body.textContent?.includes('27513518') && document.body.textContent.includes('Productos y servicios solicitados'), 'Detalle muestra nombre, cédula y productos o servicios')
  root.render(<DashboardFixture orders={[]} />)
  await until(() => document.body.textContent?.includes('Haz crecer tu imagen.') === true)
  check(true, 'Inicio sin pedidos conserva la bienvenida')
  const shortcuts = [...document.querySelectorAll('button')].filter((node) => ['Pedidos', 'Productos y servicios', 'Marca del negocio'].some((title) => node.querySelector('strong')?.textContent === title))
  check(shortcuts.map((node) => node.querySelector('strong')?.textContent).join('|') === 'Productos y servicios|Marca del negocio', 'Pedidos no aparece en raíz sin pedidos')
  root.render(<DashboardFixture orders={[order]} />)
  await until(() => document.body.textContent?.includes('Últimos pedidos') === true)
  check(!document.body.textContent?.includes('Haz crecer tu imagen.') && !document.querySelector('[aria-label="akari-sushi-bar-menu"]'), 'Pedidos recientes sustituyen bienvenida y card verde')
  check([...document.querySelectorAll('button')].some((node) => node.querySelector('strong')?.textContent === 'Pedidos'), 'Pedidos aparece en raíz cuando existen pedidos')
  root.render(<PublicFixture />)
}
run().then(() => { document.getElementById('results')!.textContent = `PASS (${checks.length})\n${checks.join('\n')}`; document.documentElement.dataset.testStatus = 'passed' })
  .catch((error) => { document.getElementById('results')!.textContent = `FAIL: ${error.stack}\n${checks.join('\n')}`; document.documentElement.dataset.testStatus = 'failed'; console.error(error) })
