import { createRoot } from 'react-dom/client'
import type { BusinessProfile } from '../../src/data/entities/BusinessProfile'
import type { Design } from '../../src/data/entities/Design'
import type { Item } from '../../src/data/entities/Item'
import type { TemplateDocument } from '../../src/data/entities/DesignTemplate'
import { BusinessMode } from '../../src/data/enums/BusinessMode'
import { parseTemplateDocument } from '../../src/helpers/templateDocument'
import { BasicEditor } from '../../src/ui/pages/BasicEditor/BasicEditor'
import { compactPrintDocument, compactPrintProducts } from '../fixtures/compactPrint.mjs'
import '../../src/index.css'

const initial = parseTemplateDocument(compactPrintDocument)
initial.brandOverrides = {
  ...initial.brandOverrides, colors: ['#ba6d65', '#ffffff', '#966c7c'],
  textColors: { title: '#ba6d65', subtitle: '#b04f76', body: '#ba6d65', price: '#ba6d65' },
}
initial.layers.push({ id: 'locked', type: 'group', x: 30, y: 120, width: 100, height: 50, locked: true, children: [
  { id: 'locked-child', type: 'text', x: 0, y: 0, fontSize: 20, text: 'No mover' },
] })
initial.layers.push({ id: 'vertical-line', type: 'line', x: 900, y: 50, width: 1, height: 160,
  points: [[0, 0], [0, 160]], stroke: '#ba6d65', strokeWidth: 1 })
const design: Design & { document: TemplateDocument } = {
  id: 'design', publicCode: '', name: 'Menú local', description: '', hasInventory: true, uniqueProductService: false,
  inventoryType: 'PRODUCTS', uniqueItemType: null, inventoryProductIds: [], businessId: 'business',
  categoryId: 'category', categoryName: 'Menú', categorySlug: 'menu', modality: 'BOTH', status: 'ACTIVE', templateId: null,
  document: initial, previewDocument: {
    version: 1, templateDocument: structuredClone(initial), document: structuredClone(initial), sampleData: {},
    configuration: { name: 'Menú local', description: '', categoryId: 'category', modality: 'BOTH', hasInventory: true,
      inventoryType: 'PRODUCTS', uniqueProductService: false, uniqueItemType: null },
  }, showPaymentMethods: false, thumbnailUrl: null, documentMiniatures: {},
  publishedAt: null, createdAt: '', updatedAt: '', stats: null,
}
const business: BusinessProfile = {
  id: 'business', name: 'Negocio local', activity: '', slogan: '', description: '', businessMode: BusinessMode.PHYSICAL,
  whatsapp: '', instagram: '', facebook: '', tiktok: '', phone: '', email: '', website: '', address: '', schedules: [],
  visualIdentity: { colors: [], logoUrl: null, typography: {} }, resources: [], availableFonts: [], registeredAt: '',
}
const products = compactPrintProducts as Item[]
const saved: TemplateDocument[] = []
const checks: string[] = []
const fixture = document.getElementById('fixture')!
const root = createRoot(fixture)
const render = (document = initial) => root.render(<BasicEditor key={saved.length} design={{ ...design, document }} business={business}
  products={products} inventoryItems={products} onSave={async (value) => { saved.push(structuredClone(value)) }}
  onSaveInventory={async () => {}} onSavePaymentMethodsVisibility={async () => {}} onSaveOrderRequests={async () => {}}
  onBack={() => {}} onPreview={() => {}} onExport={() => {}} />)
