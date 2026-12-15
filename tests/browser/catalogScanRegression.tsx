import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { ScannedCatalog, ScannedCatalogItem } from '../../src/data/entities/ScannedCatalog'
import { InventoryAddFlow } from '../../src/ui/pages/InventoryPage/InventoryAddFlow'
import { ScannedInventoryReview } from '../../src/ui/pages/InventoryPage/ScannedInventoryReview'
import '../../src/index.css'

const catalog: ScannedCatalog = {
  warnings: ['Revisa la información antes de agregarla.'],
  items: [
    { id: 'combo', tipo: 'PRODUCT', name: 'Combo hamburguesa', categoria: 'Combos', price: 8.5, currency: 'USD',
      match: { action: 'CREATE', existingItemId: null, existingCategoryId: null, existingPrice: null, existingCurrency: null },
      characteristics: [{ id: 'feature', text: 'Pan artesanal, papas y refresco' }],
      sourceDescription: 'Pan artesanal, papas y refresco', evidence: 'Combo hamburguesa', priceEvidence: 'Ref. 8,50', reviewNotes: [] },
    { id: 'masaje', tipo: 'SERVICE', name: 'Masaje relajante', categoria: null, price: null, currency: null,
      match: { action: 'UPDATE', existingItemId: '01a27bda-ad7e-7831-bf3f-ec27e89d252e', existingCategoryId: null, existingPrice: 12, existingCurrency: 'USD' },
      characteristics: [], sourceDescription: null, evidence: 'Masaje relajante', priceEvidence: null, reviewNotes: ['Completa la categoría.', 'Confirma la moneda.'] },
  ],
}
const root = createRoot(document.getElementById('fixture')!)
const preview = new URLSearchParams(location.search).get('preview')
const checks: string[] = []
const imports: ScannedCatalogItem[][] = []
const streams: MediaStream[] = []
let cameraDenied = true
let scanCalls = 0
let finishScan: ((result: ScannedCatalog) => void) | undefined
let failScan: ((error: Error) => void) | undefined
let finishImport: (() => void) | undefined
let failImport: ((error: Error) => void) | undefined
let exits = 0
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))
async function until(predicate: () => boolean) {
  const deadline = Date.now() + 10000
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('Timeout: ' + document.getElementById('fixture')?.textContent)
    await wait(20)
  }
}
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
const fixture = () => document.getElementById('fixture')!
const button = (text: string) => [...fixture().querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.trim().startsWith(text))
const ariaButton = (label: string) => fixture().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
const hasText = (text: string) => Boolean(fixture().textContent?.includes(text))

function renderFlow() {
  root.render(<StrictMode><InventoryAddFlow categories={[]} onBack={() => { exits++ }} onSave={async () => { throw new Error('No se debe guardar manualmente en esta prueba') }}
    onScan={async (file) => {
      check(file.type === 'image/jpeg' && file.size > 0 && file.size <= 4 * 1024 * 1024, 'La cámara produce un JPEG válido de hasta 4 MiB')
      scanCalls++
      return new Promise<ScannedCatalog>((resolve, reject) => { finishScan = resolve; failScan = reject })
    }}
    onImport={async (items) => {
      imports.push(structuredClone(items))
      return new Promise<void>((resolve, reject) => { finishImport = resolve; failImport = reject })
    }}
  /></StrictMode>)
}

