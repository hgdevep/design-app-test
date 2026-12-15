import { createRoot } from 'react-dom/client'
import type { Design } from '../../src/data/entities/Design'
import type { BusinessProfile } from '../../src/data/entities/BusinessProfile'
import type { DesignCategorySetting } from '../../src/data/entities/DesignCategorySetting'
import type { TemplateDocument } from '../../src/data/entities/DesignTemplate'
import { BasicEditor } from '../../src/ui/pages/BasicEditor/BasicEditor'
import '../../src/index.css'

const svg = (fill: string) => `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><circle cx="40" cy="40" r="30" fill="${fill}"/></svg>`)}`
const doc: TemplateDocument = {
  version: 1, width: 400, height: 300, background: '#FFFFFF',
  layers: [
    { id: 'background', type: 'rect', x: 0, y: 0, width: 400, height: 300, fill: '#111' },
    { id: 'white', name: 'Imagen blanca', type: 'image', x: 20, y: 20, width: 60, height: 60, src: svg('#fff') },
    { id: 'black', name: 'Imagen negra', type: 'image', x: 90, y: 20, width: 60, height: 60, src: svg('#000') },
    { id: 'color', name: 'Imagen a color', type: 'image', x: 160, y: 20, width: 60, height: 60, src: svg('#9361E8') },
    { id: 'tinted', name: 'SVG teñido blanco', type: 'image', x: 230, y: 20, width: 60, height: 60, src: svg('#000'), tint: '#ffffff' },
    { id: 'qr', type: 'qrCode', x: 150, y: 110, width: 100, height: 100, src: '{{design.qrCode}}', qrBackgroundColor: '#ffffff' },
  ],
}
const design = {
  id: 'table-tent', businessId: 'business', categoryId: 'tents', categoryName: 'Habladores',
  categorySlug: 'habladores', name: 'Hablador', description: '', publicCode: 'physical',
  document: doc, previewDocument: null, documentMiniatures: {}, hasInventory: false,
  uniqueProductService: false, inventoryProductIds: [], modality: 'PHYSICAL', status: 'ACTIVE',
  qrCode: { targetId: 'menu', lockedByKit: true, kitId: 'kit', target: {
    id: 'menu', name: 'Menú del negocio', modality: 'BOTH', status: 'ACTIVE', publicCode: 'menu',
  } },
} as Design & { document: TemplateDocument }
const linked = { ...design, id: 'menu', name: 'Menú del negocio', modality: 'BOTH', categoryName: 'Menús', description: 'Diseño digital vinculado a este kit.', qrCode: null } as Design
const business = {
  id: 'business', name: 'Negocio de prueba', availableFonts: [], resources: [],
  visualIdentity: { colors: [], logoUrl: null, typography: { titleFontId: null, subtitleFontId: null, bodyFontId: null } },
} as unknown as BusinessProfile
const root = createRoot(document.getElementById('fixture')!)
const checks: string[] = []
let categoryReads = 0, linkedReads = 0, shouldFail = false
let current = design
function render(value = design) {
  current = value
  root.render(<BasicEditor key={value.categoryId} design={value} business={business} products={[]} inventoryItems={[]}
    onSave={async () => {}} onSaveInventory={async () => {}} onSavePaymentMethodsVisibility={async () => {}}
    onSaveOrderRequests={async () => {}} onBack={() => {}} onPreview={() => {}} onExport={() => {}}
    loadSettings={async () => {
      categoryReads++
      if (shouldFail) { shouldFail = false; throw new Error('Error de consulta simulado') }
      return current.categoryId === 'menus' ? ['PAYMENT_METHODS', 'ORDER_REQUESTS', 'EXCHANGE_RATE'] as DesignCategorySetting[] : []
    }}
    loadQrTargets={async () => []} onSaveQrTarget={async () => {}}
    loadQrTargetDesign={async (id) => {
      linkedReads++
      if (id !== 'menu') throw new Error('Wrong target')
      await new Promise((resolve) => window.setTimeout(resolve, 150))
      return linked
    }} />)
}
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.trim() === text)
async function until(check: () => boolean) {
  const deadline = Date.now() + 6000
  while (!check()) { if (Date.now() > deadline) throw new Error('Timeout'); await frame() }
  await frame()
}
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
async function run() {
  render()
  await until(() => Boolean(button('Posición')))
  check(categoryReads === 0, 'Configuraciones no se consultan antes de abrir el panel')
  check(getComputedStyle(document.querySelector('.be-canvas-scroll')!).backgroundColor === 'rgb(17, 17, 17)', 'El espacio bajo un lienzo corto sigue el fondo #111, no el blanco del documento')
  check(getComputedStyle(document.body).backgroundColor === 'rgb(17, 17, 17)', 'Body usa el fondo del diseño')
  check(getComputedStyle(document.querySelector('.be-toolbar')!).backgroundColor === 'rgb(255, 255, 255)', 'La barra de herramientas conserva fondo paper independiente del lienzo')
  button('Posición')!.click()
  await until(() => Boolean(document.querySelector('.be-position-active')))
  check(true, 'Un hablador sin inventario ofrece Posición y permite seleccionar el lienzo')
  document.querySelector<HTMLButtonElement>('button[aria-label="Cerrar Posición"]')!.click()
  button('Más')!.click()
  await until(() => Boolean(button('Configuración')))
  check(!button('Vista previa'), 'Los diseños exclusivamente físicos no ofrecen Vista previa')
  check(Boolean(button('Vinculación QR')), 'El menú usa el nombre Vinculación QR')
  button('Configuración')!.click()
  await until(() => document.body.textContent!.includes('Este diseño no tiene configuraciones'))
  check(categoryReads === 1 && !document.querySelector('[role=switch]'), 'Categoría sin filas muestra el mensaje vacío sin switches')
  document.querySelector<HTMLButtonElement>('button[aria-label="Cerrar Configuración"]')!.click()
  button('Textos')!.click()
  await until(() => Boolean(button('Colores')))
  button('Colores')!.click()
  await until(() => document.querySelector('#basic-text-title')?.textContent === 'Colores')
  check(!document.querySelector('#basic-text-sheet')!.textContent!.includes('Adicionales') && !document.querySelector('#basic-text-sheet')!.textContent!.includes('Precio'),
    'Un diseño sin tags de precio no muestra Precio ni la sección Adicionales')
  document.querySelector<HTMLButtonElement>('button[aria-label="Cerrar Textos"]')!.click()
  button('Imágenes')!.click()
  await until(() => document.querySelectorAll('[data-image-tone=light]').length === 2)
  check(Boolean(button('Imagen blancaImagen estática · SVG')?.querySelector('.bg-ink')), 'Imagen blanca usa fondo negro en la lista')
  check(Boolean(button('Imagen negraImagen estática · SVG')?.querySelector('[data-image-tone=dark].bg-paper')), 'Imagen negra usa fondo blanco')
  check(Boolean(button('Imagen a colorImagen estática · SVG')?.querySelector('[data-image-tone=mixed].bg-neutral')), 'Imagen a color conserva fondo neutral')
  check(Boolean(button('SVG teñido blancoImagen estática · SVG')?.querySelector('[data-image-tone=light].bg-ink')), 'El contraste usa el tinte efectivo del SVG')
  button('Imagen blancaImagen estática · SVG')!.click()
  await until(() => Boolean(document.querySelector('.be-brand-slide-in [data-image-tone=light].bg-ink')))
  check(true, 'El detalle de imagen también usa fondo negro para assets blancos')
  document.querySelector<HTMLButtonElement>('button[aria-label="Cerrar Imágenes"]')!.click()
  button('Más')!.click()
  await until(() => Boolean(button('Vinculación QR')))
  button('Vinculación QR')!.click()
  await until(() => Boolean(document.querySelector('[role=status][aria-label="Cargando diseño vinculado"]')))
  check(!document.querySelector('[role=status]')?.textContent?.trim(), 'La carga del diseño vinculado usa skeletons sin texto visible')
  await until(() => Boolean(document.querySelector('iframe[title="Vista previa de Menú del negocio"]')))
  check(linkedReads === 1 && !button('Ver detalle del diseño'), 'El destino QR muestra preview y categoría sin botón de detalle ni cargar inventario')
  const qrMenu = document.querySelector<HTMLElement>('.be-qr-target-menu')!
  check(qrMenu.getBoundingClientRect().height <= window.innerHeight * 0.85 + 1, 'Vinculación QR puede crecer hasta 85dvh sin ocupar toda la pantalla')
  check(!document.body.textContent!.includes('Vinculado al diseño digital de este kit. No se puede cambiar desde el negocio.') && !document.body.textContent!.includes('Cambiar el destino genera otro QR.'), 'No se muestran los textos de bloqueo ni de cambio del destino')
   check(!document.body.textContent!.includes('Destino obligatorio de este kit.') && Boolean(document.querySelector('input[type=search]')), 'Un QR de kit ofrece selector para cambiar su destino inicial')
  document.querySelector<HTMLButtonElement>('button[aria-label="Volver"]')!.click()
  await until(() => Boolean(button('Configuración')))
  check(!document.querySelector('.be-qr-target-menu'), 'Volver desde Vinculación QR regresa a Más opciones')
  render({ ...design, categoryId: 'menus', modality: 'BOTH' })
  await until(() => Boolean(button('Más')))
  button('Más')!.click()
  await until(() => Boolean(button('Configuración')))
  check(Boolean(button('Vista previa')), 'Un diseño digital sí conserva Vista previa')
  shouldFail = true
  button('Configuración')!.click()
  await until(() => Boolean(button('Reintentar')))
  check(!document.body.textContent!.includes('Este diseño no tiene configuraciones'), 'Un error de GET no se confunde con categoría sin opciones')
  button('Reintentar')!.click()
  await until(() => document.querySelectorAll('[role=switch]').length === 3)
  check(true, 'Menús obtiene las tres configuraciones desde el cargador de categoría')
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  const result = document.getElementById('results')!
  result.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  result.dataset.passed = 'false'
})
