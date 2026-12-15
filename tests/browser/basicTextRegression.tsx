import { createRoot } from 'react-dom/client'
import type { BusinessProfile } from '../../src/data/entities/BusinessProfile'
import type { Design } from '../../src/data/entities/Design'
import type { TemplateData, TemplateDocument } from '../../src/data/entities/DesignTemplate'
import type { BusinessFont } from '../../src/data/entities/BusinessFont'
import { BusinessMode } from '../../src/data/enums/BusinessMode'
import { parseTemplateDocument } from '../../src/helpers/templateDocument'
import { BasicEditor } from '../../src/ui/pages/BasicEditor/BasicEditor'
import '../../src/index.css'

const roles = ['title', 'subtitle', 'body'] as const
const labels = ['títulos', 'subtítulos', 'textos']
const fonts: BusinessFont[] = [
  { id: 'inter', name: 'Inter', cssFamily: 'Inter', providerKey: 'Inter', provider: 'STORAGE',
    variants: [[400, 'normal'], [500, 'normal'], [700, 'normal']].map(([weight, style]) => ({ id: `inter-${weight}`, weight: Number(weight), style: style as 'normal', format: null, storagePath: null })) },
  { id: 'anton', name: 'Anton', cssFamily: 'Anton', providerKey: 'Anton', provider: 'STORAGE',
    variants: [{ id: 'anton-400', weight: 400, style: 'normal', format: null, storagePath: null }] },
  { id: 'barlow', name: 'Barlow', cssFamily: 'Barlow', providerKey: 'Barlow', provider: 'STORAGE',
    variants: [{ id: 'barlow-300', weight: 300, style: 'normal', format: null, storagePath: null },
      { id: 'barlow-600-italic', weight: 600, style: 'italic', format: null, storagePath: null },
      { id: 'barlow-900', weight: 900, style: 'normal', format: null, storagePath: null }] },
]
const requests: { search: string; page: number }[] = []
const loadFonts = async (search: string, page: number) => {
  requests.push({ search, page })
  const filtered = fonts.filter((font) => font.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()))
  return { items: filtered.slice(page * 2, page * 2 + 2), hasMore: filtered.length > page * 2 + 2 }
}
const initial: TemplateDocument = {
  version: 1, width: 1080, height: 1528, background: '#FFFFFF',
  brandOverrides: { colors: ['#123456'], textScales: { body: 1.1 } },
  layers: roles.map((role, index) => ({
    id: role, type: 'text', x: 30, y: 80 + index * 200, width: 900, height: 'auto',
    text: `Ejemplo ${role}\nSegunda línea`, fontSize: 40, fontRole: role,
    fontFamily: `{{brand.${role}Font}}`,
    fontStyle: index === 1 ? '700 italic' : '400', lineHeight: 1.2 + index * 0.1,
  })),
}
const design: Design & { document: TemplateDocument } = {
  id: 'local-design', publicCode: '', name: 'Prueba de textos', description: '', hasInventory: false,
  uniqueProductService: false, inventoryType: null, uniqueItemType: null, inventoryProductIds: [], businessId: 'local-business',
  categoryId: 'category', categoryName: 'Menú', categorySlug: 'menu', modality: 'BOTH', status: 'ACTIVE', templateId: null,
  document: initial, previewDocument: null, showPaymentMethods: false, thumbnailUrl: null, documentMiniatures: {},
  publishedAt: null, createdAt: '', updatedAt: '', stats: null,
}
const business: BusinessProfile = {
  id: 'local-business', name: 'Prueba local', activity: '', slogan: '', description: '', businessMode: BusinessMode.PHYSICAL,
  whatsapp: '', instagram: '', facebook: '', tiktok: '', phone: '', email: '', website: '', address: '', schedules: [],
  visualIdentity: { colors: [], logoUrl: null, typography: { titleFontId: 'inter', subtitleFontId: 'inter', bodyFontId: 'inter' } }, resources: [], availableFonts: [fonts[0]], registeredAt: '',
}
const saved: TemplateDocument[] = []
let savedFonts: BusinessFont[] = []
const checks: string[] = []
const fixture = document.getElementById('fixture')!
const root = createRoot(fixture)
let generation = 0
function render(document = initial, sampleData?: TemplateData) {
  root.render(<BasicEditor key={generation++} design={{ ...design, document, fonts: savedFonts, previewDocument: sampleData ? {
    version: 1, templateDocument: document, document, sampleData,
    configuration: { name: design.name, description: '', categoryId: design.categoryId, modality: 'BOTH', hasInventory: false, uniqueProductService: false, inventoryType: null, uniqueItemType: null },
  } : null }} business={business} products={[]} inventoryItems={[]} loadFonts={loadFonts}
    onSave={async (value, resolvedFonts) => { saved.push(parseTemplateDocument(JSON.parse(JSON.stringify(value)))); savedFonts = resolvedFonts ?? [] }}
    onSaveInventory={async () => {}} onSavePaymentMethodsVisibility={async () => {}} onSaveOrderRequests={async () => {}}
    onBack={() => {}} onPreview={() => {}} onExport={() => {}} />)
}
render()
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function until(predicate: () => boolean) {
  const end = Date.now() + 5000
  while (!predicate()) { if (Date.now() > end) throw new Error('Timeout'); await frame() }
  await frame()
}
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((entry) => entry.textContent?.trim() === text)!
const byLabel = <T extends HTMLElement>(label: string) => document.querySelector<T>(`[aria-label="${label}"]`)!
const text = (role: string, variant = 'reference') => fixture.querySelector<SVGTextElement>(`.be-artwork-${variant} [data-source-id="${role}"] text`)!
const back = () => byLabel<HTMLButtonElement>('Volver a Textos').click()
function search(value: string) {
  const input = byLabel<HTMLInputElement>('Buscar fuente')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
async function run() {
  await until(() => Boolean(button('Textos')))
  button('Textos').click()
  await until(() => Boolean(button('Interlineado')))
  const menu = [...fixture.querySelectorAll('#basic-text-sheet .be-brand-content button')].map((node) => node.textContent?.trim())
  check(menu.join('|') === 'Editar textos|Tipografías|Tamaños|Interlineado|Colores', 'Editar textos aparece primero; Interlineado debajo de Tamaños')
  check(button('Tipografías').querySelector('svg')?.innerHTML !== button('Interlineado').querySelector('svg')?.innerHTML, 'Interlineado usa un icono propio, diferente de Tipografías')
  check(saved.length === 0, 'Abrir Textos no escribe cambios')
  button('Editar textos').click()
  await until(() => fixture.textContent?.includes('Esta plantilla no tiene textos editables.') === true)
  check(saved.length === 0, 'Sin bindings muestra estado vacío y no escribe cambios')
  back()
  await frame()
  button('Tipografías').click()
  await until(() => Boolean(byLabel('Fuente para títulos')))
  check(!fixture.querySelector('select') && !fixture.textContent?.includes('Grosor'), 'Tipografías muestra filas y Variante, sin selects ni Grosor')
  for (const [index, role] of roles.entries()) {
    byLabel<HTMLButtonElement>(`Variante para ${labels[index]}`).click()
    await until(() => Boolean(byLabel('Variantes disponibles')))
    check(byLabel('Variantes disponibles').querySelectorAll('button').length === 4, `${role}: solo variantes del catálogo de Inter y opción original`)
    byLabel<HTMLButtonElement>(['Negrita · 700', 'Media · 500', 'Regular · 400'][index]).click()
    await until(() => text(role).getAttribute('font-weight') === String([700, 500, 400][index]))
    check(text(role, 'mobile').getAttribute('font-weight') === String([700, 500, 400][index]), `${role}: variante en arte móvil y referencia`)
  }
  check(text('subtitle').getAttribute('font-style') === 'normal', 'La variante regular reemplaza también el estilo cursiva de la plantilla')
  check(text('body').getAttribute('font-size') === '44', 'La variante no altera el tamaño personalizado')
  const scroller = byLabel('Variante para textos').closest('.be-brand-content')!
  check(getComputedStyle(scroller).overflowY === 'auto', 'Tipografías permite scroll independiente')
  byLabel<HTMLButtonElement>('Fuente para títulos').click()
  await until(() => Boolean(byLabel('Buscar fuente')) && Boolean(byLabel('Anton')))
  check(byLabel('Inter').getAttribute('aria-pressed') === 'true', 'Sheet de fuentes muestra la selección actual')
  button('Cargar más fuentes').click()
  await until(() => Boolean(byLabel('Barlow')))
  check(requests.some((request) => request.page === 1), 'Catálogo de fuentes permite paginación')
  search('inexistente')
  await until(() => document.body.textContent?.includes('No encontramos esa fuente.') === true)
  check(true, 'Buscador muestra resultado vacío')
  search('Barlow')
  await until(() => Boolean(byLabel('Barlow')) && !byLabel('Anton'))
  check(requests.some((request) => request.search === 'Barlow'), 'El buscador consulta el catálogo por nombre')
  byLabel<HTMLButtonElement>('Barlow').click()
  await until(() => text('title').getAttribute('font-family') === 'Barlow')
  byLabel<HTMLButtonElement>('Variante para títulos').click()
  await until(() => Boolean(byLabel('Seminegrita cursiva · 600')))
  check(!byLabel('Negrita · 700'), 'Cambiar fuente actualiza variantes sin inventar grosores no disponibles')
  byLabel<HTMLButtonElement>('Seminegrita cursiva · 600').click()
  await until(() => text('title').getAttribute('font-weight') === '600')
  check(text('title').getAttribute('font-style') === 'italic', 'Selección de variante real aplica peso y estilo')
  back()
  await until(() => Boolean(button('Interlineado')))
  button('Interlineado').click()
  await until(() => Boolean(byLabel('Interlineado de textos')))
  for (const [index, role] of roles.entries()) {
    const label = labels[index]
    check(byLabel(`Interlineado de ${label}`).textContent === `${1.2 + index * 0.1}`.replace('.', ',') + '×', `${role}: muestra el interlineado original`)
    const before = Number(text(role).querySelectorAll('tspan')[1].getAttribute('y')) - Number(text(role).querySelectorAll('tspan')[0].getAttribute('y'))
    byLabel<HTMLButtonElement>(`Aumentar interlineado de ${label}`).click()
    await until(() => byLabel(`Interlineado de ${label}`).textContent === `${Number((1.3 + index * 0.1).toFixed(2))}`.replace('.', ',') + '×')
    const after = Number(text(role).querySelectorAll('tspan')[1].getAttribute('y')) - Number(text(role).querySelectorAll('tspan')[0].getAttribute('y'))
    check(after > before, `${role}: interlineado aumenta la separación real de líneas`)
  }
  await until(() => saved.at(-1)?.brandOverrides?.textLineHeights?.body === 1.5)
  const stored = saved.at(-1)!
  check(JSON.stringify(stored.layers) === JSON.stringify(initial.layers), 'Autoguardado conserva capas, posiciones y tamaño originales')
  check(stored.brandOverrides?.textVariants?.title === 'barlow-600-italic' && stored.brandOverrides.textVariants.subtitle === 'inter-500', 'ID de variante e interlineado guardados por rol')
  render(stored)
  await until(() => !document.querySelector('#basic-text-sheet'))
  button('Textos').click()
  await until(() => Boolean(button('Interlineado')))
  button('Interlineado').click()
  await until(() => byLabel('Interlineado de textos')?.textContent === '1,5×')
  check(true, 'Interlineado persiste al cerrar y reabrir el editor')
  for (let i = 0; i < 30; i++) { byLabel<HTMLButtonElement>('Aumentar interlineado de textos').click(); await frame() }
  check(byLabel<HTMLButtonElement>('Aumentar interlineado de textos').disabled, 'Límite máximo de interlineado: 3×')
  for (let i = 0; i < 30; i++) { byLabel<HTMLButtonElement>('Reducir interlineado de textos').click(); await frame() }
  check(byLabel<HTMLButtonElement>('Reducir interlineado de textos').disabled, 'Límite mínimo de interlineado: 0,8×')
  button('Reestablecer').click()
  await until(() => byLabel('Interlineado de textos').textContent === '1,4×')
  check(text('title').getAttribute('font-weight') === '600', 'Restablecer interlineado conserva variantes')
  back()
  await until(() => Boolean(button('Tipografías')))
  button('Tipografías').click()
  await until(() => Boolean(byLabel('Variante para títulos')))
  check(byLabel('Variante para títulos').textContent?.includes('Seminegrita cursiva'), 'Variante persiste al reabrir')
  check(byLabel('Fuente para títulos').textContent?.includes('Barlow'), 'Familia persiste al reabrir')
  byLabel<HTMLButtonElement>('Variante para títulos').click()
  await until(() => Boolean(byLabel('Variantes disponibles')))
  button('Original de la plantilla').click()
  await until(() => text('title').getAttribute('font-weight') === '400')
  check(text('subtitle').getAttribute('font-weight') === '500', 'Original restaura un rol sin cambiar los demás')
  button('Reestablecer').click()
  await until(() => byLabel('Fuente para títulos').textContent?.includes('Inter') === true)
  check(text('subtitle').getAttribute('font-weight') === '700', 'Restablecer tipografías recupera variantes originales')
  check(text('body').getAttribute('font-size') === '44', 'Restablecer tipografías no borra tamaños')
  const contentDocument = parseTemplateDocument({ ...initial, layers: [
    { ...initial.layers[0], text: '{{text.title}}' },
    { ...initial.layers[1], text: '{{text.subtitle}}' },
    { ...initial.layers[2], text: 'Texto fijo {{brand.name}}' },
    { id: 'nested', type: 'group', x: 0, y: 700, children: [
      { id: 'paragraph', type: 'text', x: 0, y: 0, width: 900, fontSize: 25, text: '{{text.paragraph0}}' },
      { id: 'duplicate', type: 'text', x: 0, y: 100, text: '{{ text.title }}' },
      { id: 'offer', type: 'text', name: 'Promoción', x: 0, y: 150, text: '{{text.offer}}' },
    ] },
  ] })
  const sampleData = { text: { title: 'CALIFORNIA', subtitle: 'Subtítulo actual', paragraph0: 'Primera línea\nSegunda línea', offer: 'Oferta actual' }, 'text.subtitle': 'Plano actual' }
  render(contentDocument, sampleData)
  await until(() => !fixture.querySelector('#basic-text-sheet'))
  button('Textos').click()
  await until(() => Boolean(button('Editar textos')))
  button('Editar textos').click()
  await until(() => Boolean(byLabel('Editar texto: Título')))
  check(byLabel('Textos editables').querySelectorAll('button').length === 4, 'Lista detecta text.*, anidados y personalizados, sin duplicados ni textos fijos/marca')
  check(byLabel('Editar texto: Subtítulo').textContent?.includes('Plano actual'), 'La lista muestra el valor actual con prioridad de claves planas')
  const edit = (value: string) => {
    const input = fixture.querySelector<HTMLInputElement | HTMLTextAreaElement>('#basic-text-sheet input, #basic-text-sheet textarea')!
    const prototype = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  byLabel<HTMLButtonElement>('Editar texto: Título').click()
  await until(() => Boolean(byLabel('Editar Título')))
  check(document.activeElement === byLabel('Editar Título') && byLabel<HTMLInputElement>('Editar Título').value === 'CALIFORNIA', 'Touch abre input enfocado con el texto actual')
  edit('Nuevo título')
  await until(() => text('title').textContent === 'Nuevo título')
  check(text('title', 'mobile').textContent === 'Nuevo título', 'Edición actualiza inmediatamente el lienzo móvil y de referencia')
  byLabel<HTMLButtonElement>('Volver a la lista de textos').click()
  await until(() => Boolean(byLabel('Editar texto: Título')))
  byLabel<HTMLButtonElement>('Editar texto: Título').click()
  await until(() => byLabel<HTMLInputElement>('Editar Título')?.value === 'Nuevo título')
  check(true, 'Al reabrir el input muestra la última edición')
  byLabel<HTMLButtonElement>('Volver a la lista de textos').click()
  await frame()
  byLabel<HTMLButtonElement>('Editar texto: Párrafo 0').click()
  await until(() => Boolean(fixture.querySelector('textarea')))
  check(document.activeElement === fixture.querySelector('textarea') && fixture.querySelector('textarea')!.value === 'Primera línea\nSegunda línea', 'Párrafos abren campo multilínea enfocado con contenido actual')
  edit('Nuevo párrafo\nSegunda línea editada')
  await frame()
  byLabel<HTMLButtonElement>('Volver a la lista de textos').click()
  await frame()
  byLabel<HTMLButtonElement>('Editar texto: Subtítulo').click()
  await until(() => Boolean(byLabel('Editar Subtítulo')))
  edit('')
  await until(() => saved.at(-1)?.brandOverrides?.textValues?.['text.subtitle'] === '')
  const contentStored = saved.at(-1)!
  check(JSON.stringify(contentStored.layers) === JSON.stringify(contentDocument.layers), 'Autoguardado preserva variables y capas originales')
  render(contentStored, sampleData)
  await until(() => !fixture.querySelector('#basic-text-sheet'))
  check(text('title').textContent === 'Nuevo título' && text('subtitle').textContent === '', 'Cambios y vacíos persisten al recargar sin recuperar textos de ejemplo')
  button('Textos').click()
  await until(() => Boolean(button('Editar textos')))
  button('Editar textos').click()
  await until(() => Boolean(byLabel('Editar texto: Subtítulo')))
  byLabel<HTMLButtonElement>('Editar texto: Subtítulo').click()
  await until(() => Boolean(byLabel('Editar Subtítulo')))
  check(byLabel<HTMLInputElement>('Editar Subtítulo').value === '', 'Un campo vacío permanece editable y enfocado al reabrir')
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  const result = document.getElementById('results')!
  result.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  result.dataset.passed = 'false'
})
