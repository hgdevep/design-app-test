import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { BusinessProfile } from '../../src/data/entities/BusinessProfile'
import type { Design } from '../../src/data/entities/Design'
import type { Item } from '../../src/data/entities/Item'
import type { TemplateDocument, TemplateLayer } from '../../src/data/entities/DesignTemplate'
import { BusinessMode } from '../../src/data/enums/BusinessMode'
import { BasicEditor } from '../../src/ui/pages/BasicEditor/BasicEditor'
import '../../src/index.css'

const catalog: Item[] = [
  ['burger1', 'Hamburguesas', 'Hamburguesa clásica', 'PRODUCT'],
  ['burger2', 'Hamburguesas', 'Hamburguesa doble', 'PRODUCT'],
  ['dog', 'Perros', 'Perro especial', 'PRODUCT'],
  ['pepito', 'Pepitos', 'Pepito mixto', 'PRODUCT'],
  ['service1', 'Entrega', 'Entrega rápida', 'SERVICE'],
  ['service2', 'Entrega', 'Entrega normal', 'SERVICE'],
].map(([id, category, name, type]) => ({ id: id!, negocioId: 'business', categoriaId: category!, tipo: type as Item['tipo'],
  categoria: category!, name: name!, price: null, currency: 'USD', status: 'ACTIVE', createdAt: '', deletedAt: null,
  characteristics: [], images: [] }))
const business: BusinessProfile = {
  id: 'business', name: 'Negocio local', activity: '', slogan: '', description: '', businessMode: BusinessMode.PHYSICAL,
  whatsapp: '', instagram: '', facebook: '', tiktok: '', phone: '', email: '', website: '', address: '', schedules: [],
  visualIdentity: { colors: [], logoUrl: null, typography: {} }, resources: [], availableFonts: [], registeredAt: '',
}
const names: TemplateLayer[] = [{ id: 'name', type: 'text', x: 0, y: 0, width: 500, text: '{{item.name}}', fontSize: 22 }]
function documentFor(source: string): TemplateDocument {
  if (source === 'separate') return { version: 1, width: 600, height: 1400, background: '#FFFFFF', layers: [
    { id: 'products', type: 'list', x: 20, y: 20, width: 550, height: 'auto', source: 'product.productList', children: names },
    { id: 'services', type: 'list', x: 20, y: 600, width: 550, height: 'auto', source: 'service.serviceList', children: names.map((layer) => ({ ...layer, id: 'service-name' })) },
  ] }
  return { version: 1, width: 600, height: 1400, background: '#FFFFFF', layers: source ? [
    { id: 'list', type: 'list', x: 20, y: 20, width: 550, height: 'auto', source, gap: 20,
      children: source.endsWith('WithCategories') ? [
        { id: 'category', type: 'text', x: 0, y: 0, width: 500, text: '{{category.name}}', fontSize: 28 },
        { id: 'items', type: 'list', x: 0, y: 50, width: 500, height: 'auto', source: 'item.products', children: names },
      ] : names },
  ] : [{ id: 'static', type: 'text', x: 20, y: 20, text: 'Diseño sin listado' }] }
}
let writes: string[][] = []
let persisted: string[] = []
let failNext = false
let holdSave = false
let release: (() => void) | undefined
export function Fixture({ source, unique, selected }: { source: string; unique: boolean; selected: string[] }) {
  const [products, setProducts] = useState(() => selected.map((id) => catalog.find((item) => item.id === id)!))
  const [document, setDocument] = useState(() => documentFor(source))
  const design = {
    id: 'design', publicCode: '', name: 'Menú local', description: '', hasInventory: products.length > 0,
    uniqueProductService: unique, inventoryType: source.startsWith('inventory.') || source === 'separate' ? 'BOTH' : source.startsWith('service.') ? 'SERVICES' : 'PRODUCTS',
    uniqueItemType: unique ? 'PRODUCT' : null, inventoryProductIds: products.map((item) => item.id), businessId: 'business',
    categoryId: 'category', categoryName: 'Menú', categorySlug: 'menu', modality: 'BOTH', status: 'ACTIVE', templateId: null,
    document, previewDocument: null, showPaymentMethods: false, thumbnailUrl: null, documentMiniatures: {},
    publishedAt: null, createdAt: '', updatedAt: '', stats: null,
  } as Design & { document: TemplateDocument }
  return <BasicEditor design={design} business={business} products={products} inventoryItems={catalog}
    onSave={async (value) => setDocument(value)} onSaveInventory={async (items) => {
      writes.push(items.map((item) => item.id))
      if (holdSave) await new Promise<void>((resolve) => { release = resolve })
      if (failNext) { failNext = false; throw new Error('Fallo simulado de guardado.') }
      persisted = items.map((item) => item.id)
      setProducts(items)
    }} onSavePaymentMethodsVisibility={async () => {}} onSaveOrderRequests={async () => {}}
    onBack={() => {}} onExport={() => {}} />
}
const fixture = document.getElementById('fixture')!
const root = createRoot(fixture)
let revision = 0
const render = (source: string, selected = ['burger1', 'burger2', 'dog', 'pepito'], unique = false) => {
  writes = []; persisted = selected; failNext = false; holdSave = false
  root.render(<StrictMode><Fixture key={++revision} source={source} unique={unique} selected={selected} /></StrictMode>)
}
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function until(predicate: () => boolean) {
  const deadline = Date.now() + 6000
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('Timeout: ' + fixture.textContent)
    await frame()
  }
  await frame()
}
const checks: string[] = []
const check = (condition: unknown, message: string) => { if (!condition) throw new Error(message); checks.push(message) }
const button = (text: string) => [...fixture.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.trim() === text)!
const label = (text: string) => fixture.querySelector<HTMLButtonElement>(`[aria-label="${text}"]`)!
const order = () => [...fixture.querySelectorAll<HTMLElement>('[data-sort-scope^="items"]')].map((node) => node.dataset.sortId)
const busy = () => fixture.querySelector('[aria-busy="true"]') !== null
const openInventory = async () => {
  await until(() => Boolean(button('Más')))
  button('Más').click()
  await until(() => Boolean(button('Inventario')))
  button('Inventario').click()
  await until(() => Boolean(label('Mover Hamburguesa clásica')) || Boolean(label('Mover Entrega rápida')))
}
async function gesture(from: string, target: string, cancel = false, during?: () => void) {
  const handle = label(from)
  const targetRow = label(target).closest<HTMLElement>('[data-sort-id]')!
  const rect = handle.getBoundingClientRect()
  const targetRect = targetRow.getBoundingClientRect()
  const toY = targetRect.top < rect.top ? targetRect.top + 1 : targetRect.bottom - 1
  const captured = new Set<number>()
  // As in other browser regressions, only platform capture is stubbed for synthetic touch.
  handle.setPointerCapture = (id) => { captured.add(id) }
  handle.hasPointerCapture = (id) => captured.has(id)
  handle.releasePointerCapture = (id) => { captured.delete(id) }
  const props = { bubbles: true, pointerId: 71, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1,
    clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }
  handle.dispatchEvent(new PointerEvent('pointerdown', props))
  document.dispatchEvent(new PointerEvent('pointermove', { ...props, clientY: toY }))
  await frame(); await frame(); await frame()
  during?.()
  document.dispatchEvent(new PointerEvent(cancel ? 'pointercancel' : 'pointerup', { ...props, clientY: toY, buttons: 0 }))
  await until(() => !busy())
}