render()
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
const pause = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))
async function until(predicate: () => boolean) {
  const end = Date.now() + 5000
  while (!predicate()) { if (Date.now() > end) throw new Error('Timeout'); await frame() }
  await frame()
}
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
const button = (text: string) => [...fixture.querySelectorAll<HTMLButtonElement>('button')].find((entry) => entry.textContent?.trim() === text)!
const current = () => [...fixture.querySelectorAll<HTMLElement>('.be-artwork-mobile,.be-artwork-reference')].find((entry) => getComputedStyle(entry).display !== 'none')!
const layer = (id: string) => current().querySelector<SVGGElement>(`[data-source-id="${id}"]`)!
const close = () => fixture.querySelector<HTMLButtonElement>('[aria-label="Cerrar Posición"]')!.click()
function bounds(node: Element) {
  const rect = node.getBoundingClientRect()
  return [rect.x, rect.y, rect.width, rect.height]
}
function near(a: number[], b: number[], label: string) {
  if (!a.every((value, index) => Math.abs(value - b[index]) < 0.05)) throw new Error(`${label}: ${JSON.stringify({ actual: a, expected: b })}`)
  check(true, label)
}
async function selectLayer(id: string) {
  await gesture('background', 0, 0)
  await gesture(id, 0, 0)
}
async function gesture(id: string, dx: number, dy: number, cancel = false, hitTest = false) {
  const node = layer(id)
  const host = fixture.querySelector<HTMLElement>('.be-position-artwork')!
  // Synthetic PointerEvents have no platform pointer to capture. Stub only
  // capture, leaving real DOM matrices, SVG hit targets and React handlers intact.
  const captured = new Set<number>()
  host.setPointerCapture = (id) => { captured.add(id) }
  host.hasPointerCapture = (id) => captured.has(id)
  host.releasePointerCapture = (id) => { captured.delete(id) }
  const rect = node.getBoundingClientRect()
  const options = { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0,
    clientX: rect.left + (hitTest ? rect.width / 2 : 5), clientY: rect.top + (hitTest ? rect.height / 2 : 5) }
  const target = hitTest ? document.elementFromPoint(options.clientX, options.clientY) : node.querySelector('text,image,rect')
  if (!target) throw new Error('No hay un elemento para iniciar el arrastre')
  target.dispatchEvent(new PointerEvent('pointerdown', options))
  await frame()
  host.dispatchEvent(new PointerEvent('pointermove', { ...options, clientX: options.clientX + dx, clientY: options.clientY + dy }))
  await frame()
  const during = bounds(node)
  host.dispatchEvent(new PointerEvent(cancel ? 'pointercancel' : 'pointerup', { ...options, clientX: options.clientX + dx, clientY: options.clientY + dy }))
  await frame()
  delete (host as Partial<HTMLElement>).setPointerCapture
  delete (host as Partial<HTMLElement>).hasPointerCapture
  delete (host as Partial<HTMLElement>).releasePointerCapture
  return during
}
async function borderGesture(id: string, edge: 'top' | 'bottom' | 'left' | 'right', dx: number, dy: number, cancel = false) {
  const node = layer(id), host = fixture.querySelector<HTMLElement>('.be-position-artwork')!
  const rect = fixture.querySelector('.be-position-outline')!.getBoundingClientRect()
  const viewport = fixture.querySelector('.be-canvas-scroll')!.getBoundingClientRect()
  let x = edge === 'left' ? rect.left - 6 : edge === 'right' ? rect.right + 6 : rect.left + rect.width / 2
  const y = edge === 'top' ? rect.top - 6 : edge === 'bottom' ? rect.bottom + 6 : rect.top + Math.min(40, rect.height / 2)
  x = Math.min(viewport.right - 1, Math.max(viewport.left + 1, x))
  const target = document.elementFromPoint(x, y)
  check(target?.closest('[data-position-edge]')?.getAttribute('data-position-edge') === edge, `El borde ${edge} recibe el toque real, también cerca de la línea`)
  const captured = new Set<number>()
  host.setPointerCapture = (id) => { captured.add(id) }
  host.hasPointerCapture = (id) => captured.has(id)
  host.releasePointerCapture = (id) => { captured.delete(id) }
  try {
    const options = { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y }
    target!.dispatchEvent(new PointerEvent('pointerdown', options))
    await frame()
    host.dispatchEvent(new PointerEvent('pointermove', { ...options, clientX: x + dx, clientY: y + dy }))
    await frame()
    const during = bounds(node)
    host.dispatchEvent(new PointerEvent(cancel ? 'pointercancel' : 'pointerup', { ...options, clientX: x + dx, clientY: y + dy }))
    await frame()
    return during
  } finally {
    delete (host as Partial<HTMLElement>).setPointerCapture
    delete (host as Partial<HTMLElement>).hasPointerCapture
    delete (host as Partial<HTMLElement>).releasePointerCapture
  }
}
async function lineGesture(id: string, dx: number, dy: number, offset = 0, cancel = false) {
  const node = layer(id), host = fixture.querySelector<HTMLElement>('.be-position-artwork')!
  const stroke = node.querySelector('polyline:not([data-position-line-hit-area])')!
  const scroller = fixture.querySelector<HTMLElement>('.be-canvas-scroll')!
  const viewport = scroller.getBoundingClientRect(), original = stroke.getBoundingClientRect()
  scroller.scrollTop += original.top - viewport.top - viewport.height / 2
  await frame()
  const rect = stroke.getBoundingClientRect()
  const x = rect.left + rect.width / 2 + (rect.width < rect.height ? offset : 0)
  const y = rect.top + rect.height / 2 + (rect.width >= rect.height ? offset : 0)
  const target = document.elementFromPoint(x, y)
  check(target?.closest('[data-source-id]')?.getAttribute('data-source-id') === id, `El toque real a ${offset}px alcanza la línea ${id}`)
  const captured = new Set<number>()
  host.setPointerCapture = (id) => { captured.add(id) }
  host.hasPointerCapture = (id) => captured.has(id)
  host.releasePointerCapture = (id) => { captured.delete(id) }
  try {
    const before = bounds(node)
    const listBefore = bounds(layer('product-categories')), productBefore = bounds(layer('product-title'))
    const options = { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y }
    target!.dispatchEvent(new PointerEvent('pointerdown', options))
    await frame()
    host.dispatchEvent(new PointerEvent('pointermove', { ...options, clientX: x + dx, clientY: y + dy }))
    await frame()
    const during = bounds(node)
    host.dispatchEvent(new PointerEvent(cancel ? 'pointercancel' : 'pointerup', { ...options, clientX: x + dx, clientY: y + dy }))
    await frame()
    return { before, during, listBefore, productBefore }
  } finally {
    delete (host as Partial<HTMLElement>).setPointerCapture
    delete (host as Partial<HTMLElement>).hasPointerCapture
    delete (host as Partial<HTMLElement>).releasePointerCapture
  }
}
async function run() {
  await until(() => Boolean(button('Posición')))
  const artwork = current()
  const svg = artwork.querySelector('svg')!
  const html = svg.outerHTML
  const before = ['brand-logo', 'category-title', 'product-title', 'product-features', 'product-price'].map((id) => bounds(layer(id)))
  button('Posición').click()
  await until(() => Boolean(document.getElementById('basic-position-sheet')))
  check(current() === artwork && artwork.querySelector('svg') === svg && svg.outerHTML === html, 'Abrir Posición conserva exactamente el mismo SVG, no cambia de renderer')
  check(getComputedStyle(fixture.querySelector('.be-position-artwork')!).touchAction === 'none', 'El host HTML evita que un arrastre táctil se convierta en scroll y cancele el gesto')
  check(getComputedStyle(fixture.querySelector('#basic-position-sheet')!).touchAction !== 'none', 'Los controles de Posición no bloquean sus gestos nativos')
  check(!fixture.querySelector('#basic-position-sheet select') && !fixture.querySelector('#basic-position-sheet')!.textContent?.includes('Elemento a mover'), 'Posición no muestra el texto Elemento a mover ni un selector')
  for (const [index, id] of ['brand-logo', 'category-title', 'product-title', 'product-features', 'product-price'].entries()) {
    near(bounds(layer(id)), before[index], `${id}: tamaño y posición permanecen idénticos`)
  }
  await gesture('product-title', 0, 0)
  await pause(750)
  check(saved.length === 0, 'Abrir y seleccionar no autoguarda ni altera el documento')
  close()
  await frame()
  check(svg.outerHTML === html, 'Cerrar Posición tampoco altera la composición')
  button('Posición').click()
  await frame()
  const detailBefore = bounds(layer('product-features'))
  const priceBefore = bounds(layer('product-price'))
  await gesture('product-features', 14, 21, true)
  near(bounds(layer('product-features')), detailBefore, 'Cancelar un gesto revierte la previsualización')
  await gesture('locked-child', 14, 21)
  await pause(750)
  check(saved.length === 0, 'Capas bloqueadas y gestos cancelados no se guardan')
  const during = await gesture('product-features', 14, 21)
  near(during, [detailBefore[0] + 14, detailBefore[1] + 21, ...detailBefore.slice(2)], 'El arrastre sigue el dedo en píxeles reales')
  near(bounds(layer('product-features')), during, 'Soltar dentro de un flow conserva la posición, sin saltos')
  near(bounds(layer('product-price')), priceBefore, 'Mover características no cambia el precio ni su tamaño')
  close()
  await frame()
  near(bounds(layer('product-features')), during, 'Cerrar el panel conserva la posición arrastrada')
  await until(() => saved.length === 1)
  const stored = parseTemplateDocument(JSON.parse(JSON.stringify(saved[0])))
  check(JSON.stringify(stored.brandOverrides) === JSON.stringify(parseTemplateDocument(initial).brandOverrides), 'El guardado conserva logo, colores, imágenes y escalas de texto')
  render(stored)
  await frame()
  near(bounds(layer('product-features')), during, 'Guardar y volver a abrir reproduce la misma posición')
  button('Posición').click()
  await frame()
  button('Reestablecer').click()
  await frame()
  near(bounds(layer('product-features')), detailBefore, 'Restablecer elimina los desplazamientos y recupera la posición original')
  const menuBefore = bounds(layer('product-categories'))
  const menuDuring = await gesture('product-categories', -12, -18)
  near(menuDuring, [menuBefore[0] - 12, menuBefore[1] - 18, ...menuBefore.slice(2)], 'También se pueden mover contenedores completos')
  near(bounds(layer('product-categories')), menuDuring, 'El ajuste automático del encabezado no deshace un movimiento manual hacia arriba')
  const logoBefore = bounds(layer('brand-logo'))
  const inventoryBefore = bounds(layer('product-categories'))
  await selectLayer('brand-logo')
  const logoDown = await gesture('brand-logo', 0, 85)
  near(logoDown, [logoBefore[0], logoBefore[1] + 85, ...logoBefore.slice(2)], 'Seleccionar el logo directamente permite bajarlo libremente sobre el área del inventario')
  near(bounds(layer('brand-logo')), logoDown, 'Al soltar el logo debajo del encabezado no vuelve hacia arriba')
  near(bounds(layer('product-categories')), inventoryBefore, 'Bajar el logo no empuja ni recoloca automáticamente el menú')
  await selectLayer('product-categories')
  const titleBefore = bounds(layer('category-title'))
  const priceGroupBefore = bounds(layer('product-price'))
  const titleDuring = await gesture('category-title', 0, -65)
  near(titleDuring, [titleBefore[0], titleBefore[1] - 65, ...titleBefore.slice(2)], 'El inventario seleccionado se arrastra desde el título de una categoría')
  const inventoryUp = bounds(layer('product-categories'))
  near(inventoryUp, [inventoryBefore[0], inventoryBefore[1] - 65, ...inventoryBefore.slice(2)], 'Subir el contenedor completo mueve todo el menú, incluso sobre el encabezado')
  near(bounds(layer('product-price')), [priceGroupBefore[0], priceGroupBefore[1] - 65, ...priceGroupBefore.slice(2)], 'Los precios acompañan al contenedor sin cambiar las posiciones internas')
  near(bounds(layer('brand-logo')), logoDown, 'Subir todo el menú no modifica el logo')
  await selectLayer('brand-logo')
  const overlapBefore = bounds(layer('brand-logo'))
  const overlapDuring = await gesture('brand-logo', 0, 10, false, true)
  near(overlapDuring, [overlapBefore[0], overlapBefore[1] + 10, ...overlapBefore.slice(2)], 'El logo seleccionado sigue arrastrable aunque otra capa o un hit-area esté delante')
  const movedLogo = bounds(layer('brand-logo'))
  close()
  await until(() => JSON.stringify(saved.at(-1))?.includes('positionOffsetY') === true)
  await pause(750)
  render(parseTemplateDocument(JSON.parse(JSON.stringify(saved.at(-1)))))
  await frame()
  near(bounds(layer('brand-logo')), movedLogo, 'La posición libre del logo se conserva después de guardar y reabrir')
  near(bounds(layer('product-categories')), inventoryUp, 'La posición libre del contenedor se conserva después de guardar y reabrir')
  button('Posición').click()
  await frame()
  await selectLayer('brand-logo')
  const logoUpBefore = bounds(layer('brand-logo'))
  const logoUpDuring = await gesture('brand-logo', 0, -120)
  near(logoUpDuring, [logoUpBefore[0], logoUpBefore[1] - 120, ...logoUpBefore.slice(2)], 'El logo también puede volver a subir sin topes ni ajuste a cuadrícula')
  near(bounds(layer('brand-logo')), logoUpDuring, 'El movimiento ascendente del logo permanece al soltar')
  button('Reestablecer').click()
  await frame()
  await selectLayer('category-header')
  for (const edge of ['top', 'bottom', 'left', 'right'] as const) {
    const beforeBorder = bounds(layer('category-header'))
    const titleBeforeBorder = bounds(layer('category-title'))
    const productBeforeBorder = bounds(layer('product-title'))
    const borderDuring = await borderGesture('category-header', edge, 0, -10)
    near(borderDuring, [beforeBorder[0], beforeBorder[1] - 10, ...beforeBorder.slice(2)], `Arrastrar el borde ${edge} sube el contenedor seleccionado`)
    near(bounds(layer('category-header')), borderDuring, `Soltar el borde ${edge} mantiene la nueva posición`)
    near(bounds(layer('category-title')), [titleBeforeBorder[0], titleBeforeBorder[1] - 10, ...titleBeforeBorder.slice(2)], `El borde ${edge} mueve el título junto con su contenedor`)
    near(bounds(layer('product-title')), productBeforeBorder, `El borde ${edge} no mueve una capa interna o vecina por error`)
  }
  const beforeCancelBorder = bounds(layer('category-header'))
  await borderGesture('category-header', 'bottom', 0, -20, true)
  near(bounds(layer('category-header')), beforeCancelBorder, 'Cancelar un arrastre desde el marco recupera la posición anterior')
  await selectLayer('product-categories')
  const wholeBeforeBorder = bounds(layer('product-categories'))
  const titleBeforeWhole = bounds(layer('product-title'))
  const wholeDuring = await borderGesture('product-categories', 'left', 0, -18)
  near(bounds(layer('product-categories')), wholeDuring, 'El borde del inventario completo también se puede agarrar por fuera de la línea')
  near(bounds(layer('product-title')), [titleBeforeWhole[0], titleBeforeWhole[1] - 18, ...titleBeforeWhole.slice(2)], 'Agarrar el borde del inventario mueve todos los productos juntos')
  near(wholeDuring, [wholeBeforeBorder[0], wholeBeforeBorder[1] - 18, ...wholeBeforeBorder.slice(2)], 'El marco del inventario sigue el dedo sin saltos')
  const beforeKeyboard = bounds(layer('product-categories'))
  fixture.querySelector('[data-position-edge="left"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))
  await frame()
  near(bounds(layer('product-categories')), [beforeKeyboard[0], beforeKeyboard[1] - 1, ...beforeKeyboard.slice(2)], 'El marco permite ajuste accesible de un píxel con las flechas')
  close()
  await pause(750)
  render(parseTemplateDocument(JSON.parse(JSON.stringify(saved.at(-1)))))
  await frame()
  near(bounds(layer('product-categories')), [beforeKeyboard[0], beforeKeyboard[1] - 1, ...beforeKeyboard.slice(2)], 'Los movimientos desde el borde se conservan al guardar y reabrir')
  button('Posición').click()
  await frame()
  button('Reestablecer').click()
  await frame()
  await selectLayer('product-categories')
  const lineScroller = fixture.querySelector<HTMLElement>('.be-canvas-scroll')!
  const separator = layer('product-divider-line').getBoundingClientRect()
  lineScroller.scrollTop += separator.top - lineScroller.getBoundingClientRect().top - lineScroller.clientHeight / 2
  await frame()
  const listBeforeLine = bounds(layer('product-categories'))
  const productBeforeLine = bounds(layer('product-title'))
  const exactLine = await lineGesture('product-divider-line', 0, -10)
  near(bounds(layer('product-categories')), listBeforeLine, 'Tocar la línea no arrastra el inventario que estaba seleccionado')
  near(bounds(layer('product-title')), productBeforeLine, 'Mover el separador no mueve los productos')
  near(exactLine.during, [exactLine.before[0], exactLine.before[1] - 10, ...exactLine.before.slice(2)], 'El separador sigue el dedo, no el listado')
  near(bounds(layer('product-divider-line')), exactLine.during, 'La línea permanece en su posición al soltar')
  for (const offset of [-8, 8]) {
    await selectLayer('product-categories')
    const buffered = await lineGesture('product-divider-line', 4, -12, offset)
    near(bounds(layer('product-categories')), buffered.listBefore, `Tocar a ${offset}px del separador no selecciona el listado`)
    near(bounds(layer('product-title')), buffered.productBefore, `La zona táctil a ${offset}px no arrastra el texto`)
    near(buffered.during, [buffered.before[0] + 4, buffered.before[1] - 12, ...buffered.before.slice(2)], 'La zona táctil ampliada mueve solo la línea')
    near(bounds(layer('product-divider-line')), buffered.during, 'El separador no salta al soltar desde su zona táctil')
  }
  await selectLayer('product-categories')
  const cancelledLine = await lineGesture('product-divider-line', 0, -20, 8, true)
  near(bounds(layer('product-divider-line')), cancelledLine.before, 'Cancelar el separador restaura su posición')
  near(bounds(layer('product-categories')), cancelledLine.listBefore, 'Cancelar el separador no altera el inventario')
  const lineTop = layer('product-divider-line').getBoundingClientRect().top + lineScroller.scrollTop
  const listTop = layer('product-categories').getBoundingClientRect().top + lineScroller.scrollTop
  close()
  await pause(750)
  render(parseTemplateDocument(JSON.parse(JSON.stringify(saved.at(-1)))))
  await frame()
  near([layer('product-divider-line').getBoundingClientRect().top], [lineTop], 'La posición del separador se conserva al guardar y reabrir')
  near([layer('product-categories').getBoundingClientRect().top], [listTop], 'Guardar el separador no cambia la posición del listado')
  button('Posición').click()
  await frame()
  await gesture('background', 0, 0)
  const vertical = await lineGesture('vertical-line', -10, 0, 8)
  near(bounds(layer('vertical-line')), vertical.during, 'Una línea vertical de ancho geométrico cero también se mueve y se selecciona')
  near(vertical.during, [vertical.before[0] - 10, vertical.before[1], ...vertical.before.slice(2)], 'La línea vertical sigue el dedo')
  check(!fixture.querySelector<HTMLElement>('.be-position-outline')!.hidden, 'Las líneas verticales conservan su marco y controles accesibles')
  button('Reestablecer').click()
  await frame()
  lineScroller.scrollTop = 0
  close()
  await frame()
  fixture.style.width = '820px'
  await frame()
  const desktop = current().querySelector('svg')!
  const desktopHtml = desktop.outerHTML
  button('Posición').click()
  await frame()
  check(current().querySelector('svg') === desktop && desktop.outerHTML === desktopHtml, 'En escritorio Posición también conserva el mismo SVG y escala')
  const desktopBefore = bounds(layer('brand-logo'))
  const desktopDuring = await gesture('brand-logo', 20, 10)
  near(desktopDuring, [desktopBefore[0] + 20, desktopBefore[1] + 10, ...desktopBefore.slice(2)], 'El logo ampliado se arrastra sin alterar su escala ni su anclaje')
  near(bounds(layer('brand-logo')), desktopDuring, 'Al soltar el logo mantiene la posición exacta')
  await selectLayer('product-categories')
  const desktopLine = await lineGesture('product-divider-line', 0, -10, 8)
  near(bounds(layer('product-categories')), desktopLine.listBefore, 'En escritorio el separador tampoco arrastra el listado seleccionado')
  near(bounds(layer('product-title')), desktopLine.productBefore, 'En escritorio los productos permanecen inmóviles al mover el separador')
  near(bounds(layer('product-divider-line')), [desktopLine.before[0], desktopLine.before[1] - 10, ...desktopLine.before.slice(2)], 'La línea mantiene su zona táctil en píxeles de pantalla también en escritorio')
  close()
  await frame()
  check(!fixture.querySelector('canvas'), 'El editor básico no monta el lienzo alternativo de AdminEditor')
  const results = document.getElementById('results')!
  results.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  results.dataset.passed = 'true'
}
if (!new URLSearchParams(location.search).has('manual')) void run().catch((error: unknown) => {
  const results = document.getElementById('results')!
  results.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  results.dataset.passed = 'false'
})
