import { useState } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Design } from '../../src/data/entities/Design'
import type { Item } from '../../src/data/entities/Item'
import type { PaymentMethod } from '../../src/data/entities/PaymentMethod'
import type { Order, RequestOrderInput } from '../../src/data/entities/Order'
import { PublicDesignPage } from '../../../design-app-liveapp/src/ui/pages/PublicDesignPage/PublicDesignPage'
import { OrderSheet } from '../../../design-app-liveapp/src/ui/pages/PublicDesignPage/OrderSheet'
import type { CustomerLookup, CustomerOrderSummary } from '../../src/data/entities/Order'
import { OrdersPage } from '../../src/ui/pages/OrdersPage/OrdersPage'
import { OrderDetailPage } from '../../src/ui/pages/OrdersPage/OrderDetailPage'
import { SettingsSheet } from '../../src/ui/pages/BasicEditor/SettingsSheet'
import { DashboardPage } from '../../src/ui/pages/DashboardPage/DashboardPage'
import type { BusinessProfile } from '../../src/data/entities/BusinessProfile'
import { BusinessMode } from '../../src/data/enums/BusinessMode'
import { GetExchangeRate } from '../../src/data/useCases/GetExchangeRate'
import { LocalExchangeRateRepository } from '../../src/data/repositories/local/LocalExchangeRateRepository'
import { ExchangeRateProvider } from '../../src/ui/components/ExchangeRateProvider'
import { ExchangeRateContext } from '../../src/ui/hooks/useExchangeRate'
import { BasicEditor } from '../../src/ui/pages/BasicEditor/BasicEditor'
import { parseTemplateDocument } from '../../src/helpers/templateDocument'
import { formatOrderAmount } from '../../src/helpers/orders'
import type { TemplateDocument } from '../../src/data/entities/DesignTemplate'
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
  document: { version: 1, width: 600, height: 900, background: '#FFFFFF', layers: [{
    id: 'products', type: 'list', x: 20, y: 20, width: 560, height: 'auto', source: '{{product.productList}}', rowHeight: 120,
    children: [
      { id: 'product-price', type: 'text', x: 0, y: 0, width: 300, text: '{{product.price}}', fontSize: 24 },
      { id: 'product-price-local', type: 'text', x: 0, y: 50, width: 300, text: '{{product.priceLocal}}', fontSize: 18, hideIfEmpty: true },
    ],
  }] },
  previewDocument: null, showPaymentMethods: true, allowOrderRequests: true, thumbnailUrl: null,
  documentMiniatures: {}, publishedAt: null, createdAt: '', updatedAt: '', stats: null,
}
const order: Order = {
  id: 'order', businessId: 'business', designId: 'local-design', number: 1,
  customerName: 'Ana Pérez', customerIdentification: '27513518', status: 'NEW', createdAt: '2026-12-12T12:00:00Z',
  totals: { USD: 10 }, lines: [{ id: 'line', itemId: product.id, name: product.name, type: 'PRODUCT',
    quantity: 2, unitPrice: 5, currency: 'USD', subtotal: 10, order: 0 }],
}
const paymentMethods: PaymentMethod[] = [
  { id: 'pos', businessId: 'business', type: 'PUNTO_VENTA', bank: null, identification: null,
    identificationType: null, phone: null, beneficiary: null, accountNumber: null, registeredAt: '' },
  { id: 'mobile', businessId: 'business', type: 'PAGO_MOVIL', bank: { id: 'bank', name: 'Banco de prueba', sudebanCode: '0102' },
    identification: '12345678', identificationType: 'CEDULA', phone: '04121234567', beneficiary: null, accountNumber: null, registeredAt: '' },
  { id: 'transfer', businessId: 'business', type: 'TRANSFERENCIA', bank: { id: 'bank', name: 'Banco de prueba', sudebanCode: '0102' },
    identification: 'J123456789', identificationType: 'RIF', phone: null, beneficiary: 'Negocio de prueba', accountNumber: '01021234567890123456', registeredAt: '' },
]
const business: BusinessProfile = {
  id: 'business', slug: 'negociolocal', name: 'Negocio local', activity: '', slogan: '', description: '', businessMode: BusinessMode.PHYSICAL,
  whatsapp: '', instagram: '', facebook: '', tiktok: '', phone: '', email: '', website: '', address: '', schedules: [],
  visualIdentity: { colors: [], logoUrl: null, typography: {} }, resources: [], availableFonts: [], registeredAt: '',
}
let exchangeRequests = 0
const exchangeRate = new GetExchangeRate(new LocalExchangeRateRepository({
  getLatest: async () => { exchangeRequests++; return { currency: 'usd', amount: 939.55 } },
}))
const reactRoot = createRoot(document.getElementById('fixture')!)
const root = { render: (children: ReactNode) => reactRoot.render(<ExchangeRateProvider useCase={exchangeRate}>{children}</ExchangeRateProvider>) }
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
const methodButton = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.querySelector('strong')?.textContent === label)!
function fill(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
export function PublicFixture({ allowOrders = true, showExchangeRate = true, showPaymentMethods = true, methods = paymentMethods }: { allowOrders?: boolean; showExchangeRate?: boolean; showPaymentMethods?: boolean; methods?: PaymentMethod[] }) {
  return <PublicDesignPage design={{ ...design, allowOrderRequests: allowOrders, showPaymentMethods, document: { ...design.document!, showExchangeRate } }} products={[product, { ...product, id: 'service', tipo: 'SERVICE', categoriaId: 'services', categoria: 'Servicios', name: 'Entrega', price: 2 }]}
    branding={{ fonts: [], typography: {}, colors: ['#BA6D65'], businessName: 'Negocio local', activity: 'Restaurante',
      slogan: 'Hecho para ti', description: 'Descripción del negocio', socialLinks: [{ network: 'instagram', url: 'https://instagram.com/local' }] }}
    paymentMethods={methods}
    onPaymentMethods={() => {}} onCustomerLookup={async (identification) => { lookup.push(identification); return { exists: existing, name: existing ? 'Ana Pérez' : null } }}
    onCustomerOrders={async () => requests.length ? [order, { ...order, id: 'other-order', number: 2, totals: { USD: 3, VES: 50, EUR: 2 } }] : []}
    onRequestOrder={async (input) => {
      requests.push(input)
      await new Promise<void>((resolve) => { releaseRequest = resolve })
      if (failNext) { failNext = false; throw new Error('Error de red de prueba') }
      return { id: 'order', number: requests.length }
    }} />
}
export function SettingsFixture() {
  const [enabled, setEnabled] = useState(false)
  const [showExchangeRate, setShowExchangeRate] = useState(true)
  return <SettingsSheet loadSettings={async () => ['PAYMENT_METHODS', 'ORDER_REQUESTS', 'EXCHANGE_RATE']} showPaymentMethods={true} allowOrderRequests={enabled} onPaymentMethods={async () => {}}
    showExchangeRate={showExchangeRate} onExchangeRate={setShowExchangeRate}
    onOrderRequests={async (value) => { await new Promise<void>((resolve) => { releaseSetting = resolve }); setEnabled(value) }}
    onBack={() => {}} onClose={() => {}} />
}
export function DashboardFixture({ orders }: { orders: Order[] }) {
  return <DashboardPage profile={business} designs={[]} orders={orders} ordersLoading={false} ordersError={null}
    onRetryOrders={() => {}} onOrders={() => {}} onOpenOrder={() => {}} onDesigns={() => {}} onOpenDesign={() => {}}
    onInventory={() => {}} onBusiness={() => {}} onSignOut={async () => {}} />
}

const historyResolvers: ((orders: CustomerOrderSummary[]) => void)[] = []
function HistoryRaceFixture() {
  const [open, setOpen] = useState(true)
  return <>
    {!open && <button type="button" onClick={() => setOpen(true)}>Abrir historial de prueba</button>}
    <OrderSheet open={open} publicCode="race-history" products={[product]} quantities={{}} onQuantities={() => {}}
      onClose={() => setOpen(false)} onCustomerLookup={async () => ({ exists: true, name: 'Ana Pérez' })}
      onCustomerOrders={() => new Promise((resolve) => historyResolvers.push(resolve))}
      onRequest={async () => ({ id: 'order', number: 1 })} />
  </>
}

const lookupResolvers: { identification: string; resolve: (result: CustomerLookup) => void }[] = []
function LookupRaceFixture() {
  return <OrderSheet open publicCode="race-lookup" products={[product]} quantities={{ product: 1 }} onQuantities={() => {}}
    onClose={() => {}} onCustomerOrders={async () => []}
    onCustomerLookup={(identification) => new Promise((resolve) => lookupResolvers.push({ identification, resolve }))}
    onRequest={async () => ({ id: 'order', number: 1 })} />
}

async function run() {
  localStorage.clear()
  root.render(<ExchangeRateContext.Provider value={null}><PublicFixture /></ExchangeRateContext.Provider>)
  await until(() => !!document.querySelector('iframe'))
  check(!document.querySelector('iframe')!.srcdoc.includes('Bs.') && !document.querySelector('iframe')!.srcdoc.includes('{{product.priceLocal}}'), 'Arte público sin tasa no muestra Bs. ni metatags sin resolver')
  root.render(<PublicFixture />)
  await until(() => !!button('Mi pedido'))
  await until(() => document.querySelector('iframe')!.srcdoc.includes('Bs. 4.697,75'))
  check(true, 'Arte público muestra product.priceLocal con la tasa compartida')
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
  check(document.querySelector('[role="dialog"]')?.textContent?.includes('Bs. 4.697,75'), 'Nuevo pedido muestra precios unitarios en Bs.')
  check(!button('Limpiar selección') && !button('Copiar mi pedido'), 'Sin acciones de limpiar o copiar pedido')
  check(button('Solicitar pedido').disabled, 'No se puede solicitar sin selección')
  byLabel('Agregar uno de Clase 1').click(); await frame()
  byLabel('Agregar uno de Clase 1').click(); await frame()
  byLabel('Quitar uno de Clase 1').click(); await frame()
  check(document.querySelector('output')?.textContent === '1', 'Controles + y − actualizan la cantidad')
  check(document.querySelector('footer')?.textContent?.includes('Bs. 4.697,75'), 'Total estimado usa cantidades y tasa disponible')
  button('Solicitar pedido').click()
  await until(() => !!document.querySelector('input'))
  fill(document.querySelector('input[placeholder="Ej. 18473629"]')!, '27.513.518'); await frame()
  await until(() => !!document.querySelector('input[autocomplete="name"]'))
  check(requests.length === 0 && lookup[0] === '27513518', 'Cédula normalizada; nuevo cliente requiere nombre antes de guardar')
  const nameInput = document.querySelector<HTMLInputElement>('input[autocomplete="name"]')!
  check(document.activeElement === nameInput, 'Nombre y apellido recibe autofocus cuando aparece')
  check(button('Solicitar pedido').disabled, 'Solicitar pedido está deshabilitado con nombre vacío')
  nameInput.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  await until(() => nameInput.getAttribute('aria-invalid') === 'true')
  check(nameInput.getAttribute('aria-invalid') === 'true', 'Salir del campo vacío muestra validación')
  fill(nameInput, 'Ana'); await frame()
  check(button('Solicitar pedido').disabled && nameInput.getAttribute('aria-invalid') === 'true', 'Solo el nombre no habilita el pedido: falta apellido')
  fill(nameInput, 'Ana 123'); await frame()
  check(button('Solicitar pedido').disabled, 'Nombre con números mantiene el pedido deshabilitado')
  document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await frame()
  check(requests.length === 0, 'Enviar el formulario con nombre inválido tampoco guarda')
  fill(document.querySelector('input[autocomplete="name"]')!, 'Ana Pérez'); await frame()
  check(!button('Solicitar pedido').disabled && nameInput.getAttribute('aria-invalid') === 'false', 'Nombre y apellido válido habilita Solicitar pedido')
  fill(nameInput, ''); await frame()
  check(button('Solicitar pedido').disabled, 'Borrar un nombre válido vuelve a deshabilitar Solicitar pedido')
  fill(nameInput, 'Ana Pérez'); await frame()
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
  check(document.querySelector('[role="dialog"]')?.textContent?.includes('Bs. 9.395,50'), 'Historial público muestra el equivalente del total en Bs.')
  const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
  const copied: string[] = []
  let rejectCopy = false
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value: string) => {
    if (rejectCopy) throw new Error('Portapapeles no disponible')
    copied.push(value)
  } } })
  byLabel('Pagar pedido #001').focus()
  byLabel('Pagar pedido #001').click()
  await until(() => !!methodButton('Pago móvil'))
  check(!!methodButton('Transferencia') && !!methodButton('Punto de venta') && !button('Copiar datos'), 'Tocar un pedido abre el selector, antes de mostrar datos bancarios')
  methodButton('Pago móvil').click()
  await until(() => !!button('Copiar datos'))
  const paymentText = () => document.querySelector('[role="dialog"]')?.textContent ?? ''
  check(paymentText().includes('Pedido #001') && paymentText().includes('Total a pagar · Pago móvil') && paymentText().includes('Bs. 9.395,50'), 'Pago móvil muestra el total persistido del pedido, no el precio actual ni el carrito')
  check(paymentText().includes('0412-123.45.67') && !byLabel('Copiar cuenta'), 'Pago móvil muestra teléfono e identificación sin cuenta de transferencia')
  button('Copiar datos').click()
  await until(() => !!button('Datos copiados'))
  check(copied.at(-1) === 'Negocio local\nV-12.345.678\n0412-123.45.67\n0102 - Banco de prueba', 'Copiar datos de pago móvil incluye negocio, cédula, teléfono y banco')
  byLabel('Copiar teléfono').click()
  await until(() => copied.at(-1) === '0412-123.45.67')
  check(true, 'Copiar teléfono individual funciona')
  byLabel('Volver').click()
  await until(() => !!methodButton('Transferencia'))
  methodButton('Transferencia').click()
  await until(() => !!byLabel('Copiar cuenta'))
  check(paymentText().includes('Total a pagar · Transferencia') && paymentText().includes('01021234567890123456'), 'Transferencia conserva el total y muestra cuenta completa')
  button('Copiar datos').click()
  await until(() => !!button('Datos copiados'))
  check(copied.at(-1) === 'Negocio de prueba\nJ-123.456.789\n01021234567890123456\n0102 - Banco de prueba', 'Copiar transferencia incluye beneficiario, RIF, cuenta y banco correctos')
  rejectCopy = true
  byLabel('Copiar cuenta').click()
  await until(() => !!document.querySelector('[role="alert"]'))
  check(document.querySelector('[role="alert"]')?.textContent?.includes('No se pudo copiar'), 'Un rechazo del portapapeles informa el error sin confirmar éxito')
  rejectCopy = false
  byLabel('Copiar cuenta').click()
  await until(() => copied.at(-1) === '01021234567890123456')
  check(!document.querySelector('[role="alert"]'), 'Se puede reintentar copiar después de un error')
  byLabel('Volver').click()
  await until(() => !!methodButton('Punto de venta'))
  methodButton('Punto de venta').click()
  await until(() => paymentText().includes('Acércate a la caja'))
  check(paymentText().includes('Total a pagar · Punto de venta') && paymentText().includes('Acércate a la caja') && !button('Copiar datos') && !byLabel('Copiar cuenta'), 'Punto de venta muestra total e indicación de caja sin copiar datos')
  byLabel('Volver').click(); await until(() => !!methodButton('Pago móvil'))
  byLabel('Volver').click(); await until(() => !!button('Nuevo pedido'))
  byLabel('Pagar pedido #002').click()
  await until(() => !!methodButton('Pago móvil'))
  methodButton('Pago móvil').click()
  await until(() => !!button('Copiar datos'))
  check(paymentText().includes('Pedido #002') && !paymentText().includes('9.395,50') && Object.entries({ USD: 3, VES: 50, EUR: 2 }).every(([currency, amount]) => paymentText().includes(formatOrderAmount(amount, currency))), 'Otro pedido usa sus propios totales y conserva monedas independientes')
  byLabel('Cerrar').click(); await until(() => !document.querySelector('[role="dialog"]'))
  button('Mi pedido').click()
  await until(() => !!button('Nuevo pedido'))
  byLabel('Pagar pedido #001').click()
  await until(() => !!methodButton('Pago móvil'))
  check(!button('Copiar datos'), 'Cerrar y reabrir no conserva un método ni el pedido anterior')
  byLabel('Volver').click(); await until(() => !!button('Nuevo pedido'))
  if (clipboardDescriptor) Object.defineProperty(navigator, 'clipboard', clipboardDescriptor)
  else Reflect.deleteProperty(navigator, 'clipboard')
  check(requests.length === 1, 'Consultar pagos y copiar datos no solicita otro pedido ni registra un pago')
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
  root.render(<PublicFixture showExchangeRate={false} />)
  await until(() => !document.querySelector('iframe')!.srcdoc.includes('Bs.'))
  check(true, 'Desactivar Mostrar tasa oculta product.priceLocal del arte público')
  await until(() => !!button('Mi pedido'))
  button('Mi pedido').click()
  await until(() => !!button('Nuevo pedido'))
  check(!document.querySelector('[role="dialog"]')?.textContent?.includes('Bs. 9.395,50') && !document.querySelector('[role="dialog"]')?.textContent?.includes('Bs. 2.818,65'), 'Mostrar tasa desactivado oculta referencias en Bs. en historial sin ocultar importes VES originales')
  byLabel('Pagar pedido #001').click()
  await until(() => !!methodButton('Pago móvil'))
  methodButton('Pago móvil').click()
  await until(() => !!button('Copiar datos'))
  check(!document.querySelector('[role="dialog"]')?.textContent?.includes('Bs.'), 'Total a pagar respeta Mostrar tasa desactivado')
  byLabel('Volver').click(); await until(() => !!methodButton('Pago móvil'))
  byLabel('Volver').click(); await until(() => !!button('Nuevo pedido'))
  button('Nuevo pedido').click()
  await until(() => !!byLabel('Agregar uno de Clase 1'))
  check(!document.querySelector('[role="dialog"]')?.textContent?.includes('Bs.'), 'Mostrar tasa desactivado oculta Bs. en Nuevo pedido')
  byLabel('Cerrar').click(); await until(() => !document.querySelector('[role="dialog"]'))
  root.render(<PublicFixture showPaymentMethods={false} />)
  await frame()
  button('Mi pedido').click()
  await until(() => !!button('Nuevo pedido'))
  byLabel('Pagar pedido #001').click()
  await until(() => document.querySelector('[role="dialog"]')?.textContent?.includes('no tiene métodos de pago disponibles') === true)
  check(!methodButton('Pago móvil') && !button('Copiar datos') && !button('Pagar'), 'Mostrar métodos desactivado no expone datos bancarios desde el historial')
  byLabel('Cerrar').click(); await until(() => !document.querySelector('[role="dialog"]'))
  root.render(<PublicFixture methods={[]} />)
  await frame()
  button('Mi pedido').click()
  await until(() => !!button('Nuevo pedido'))
  byLabel('Pagar pedido #001').click()
  await until(() => document.querySelector('[role="dialog"]')?.textContent?.includes('no tiene métodos de pago disponibles') === true)
  check(!methodButton('Transferencia') && !button('Copiar datos'), 'Un negocio sin métodos muestra un aviso sin datos ficticios')
  root.render(<SettingsFixture />)
  await until(() => !!byLabel('Solicitar pedidos'))
  byLabel('Solicitar pedidos').click()
  await until(() => !!releaseSetting)
  check(byLabel('Solicitar pedidos').disabled, 'Configuración bloqueada durante el guardado')
  releaseSetting!()
  await until(() => byLabel('Solicitar pedidos').getAttribute('aria-checked') === 'true')
  check(true, 'Switch refleja el valor guardado')
  check(byLabel('Mostrar tasa de cambio').getAttribute('aria-checked') === 'true', 'Switch Mostrar tasa de cambio inicia activado')
  byLabel('Mostrar tasa de cambio').click()
  await until(() => byLabel('Mostrar tasa de cambio').getAttribute('aria-checked') === 'false')
  check(true, 'Switch Mostrar tasa de cambio se puede desactivar')
  root.render(<OrdersPage businessId="business" loadPage={async (page) => {
    loadPageCount++
    return page === 0 ? Array.from({ length: 20 }, (_, index) => ({ ...order, id: `order-${index}`, number: index + 1 })) : [{ ...order, id: 'last', number: 21 }]
  }} onOpen={() => root.render(<OrderDetailPage order={order} onBack={() => {}} />)} onBack={() => {}} />)
  await until(() => !!button('Cargar más pedidos'))
  check(document.body.textContent?.includes('Bs. 9.395,50'), 'Listado privado muestra totales en Bs.')
  button('Cargar más pedidos').click()
  await until(() => document.body.textContent?.includes('#021') === true)
  check(loadPageCount === 3 && !button('Cargar más pedidos'), 'Listado paginado conserva pedidos previos y detecta el final')
  check(!button('Marcar como recibido'), 'Listado sin Marcar como recibido')
  ;[...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.includes('Pedido #001'))!.click()
  await until(() => document.body.textContent?.includes('Ana Pérez') === true)
  check(document.body.textContent?.includes('27513518') && document.body.textContent.includes('Productos y servicios solicitados'), 'Detalle muestra nombre, cédula y productos o servicios')
  check(document.body.textContent?.includes('Bs. 4.697,75') && document.body.textContent.includes('Bs. 9.395,50'), 'Detalle muestra unitarios, subtotales y total en Bs.')
  root.render(<DashboardFixture orders={[]} />)
  await until(() => document.body.textContent?.includes('Haz crecer tu imagen.') === true)
  check(true, 'Inicio sin pedidos conserva la bienvenida')
  const shortcuts = [...document.querySelectorAll('button')].filter((node) => ['Pedidos', 'Productos y servicios', 'Marca del negocio'].some((title) => node.querySelector('strong')?.textContent === title))
  check(shortcuts.map((node) => node.querySelector('strong')?.textContent).join('|') === 'Productos y servicios|Marca del negocio', 'Pedidos no aparece en raíz sin pedidos')
  root.render(<DashboardFixture orders={[order]} />)
  await until(() => document.body.textContent?.includes('Últimos pedidos') === true)
  check(!document.body.textContent?.includes('Haz crecer tu imagen.') && !document.querySelector('[aria-label="akari-sushi-bar-menu"]'), 'Pedidos recientes sustituyen bienvenida y card verde')
  check([...document.querySelectorAll('button')].some((node) => node.querySelector('strong')?.textContent === 'Pedidos'), 'Pedidos aparece en raíz cuando existen pedidos')
  check(document.body.textContent?.includes('Bs. 9.395,50'), 'Últimos pedidos muestra referencia en Bs.')
  const saved: TemplateDocument[] = []
  const renderEditor = (document: TemplateDocument, key: string) => root.render(<BasicEditor key={key}
    design={{ ...design, document }} business={business} products={[product]} inventoryItems={[product]} loadSettings={async () => ['PAYMENT_METHODS', 'ORDER_REQUESTS', 'EXCHANGE_RATE']}
    onSave={async (value) => { saved.push(parseTemplateDocument(JSON.parse(JSON.stringify(value)))) }}
    onSaveInventory={async () => {}} onSavePaymentMethodsVisibility={async () => {}} onSaveOrderRequests={async () => {}}
    onBack={() => {}} onPreview={() => {}} onExport={() => {}} />)
  renderEditor(design.document!, 'initial')
  await until(() => !!button('Más'))
  check(!!document.querySelector('[aria-label="Diseño editable"]')?.textContent?.includes('Bs. 4.697,75'), 'BasicEditor muestra product.priceLocal en su SVG editable')
  button('Más').click()
  await until(() => !!button('Configuración'))
  button('Configuración').click()
  await until(() => !!byLabel('Mostrar tasa de cambio'))
  check(byLabel('Mostrar tasa de cambio').getAttribute('aria-checked') === 'true', 'Diseño existente sin opción inicia Mostrar tasa activado')
  byLabel('Mostrar tasa de cambio').click()
  await until(() => !document.querySelector('[aria-label="Diseño editable"]')?.textContent?.includes('Bs.'))
  check(true, 'BasicEditor oculta el precio local inmediatamente al desactivar el switch')
  await until(() => saved.at(-1)?.showExchangeRate === false)
  renderEditor(saved.at(-1)!, 'reopened')
  await until(() => !!button('Más'))
  button('Más').click()
  await until(() => !!button('Configuración'))
  button('Configuración').click()
  await until(() => !!byLabel('Mostrar tasa de cambio'))
  check(byLabel('Mostrar tasa de cambio').getAttribute('aria-checked') === 'false', 'BasicEditor autoguarda y conserva el switch al reabrir')
  check(!document.querySelector('[aria-label="Diseño editable"]')?.textContent?.includes('Bs.'), 'BasicEditor no recupera el precio local al reabrir con el switch apagado')
  check(exchangeRequests === 1, 'Cambios de pantalla y consumidores comparten una sola petición de tasa')
  root.render(<HistoryRaceFixture />)
  await until(() => historyResolvers.length === 1)
  byLabel('Cerrar').click()
  await until(() => !!button('Abrir historial de prueba'))
  button('Abrir historial de prueba').click()
  await until(() => historyResolvers.length === 2)
  historyResolvers[1]([{ ...order, number: 222 }])
  await until(() => document.querySelector('[role="dialog"]')?.textContent?.includes('#222') === true)
  historyResolvers[0]([{ ...order, number: 111 }])
  await frame(); await frame()
  check(!document.querySelector('[role="dialog"]')?.textContent?.includes('#111'), 'Cerrar/reabrir historial ignora la respuesta tardía de la apertura anterior')
  localStorage.removeItem('design-app:customer')
  root.render(<LookupRaceFixture />)
  await until(() => !!button('Solicitar pedido'))
  button('Solicitar pedido').click()
  await until(() => !!document.querySelector('input[placeholder="Ej. 18473629"]'))
  fill(document.querySelector('input[placeholder="Ej. 18473629"]')!, '11111111')
  await until(() => lookupResolvers.length === 1)
  fill(document.querySelector('input[placeholder="Ej. 18473629"]')!, '22222222')
  await until(() => lookupResolvers.length === 2)
  lookupResolvers[1].resolve({ exists: true, name: 'Cliente correcto' })
  await until(() => document.querySelector('[role="dialog"]')?.textContent?.includes('Cliente correcto') === true)
  lookupResolvers[0].resolve({ exists: true, name: 'Cliente anterior' })
  await frame(); await frame()
  check(!document.querySelector('[role="dialog"]')?.textContent?.includes('Cliente anterior'), 'Cambiar cédula ignora la respuesta tardía de otra cédula')
  root.render(<LookupRaceFixture />)
  await frame(); await frame()
  check(lookupResolvers.length === 2, 'Cambiar callbacks no repite GET de la misma cédula')
  root.render(<PublicFixture />)
}
run().then(() => { document.getElementById('results')!.textContent = `PASS (${checks.length})\n${checks.join('\n')}`; document.documentElement.dataset.testStatus = 'passed' })
  .catch((error) => { document.getElementById('results')!.textContent = `FAIL: ${error.stack}\n${checks.join('\n')}`; document.documentElement.dataset.testStatus = 'failed'; console.error(error) })