async function run() {
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
    getUserMedia: async () => {
      if (cameraDenied) throw new DOMException('Denied', 'NotAllowedError')
      const canvas = document.createElement('canvas')
      canvas.width = 1280; canvas.height = 960
      const context = canvas.getContext('2d')!
      context.fillStyle = 'white'; context.fillRect(0, 0, 1280, 960)
      context.fillStyle = 'black'; context.font = '48px sans-serif'
      context.fillText('Catálogo de prueba — Ref. 8,50', 80, 120)
      const stream = canvas.captureStream(5)
      streams.push(stream)
      return stream
    },
  } })
  renderFlow()
  await until(() => hasText('¿Cómo deseas agregar?'))
  check(Boolean(button('Escanear inventario')) && Boolean(button('Agregar de cero')), 'El alta empieza preguntando cómo agregar')
  button('Agregar de cero')!.click()
  await until(() => hasText('¿Qué quieres agregar?'))
  button('Servicio')!.click()
  await until(() => hasText('Cuéntanos sobre tu servicio'))
  check(true, 'Agregar de cero conserva el selector Producto/Servicio y el formulario')
  ariaButton('Volver')!.click()
  await until(() => hasText('¿Qué quieres agregar?'))
  ariaButton('Volver')!.click()
  await until(() => hasText('¿Cómo deseas agregar?'))
  button('Escanear inventario')!.click()
  await until(() => hasText('No se pudo acceder a la cámara'))
  check(Boolean(button('Reintentar cámara')), 'Un permiso denegado permite reintentar sin salir')
  cameraDenied = false
  button('Reintentar cámara')!.click()
  await until(() => Boolean(ariaButton('Tomar foto')) && !ariaButton('Tomar foto')!.disabled)
  const video = fixture().querySelector('video')!
  check(Math.abs(video.getBoundingClientRect().height - innerHeight) < 2, 'La cámara ocupa toda la pantalla')
  ariaButton('Tomar foto')!.click()
  await until(() => hasText('Escaneando inventario') && scanCalls === 1)
  ariaButton('Tomar foto')!.click()
  check(scanCalls === 1 && ariaButton('Volver')!.disabled, 'El escaneo bloquea doble captura y salida')
  failScan!(new Error('Simulated scan failure'))
  await until(() => hasText('No hemos podido escanear tu inventario. Vuelve a intentarlo'))
  check(video.srcObject !== null && !streams.at(-1)!.getVideoTracks()[0].readyState.includes('ended'), 'Un error de escaneo conserva la cámara para otra foto')
  ariaButton('Volver a tomar foto')!.click()
  await until(() => scanCalls === 2)
  finishScan!(structuredClone(catalog))
  await until(() => hasText('Confirma tu inventario'))
  check(streams.every((stream) => stream.getTracks().every((track) => track.readyState === 'ended')), 'Al pasar a revisión se detienen todos los tracks, también en StrictMode')
  const switches = [...fixture().querySelectorAll<HTMLButtonElement>('[role="switch"]')]
  check(switches.length === 2 && switches.every((node) => node.getAttribute('aria-checked') === 'true'), 'Todos los elementos empiezan con el switch activado')
  check(hasText('Nuevo') && hasText('Se actualizará') && hasText('1 nuevo · 1 para actualizar'), 'La revisión distingue CREATE de UPDATE y resume las acciones')
  check(!button('Agregar inventario')!.disabled, 'Agregar inventario permanece activo aunque el escaneo requiera revisión')
  switches[0].click()
  await until(() => hasText('1 de 2 seleccionados'))
  switches[1].click()
  await until(() => hasText('0 de 2 seleccionados'))
  check(!button('Agregar inventario')!.disabled && imports.length === 0, 'Sin elementos seleccionados el botón permanece activo sin guardar')
  button('Agregar inventario')!.click()
  await wait(40)
  check(imports.length === 0, 'Pulsar sin elementos no guarda inventario')
  switches[0].click()
  await until(() => hasText('1 de 2 seleccionados'))
  switches[1].click()
  await until(() => hasText('2 de 2 seleccionados'))
  const serviceRow = switches[1].closest('article')!
  serviceRow.querySelector('summary')!.click()
  await until(() => serviceRow.querySelector('details')?.open === true)
  check(serviceRow.textContent?.includes('Precio actual: 12 USD'), 'El duplicado muestra su precio anterior y explica que se actualizará')
  const inputs = serviceRow.querySelectorAll<HTMLInputElement>('input')
  const category = inputs[1]
  const setInput = (input: HTMLInputElement, value: string) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  category.focus()
  setInput(category, 'Bienestar')
  await until(() => category.value === 'Bienestar')
  check(document.activeElement === category && category.isConnected, 'Editar categoría conserva el campo y su foco')
  const currency = serviceRow.querySelectorAll<HTMLSelectElement>('select')[1]
  currency.value = 'VES'
  currency.dispatchEvent(new Event('change', { bubbles: true }))
  await until(() => !button('Agregar inventario')!.disabled)
  check(button('Agregar inventario')!.getBoundingClientRect().bottom <= innerHeight + 1, 'La acción de agregar permanece dentro del viewport incluso con detalles abiertos')
  check(!serviceRow.textContent?.includes('$0'), 'Un precio no detectado no se convierte en cero')
  switches[0].click()
  await until(() => hasText('1 de 2 seleccionados'))
  button('Agregar inventario')!.click()
  await until(() => imports.length === 1 && hasText('Agregando inventario'))
  button('Agregar inventario')!.click()
  check(imports.length === 1 && imports[0].length === 1 && imports[0][0].id === 'masaje' && imports[0][0].match.action === 'UPDATE' && imports[0][0].match.existingItemId === '01a27bda-ad7e-7831-bf3f-ec27e89d252e' && imports[0][0].price === null && imports[0][0].currency === 'VES', 'Solo se guardan los activados conservando la acción UPDATE y el ID existente')
  failImport!(new Error('Simulated save failure'))
  await until(() => hasText('No pudimos completar el guardado'))
  check(switches.every((node) => node.disabled) && category.matches(':disabled'), 'Después de un guardado parcial se congela la selección para reintentar sin duplicados')
  button('Reintentar agregar inventario')!.click()
  await until(() => imports.length === 2)
  check(JSON.stringify(imports[0]) === JSON.stringify(imports[1]), 'Reintentar conserva exactamente los IDs y datos originales')
  finishImport!()
  await until(() => hasText('¡Inventario actualizado!'))
  check(hasText('1 elemento actualizado') && !hasText('1 elemento creado'), 'El éxito de UPDATE no informa una creación duplicada')
  check(Boolean(button('Agregar más inventario')) && Boolean(button('Ir a productos y servicios')), 'Éxito reutiliza la pantalla existente y ofrece ambas acciones')
  button('Ir a productos y servicios')!.click()
  check(exits === 1, 'Ir a productos y servicios navega al inventario')
  button('Agregar más inventario')!.click()
  await until(() => hasText('¿Cómo deseas agregar?'))
  button('Escanear inventario')!.click()
  await until(() => Boolean(ariaButton('Tomar foto')) && !ariaButton('Tomar foto')!.disabled)
  ariaButton('Volver')!.click()
  await until(() => hasText('¿Cómo deseas agregar?'))
  check(streams.every((stream) => stream.getTracks().every((track) => track.readyState === 'ended')), 'Salir de la cámara siempre libera los recursos')

  // Isolated read-only preview for visual inspection, never real Supabase calls.
  root.render(<ScannedInventoryReview catalog={catalog} onBack={() => {}} onExit={() => {}} onImport={async () => {}} onDone={() => {}} />)
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
}
if (preview === 'review') {
  root.render(<ScannedInventoryReview catalog={catalog} onBack={() => {}} onExit={() => {}} onImport={async () => {}} onDone={() => {}} />)
} else if (preview === 'choice') {
  renderFlow()
} else {
  void run().catch((error: unknown) => {
    streams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()))
    const result = document.getElementById('results')!
    result.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
    result.dataset.passed = 'false'
  })
}