void (async () => {
  render('product.productWithCategories')
  await openInventory()
  check(writes.length === 0, 'Abrir inventario no escribe ni altera el orden')
  await gesture('Mover categoría Perros', 'Mover categoría Hamburguesas', false, () => {
    check(writes.length === 0, 'Arrastrar actualiza la vista sin guardar antes de soltar')
    check(fixture.querySelector('[aria-label="Diseño editable"]')!.textContent!.indexOf('Perro especial')
      < fixture.querySelector('[aria-label="Diseño editable"]')!.textContent!.indexOf('Hamburguesa clásica'), 'El menú cambia durante el arrastre')
  })
  check(writes.length === 1 && persisted.join(',') === 'dog,burger1,burger2,pepito', 'Soltar categoría guarda una vez y mueve su bloque')
  await gesture('Mover Hamburguesa doble', 'Mover Hamburguesa clásica')
  check(persisted.join(',') === 'dog,burger2,burger1,pepito', 'Producto sube dentro de su categoría')
  const saved = persisted.join(',')
  const beforeCrossing = writes.length
  await gesture('Mover Hamburguesa clásica', 'Mover Pepito mixto')
  check(writes.length === beforeCrossing && persisted.join(',') === saved, 'Arrastrar un producto fuera del grupo no cambia su categoría')
  const beforeCancel = writes.length
  await gesture('Mover Hamburguesa clásica', 'Mover Hamburguesa doble', true)
  check(writes.length === beforeCancel && order().join(',') === saved, 'Cancelar restaura el orden sin guardar')
  label('Cerrar Inventario').click()
  await until(() => Boolean(button('Más')))
  await openInventory()
  check(order().join(',') === saved, 'Cerrar y reabrir conserva categorías y artículos ordenados')
  const search = fixture.querySelector<HTMLInputElement>('[aria-label="Buscar productos y servicios"]')!
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'hamburguesa')
  search.dispatchEvent(new Event('input', { bubbles: true }))
  await until(() => label('Mover Hamburguesa clásica').disabled)
  check(label('Mover Hamburguesa clásica').disabled, 'Buscar deshabilita ordenar una lista incompleta')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, '')
  search.dispatchEvent(new Event('input', { bubbles: true }))
  await until(() => !label('Mover Hamburguesa clásica').disabled)
  failNext = true
  await gesture('Mover Hamburguesa clásica', 'Mover Hamburguesa doble')
  check(Boolean(fixture.querySelector('[role="alert"]')) && persisted.join(',') === saved && order().join(',') === saved, 'Un error restaura el último orden y conserva el menú')
  button('Reintentar').click()
  await until(() => !busy() && !fixture.querySelector('[role="alert"]'))
  check(persisted.join(',') === 'dog,burger1,burger2,pepito', 'Reintentar guarda la intención fallida')
  holdSave = true
  const dragPromise = gesture('Mover Hamburguesa doble', 'Mover Hamburguesa clásica')
  await until(() => busy() && Boolean(release))
  check(label('Cerrar Inventario').disabled && button('Más').disabled, 'Guardado pendiente bloquea salir o cerrar el panel')
  holdSave = false; release!()
  await dragPromise

  render('inventory.inventoryList', ['service1', 'burger1', 'service2', 'dog'])
  await openInventory()
  check(!fixture.querySelector('[data-sort-scope="categories"]') && !fixture.querySelector('[role="tablist"]'), 'Lista sin categorías muestra artículos directamente y permite mezclar tipos')
  await gesture('Mover Hamburguesa clásica', 'Mover Entrega rápida')
  check(persisted.join(',') === 'burger1,service1,service2,dog', 'Inventario mixto conserva el orden elegido entre productos y servicios')
  const keyboardHandle = label('Mover Entrega normal')
  keyboardHandle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
  await until(() => !busy() && persisted[1] === 'service2')
  check(persisted.join(',') === 'burger1,service2,service1,dog', 'Teclado permite subir y bajar artículos')
  check(getComputedStyle(keyboardHandle).touchAction === 'none'
    && getComputedStyle(fixture.querySelector('.be-inventory-content')!).touchAction !== 'none', 'Solo el agarrador captura el gesto; el resto mantiene scroll')
  const scroll = fixture.querySelector<HTMLDivElement>('.be-inventory-content')!
  scroll.style.maxHeight = '140px'
  scroll.scrollTop = 0
  await frame()
  const scrollHandle = label('Mover Hamburguesa clásica')
  const capture = new Set<number>()
  scrollHandle.setPointerCapture = (id) => { capture.add(id) }
  scrollHandle.hasPointerCapture = (id) => capture.has(id)
  scrollHandle.releasePointerCapture = (id) => { capture.delete(id) }
  const h = scrollHandle.getBoundingClientRect(), bounds = scroll.getBoundingClientRect()
  const pointer = { bubbles: true, pointerId: 72, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1,
    clientX: h.left + h.width / 2, clientY: h.top + h.height / 2 }
  const beforeScroll = writes.length
  scrollHandle.dispatchEvent(new PointerEvent('pointerdown', pointer))
  document.dispatchEvent(new PointerEvent('pointermove', { ...pointer, clientY: bounds.bottom - 1 }))
  for (let index = 0; index < 20; index++) await frame()
  check(scroll.scrollTop > 0 && writes.length === beforeScroll, 'El borde hace auto-scroll aunque el dedo se quede quieto, sin guardar durante el gesto')
  document.dispatchEvent(new PointerEvent('pointercancel', { ...pointer, buttons: 0 }))
  await until(() => !busy())
  scroll.style.maxHeight = ''

  render('separate', ['burger1', 'service1', 'burger2', 'service2'])
  await openInventory()
  await gesture('Mover Hamburguesa doble', 'Mover Hamburguesa clásica')
  check(persisted.join(',') === 'burger2,service1,burger1,service2', 'Ordenar productos no elimina ni mueve las posiciones de servicios ocultos')
  button('Servicios').click()
  await until(() => Boolean(label('Mover Entrega rápida')))
  await gesture('Mover Entrega normal', 'Mover Entrega rápida')
  check(persisted.join(',') === 'burger2,service2,burger1,service1', 'Ordenar servicios no pierde el orden de los productos')

  render('service.serviceWithCategories', ['service2', 'service1'])
  await openInventory()
  check(Boolean(label('Mover categoría Entrega')), 'Los servicios también admiten categorías')
  await gesture('Mover Entrega rápida', 'Mover Entrega normal')
  check(persisted.join(',') === 'service1,service2', 'Servicios guardan su orden independiente')
  render('product.productList', [], false)
  await openInventory()
  check(fixture.querySelector('[role="switch"][aria-checked="true"]') === null && writes.length === 0, 'Una selección vacía no vuelve a activar artículos automáticamente')
  render('product.productList', ['burger1'], true)
  await until(() => Boolean(button('Más')))
  button('Más').click()
  await until(() => Boolean(button('Configuración')))
  check(!button('Inventario'), 'Diseños de elemento único no ofrecen reordenamiento')
  render('')
  await until(() => Boolean(button('Más')))
  button('Más').click()
  await until(() => Boolean(button('Configuración')))
  check(!button('Inventario'), 'Sin un listado real no aparece Inventario aunque tenga artículos asignados')
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
})().catch((error: unknown) => {
  document.getElementById('results')!.textContent = `${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  document.getElementById('results')!.dataset.passed = 'false'
})
