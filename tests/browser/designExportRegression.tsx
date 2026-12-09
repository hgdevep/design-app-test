import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import type { Design } from '../../src/data/entities/Design'
import type { DesignExportConfiguration } from '../../src/data/entities/DesignExport'
import type { TemplateExportConfiguration } from '../../src/data/entities/TemplateExportConfiguration'
import { parseTemplateExportConfiguration, createTemplateExportConfiguration } from '../../src/helpers/templateExportConfiguration'
import { loadDesignExportConfiguration, saveDesignExportConfiguration, withTemplateExportConfiguration } from '../../src/helpers/designExport'
import { useFetch } from '../../src/ui/hooks/useFetch'
import { DesignExportPage } from '../../src/ui/pages/DesignsPage/DesignExportPage'
import { DesignExportPreviewPage } from '../../src/ui/pages/DesignsPage/DesignExportPreviewPage'
import response from '../fixtures/exportConfigurationResponse.json'
import '../../src/index.css'
import type { Item } from '../../src/data/entities/Item'
import { pagination, paginatedDocument, paginatedProducts } from '../fixtures/paginatedExport.mjs'
import { ExportConfigurationPanel } from '../../src/ui/pages/AdminEditor/components/ExportConfigurationPanel'
import { decorativeHeaderDocument } from '../fixtures/decorativeHeader.mjs'

// Regression of the actual React async request -> page -> form -> preview path.
// No Supabase client, credentials, session, or remote business writes are involved.
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const host = document.getElementById('fixture')!
const report = document.getElementById('results')!
const config = parseTemplateExportConfiguration(response[0].configuracion)
const branding = { fonts: [], typography: { titleFontId: null, subtitleFontId: null, bodyFontId: null }, colors: [], businessName: 'Prueba local', logoUrl: null }
const canvas = { version: 1 as const, width: 300, height: 400, background: '#ffffff', layers: [{ id: 'title', type: 'text' as const, x: 10, y: 10, text: 'Prueba local', fontSize: 20 }] }
const design: Design = {
  id: 'browser-export-regression', templateId: 'test-template', name: 'Menú de prueba',
  publicCode: 'fixture', businessId: 'fixture', categoryId: 'fixture', categoryName: 'Prueba', categorySlug: 'categoria-nueva',
  description: '', modality: 'BOTH', status: 'ACTIVE', hasInventory: false, uniqueProductService: false,
  inventoryType: null, uniqueItemType: null, inventoryProductIds: [], document: canvas, previewDocument: null,
  publishedTemplateExportConfiguration: null, showPaymentMethods: null, thumbnailUrl: null, documentMiniatures: {},
  createdAt: '', updatedAt: '', publishedAt: null, stats: null,
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}
function deferred() {
  let resolve!: (value: TemplateExportConfiguration | null) => void
  let reject!: (cause: Error) => void
  const promise = new Promise<TemplateExportConfiguration | null>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
function text() { return host.textContent ?? '' }
function button(label: string) {
  const buttons = Array.from(host.querySelectorAll('button'))
  const found = buttons.find((node) => node.textContent?.trim() === label || node.getAttribute('aria-label') === label)
    ?? buttons.find((node) => node.textContent?.includes(label))
  assert(found, `No existe el botón ${label}: ${text()}`)
  return found
}
async function click(label: string) {
  const node = button(label)
  assert(!node.disabled, `El botón ${label} está deshabilitado`)
  const native = document.startViewTransition?.bind(document)
  let pending: ViewTransition | undefined
  if (native) document.startViewTransition = ((update: () => void) => { pending = native(update); return pending }) as typeof document.startViewTransition
  try {
    await act(async () => { node.click() })
    if (pending) await act(async () => { await pending!.updateCallbackDone })
    await act(async () => { await new Promise(requestAnimationFrame) })
  } finally { if (native) document.startViewTransition = native }
}
function withSnapshot(configuration: TemplateExportConfiguration | null): Design {
  return { ...design, previewDocument: {
    version: 1, templateDocument: canvas, document: canvas, sampleData: {},
    configuration: { name: design.name, description: '', categoryId: design.categoryId, modality: 'BOTH', hasInventory: false, inventoryType: null, uniqueProductService: false, uniqueItemType: null, exportConfiguration: configuration },
  } }
}

export function Harness({ source = design, load, startInPreview = false, products = [] }: {
  source?: Design; load: (templateId: string) => Promise<TemplateExportConfiguration | null>; startInPreview?: boolean; products?: Item[]
}) {
  const [preview, setPreview] = useState(startInPreview)
  const result = useFetch(() => load(source.templateId ?? ''), { enabled: true, cacheKey: `${source.id}:${source.templateId}` })
  const exportDesign = withTemplateExportConfiguration(source, result.data)
  const common = { design: exportDesign, products, branding, isLoadingConfiguration: result.isLoading, configurationError: result.error, onRetryConfiguration: result.refetch }
  return preview ? <DesignExportPreviewPage {...common} configuration={loadDesignExportConfiguration(source.id)} onBack={() => {
    history.replaceState(null, '', `${location.pathname}?step=2`)
    setPreview(false)
  }} /> : <DesignExportPage {...common} onBack={() => {}} onExportComplete={() => {}} onViewPreview={(selection: DesignExportConfiguration) => {
    saveDesignExportConfiguration(source.id, selection)
    setPreview(true)
  }} />
}

type Result = { name: string; passed: boolean; error?: string }
async function run() {
  const results: Result[] = []
  let root: Root | null = null
  const mount = async (props: Parameters<typeof Harness>[0]) => {
    if (root) await act(async () => { root!.unmount() })
    root = createRoot(host)
    await act(async () => { root!.render(<Harness {...props} />) })
    await act(async () => { await new Promise(requestAnimationFrame) })
  }
  const test = async (name: string, task: () => Promise<void>) => {
    history.replaceState(null, '', location.pathname)
    sessionStorage.removeItem(`design-export:v1:${design.id}`)
    try { await task(); results.push({ name, passed: true }) }
    catch (error) { results.push({ name, passed: false, error: error instanceof Error ? error.message : String(error) }) }
    report.textContent = JSON.stringify(results, null, 2)
  }
  await test('la respuesta asíncrona de la tabla muestra las tres tarjetas sin snapshot', async () => {
    const request = deferred()
    await mount({ load: () => request.promise })
    assert(host.querySelector('[aria-busy="true"]'), 'No mostró el skeleton de carga')
    await act(async () => { request.resolve(config) })
    button('Imprimible'); button('Imagen'); button('Historia o publicación')
    assert(!text().includes('sin salidas') && !text().includes('No hay salidas'), 'Mostró vacío aunque llegaron los datos')
  })
  await test('un snapshot antiguo con todas las salidas desactivadas no oculta la tabla', async () => {
    const request = deferred()
    await mount({ source: withSnapshot(createTemplateExportConfiguration()), load: () => request.promise })
    await act(async () => { request.resolve(config) })
    button('Imprimible'); button('Imagen'); button('Historia o publicación')
  })
  await test('Carta/Tabloide, validación y composición usan la misma configuración', async () => {
    await mount({ load: async () => config })
    await click('Imprimible')
    button('Carta')
    await click('Tabloide')
    await click('Continuar')
    assert(text().includes('279.4 × 431.8'), 'El resumen no respetó Tabloide')
    assert(!button('Descargar').disabled, 'La descarga valida un snapshot vacío en vez de la tabla')
    await click('Ver')
    assert(host.querySelector('iframe')?.srcdoc.includes('@page{size:279.4mm 431.8mm'), 'El renderer no recibió la misma configuración')
  })
  await test('imagen usa los tipos/tamaño de la fila y la vista previa permite volver al formulario', async () => {
    await mount({ load: async () => config })
    await click('Imagen')
    assert(text().includes('PNG') && text().includes('WEBP') && text().includes('1080 × 1080'), 'Faltan formatos o lienzo de imagen')
    await click('Ver')
    assert(host.querySelector('iframe')?.srcdoc.includes('@page{size:1080px 1080px'), 'Preview de imagen inválido')
    const back = host.querySelector<HTMLButtonElement>('button[aria-label="Volver a configurar"]')!
    await act(async () => { back.click() })
    assert(text().includes('Tipo de imagen'), 'Volver desde preview perdió la selección de imagen')
  })
  await test('historia/publicación usa los permisos de la tabla', async () => {
    await mount({ load: async () => config })
    await click('Historia o publicación')
    button('Instagram · Historia'); button('Instagram · Publicación')
    await click('Continuar')
    assert(!button('Descargar').disabled, 'La salida social no se habilitó')
  })
  await test('entrada directa en step=2 se inicializa al llegar la respuesta, no queda vacía', async () => {
    history.replaceState(null, '', `${location.pathname}?step=2`)
    const request = deferred()
    await mount({ load: () => request.promise })
    await act(async () => { request.resolve(config) })
    assert(text().includes('Tamaño terminado de la pieza'), 'El formulario permaneció null después de la respuesta')
    assert(!button('Continuar').disabled, 'El formulario no se inicializó con la respuesta asíncrona')
  })
  await test('preview directo también espera y utiliza la configuración de la tabla', async () => {
    const request = deferred()
    // A valid selection left by the configuration screen, but no stored design snapshot.
    const { createExportConfiguration } = await import('../../src/helpers/designExport')
    saveDesignExportConfiguration(design.id, createExportConfiguration(config, 'PRINT_PDF'))
    await mount({ load: () => request.promise, startInPreview: true })
    assert(host.querySelector('[aria-busy="true"]'), 'Preview no mostró skeleton')
    await act(async () => { request.resolve(config) })
    await act(async () => { await new Promise(requestAnimationFrame) })
    assert(host.querySelector('iframe')?.srcdoc.includes('@page{size:210mm 297mm'), 'Preview directo perdió la configuración de la tabla')
  })
  await test('errores de consulta se muestran y se pueden reintentar, no simulan falta de filas', async () => {
    const failed = deferred(), retry = deferred()
    let calls = 0
    await mount({ load: () => ++calls === 1 ? failed.promise : retry.promise })
    await act(async () => { failed.reject(new Error('Error de consulta de prueba')) })
    assert(text().includes('Error de consulta de prueba'), 'Error oculto')
    assert(!text().includes('No hay salidas'), 'Un error se presentó como lista vacía')
    await click('Reintentar consulta')
    await act(async () => { retry.resolve(config) })
    button('Imprimible'); button('Imagen')
    assert(calls === 2, 'No se volvió a consultar')
  })
  await test('solo una respuesta sin fila o con salidas deshabilitadas produce un estado vacío', async () => {
    await mount({ load: async () => null })
    assert(text().includes('No hay salidas de exportación habilitadas'), 'No mostró el vacío real')
    await mount({ load: async () => createTemplateExportConfiguration() })
    assert(text().includes('No hay salidas de exportación habilitadas'), 'Las salidas deshabilitadas no se respetaron')
  })
  await test('una respuesta tardía de otro diseño no reemplaza las opciones del actual', async () => {
    const first = deferred(), second = deferred()
    const secondDesign = { ...design, id: 'browser-export-other', templateId: 'other-template' }
    const load = (id: string) => id === design.templateId ? first.promise : second.promise
    await mount({ load })
    await act(async () => { root!.render(<Harness load={load} source={secondDesign} />) })
    const imageOnly = { ...createTemplateExportConfiguration(), image: config.image }
    await act(async () => { second.resolve(imageOnly) })
    await act(async () => { first.resolve(config) })
    button('Imagen')
    assert(!text().includes('Imprimible'), 'Se filtraron las opciones del diseño anterior')
  })
  const pagedConfig: TemplateExportConfiguration = { ...config, print: { ...config.print!, layouts: ['PAGINATED', 'SINGLE_PAGE'] }, pagination }
  const pagedDesign = { ...design, document: paginatedDocument, hasInventory: true, inventoryType: 'PRODUCTS' as const }
  await test('páginas PDF y miniaturas; redes se recomponen, permiten seleccionar y mantienen la barra fija', async () => {
    await mount({ source: pagedDesign, products: paginatedProducts, load: async () => pagedConfig })
    await click('Imprimible')
    const pdfPages = host.querySelectorAll('iframe').length
    assert(pdfPages > 1, 'No se generaron varias páginas PDF')
    const bar = button('Continuar').closest('.fixed')!
    window.scrollTo(0, document.body.scrollHeight)
    assert(Math.abs(bar.getBoundingClientRect().bottom - innerHeight) < 2, 'La barra dejó de estar fija abajo al hacer scroll')
    window.scrollTo(0, 0)
    await click('Continuar')
    await click('Ver')
    assert(host.querySelectorAll('iframe').length === pdfPages, 'Preview no coincide con las páginas PDF')
    assert(text().includes('Documento multipágina'), 'Resumen incorrecto')
    await mount({ source: pagedDesign, products: paginatedProducts, load: async () => pagedConfig })
    await click('Historia o publicación')
    await click('Instagram · Publicación')
    const pageButtons = host.querySelectorAll<HTMLButtonElement>('button[aria-label^="Página "]')
    assert(pageButtons.length > 1, 'No se mostraron páginas de carrusel')
    await click('Página 1')
    assert(host.querySelector('button[aria-label="Página 1"]')?.getAttribute('aria-pressed') === 'false', 'No desmarcó la página')
    await click('Ver')
    assert(!text().includes('Página 1 de'), 'El preview ignora la selección')
    assert(host.querySelector('iframe')?.srcdoc.includes('@page{size:1080px 1350px'), 'El carrusel reutilizó tamaño PDF')
  })
  await test('PDF seleccionable: todas marcadas inicialmente, subconjunto en preview y restauración de todas', async () => {
    await mount({ source: pagedDesign, products: paginatedProducts, load: async () => pagedConfig })
    await click('Imprimible')
    const cards = () => Array.from(host.querySelectorAll<HTMLButtonElement>('button[aria-label^="Página "]'))
    const total = cards().length
    assert(total > 2 && cards().every((card) => card.getAttribute('aria-pressed') === 'true'), 'No inició con todas marcadas')
    assert(cards()[0].getBoundingClientRect().height > 100, 'Solo el texto de la tarjeta es seleccionable')
    await click('Página 1')
    assert(cards()[0].getAttribute('aria-pressed') === 'false', 'No permitió desmarcar la página PDF')
    await click('Continuar')
    await click('Ver')
    assert(host.querySelectorAll('iframe').length === total - 1, 'PDF preview ignoró la selección')
    assert(!text().includes('Página 1 de'), 'Se incluyó una página desmarcada')
    await click('Volver a configurar')
    assert(cards()[0].getAttribute('aria-pressed') === 'false', 'Volver de preview perdió la selección')
    await click('Página 1')
    assert(cards().every((card) => card.getAttribute('aria-pressed') === 'true'), 'No restauró todas las páginas')
    for (let page = 2; page <= total; page++) await click(`Página ${page}`)
    assert(cards().filter((card) => card.getAttribute('aria-pressed') === 'true').length === 1, 'No permitió seleccionar una sola página')
    assert(cards()[0].disabled, 'Permitió dejar una exportación sin páginas')
    await click('Volver')
    await click('Imprimible')
    assert(cards().every((card) => card.getAttribute('aria-pressed') === 'true'), 'Una exportación nueva no reinició con todas marcadas')
  })
  await test('1/2/4 páginas por hoja: conserva selección, muestra hojas reales y no aparece en redes', async () => {
    await mount({ source: pagedDesign, products: paginatedProducts, load: async () => pagedConfig })
    await click('Imprimible')
    assert(button('1 página por hoja').getAttribute('aria-pressed') === 'true', 'No inició en una página por hoja')
    const total = host.querySelectorAll('button[aria-label^="Página "]').length
    await click('Página 1')
    await click('2 páginas por hoja')
    assert(host.querySelector('button[aria-label="Página 1"]')?.getAttribute('aria-pressed') === 'false', 'Cambiar distribución borró la selección')
    assert(host.querySelectorAll('button[aria-label^="Página "]').length === total, 'La distribución cambió las páginas lógicas')
    await click('Continuar')
    assert(text().includes(`${Math.ceil((total - 1) / 2)} hojas`), 'El resumen no muestra la cantidad de hojas')
    await click('Ver')
    assert(host.querySelectorAll('iframe').length === Math.ceil((total - 1) / 2), 'Preview no muestra dos por hoja')
    assert(text().includes('Hoja 1 de'), 'La vista previa no distingue hojas de páginas')
    assert(host.querySelector('iframe')?.srcdoc.includes('@page{size:297mm 210mm'), 'La hoja no se orientó horizontalmente')
    assert(!text().includes('Páginas 1,'), 'Incluyó una página desmarcada')
    await click('Volver a configurar')
    assert(button('2 páginas por hoja').getAttribute('aria-pressed') === 'true', 'Volver perdió la distribución')
    await click('4 páginas por hoja')
    await click('Ver')
    const frames = Array.from(host.querySelectorAll('iframe'))
    assert(frames.length === Math.ceil((total - 1) / 4), 'Preview no muestra cuatro por hoja')
    assert(frames[0].srcdoc.includes('transform:scale(0.5)'), 'El escalado de cuatro por hoja es incorrecto')
    assert((frames.map((frame) => frame.srcdoc).join('').match(/class="export-sheet-slot"/g) ?? []).length === total - 1, 'Se duplicaron páginas para rellenar huecos')
    await click('Volver a configurar')
    await click('Pieza única')
    assert(!button('Continuar').disabled, 'Cambiar a pieza única dejó un ajuste N-up inválido')
    history.replaceState(null, '', location.pathname)
    await mount({ source: pagedDesign, products: paginatedProducts, load: async () => pagedConfig })
    await click('Historia o publicación')
    assert(!text().includes('Páginas por hoja'), 'Se ofreció imposición de impresión para redes')
  })
  await test('descarga real de varias imágenes crea ZIP numerado con imágenes exactas y una sola crea PNG', async () => {
    const { exportDesignInBrowser } = await import('../../src/helpers/browserDesignExport')
    const { createExportConfiguration } = await import('../../src/helpers/designExport')
    const { unzipSync } = await import('fflate')
    const source = withTemplateExportConfiguration(pagedDesign, pagedConfig)
    const choice = { ...createExportConfiguration(pagedConfig, 'SOCIAL'), socialProfileId: 'INSTAGRAM_POST' as const, pages: [0, 2] }
    const saved: { name: string; blob: Blob }[] = []
    const downloads: Promise<void>[] = []
    const original = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () { downloads.push(fetch(this.href).then((r) => r.blob()).then((blob) => { saved.push({ name: this.download, blob }) })) }
    try {
      await exportDesignInBrowser(source, paginatedProducts, choice, branding)
      await Promise.all(downloads)
      assert(saved.length === 1 && saved[0].name.endsWith('.zip'), 'No produjo un ZIP único')
      const files = unzipSync(new Uint8Array(await saved[0].blob.arrayBuffer()))
      assert(Object.keys(files).join(',') === 'Menú de prueba-01.png,Menú de prueba-03.png', 'Perdió la numeración original')
      for (const bytes of Object.values(files)) {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes).buffer], { type: 'image/png' }))
        assert(image.width === 1080 && image.height === 1350, 'Dimensiones de imagen incorrectas')
        image.close()
      }
      await exportDesignInBrowser(source, paginatedProducts, { ...choice, pages: [1] }, branding)
      await Promise.all(downloads)
      assert(saved[1]?.name.endsWith('-02.png'), 'Una página debe descargar PNG y no ZIP')
    } finally { HTMLAnchorElement.prototype.click = original }
  })
  await test('el editor habilita paginación con asignaciones explícitas sin modificar el documento', async () => {
    const original = JSON.stringify(paginatedDocument)
    let saved = config
    function EditorFixture() {
      const [value, setValue] = useState(config)
      return <ExportConfigurationPanel document={paginatedDocument} value={value} onChange={(next) => { saved = next; setValue(next) }} />
    }
    if (root) await act(async () => { root!.unmount() })
    root = createRoot(host)
    await act(async () => { root!.render(<EditorFixture />) })
    const toggle = Array.from(host.querySelectorAll('label')).find((label) => label.textContent?.includes('Habilitar distribución por páginas'))?.querySelector('input')
    assert(toggle, 'Falta el control de paginación en el editor')
    await act(async () => { toggle.click() })
    assert(saved.pagination?.contentLayerId === 'categories', 'No asignó la lista de primer nivel')
    assert(saved.pagination?.headerLayerIds.includes('title') && saved.pagination?.footerLayerIds.includes('footer'), 'Asignaciones incorrectas de encabezado/pie')
    assert(saved.print?.layouts[0] === 'PAGINATED', 'El modo paginado no es predeterminado')
    assert(parseTemplateExportConfiguration(saved), 'El editor generó un JSON inválido')
    assert(JSON.stringify(paginatedDocument) === original, 'El editor alteró el documento web')
  })
  await test('móvil de 390 px mantiene el arte arriba y la primera categoría debajo del encabezado', async () => {
    const { buildDesignDocument } = await import('../../src/helpers/designDocument')
    const html = buildDesignDocument({ ...pagedDesign, document: decorativeHeaderDocument }, { ...branding, products: paginatedProducts, mobileTypography: true, hideScroll: true, useBusinessBranding: true })
    const frame = document.createElement('iframe')
    frame.style.cssText = 'width:390px;height:800px;border:0'
    frame.srcdoc = html
    const loaded = new Promise<void>((resolve) => { frame.onload = () => resolve() })
    host.append(frame)
    try {
      await loaded
      const doc = frame.contentDocument!
      await doc.fonts.ready
      assert(doc.documentElement.clientWidth === 390, 'No se probó el ancho móvil real')
      const mobile = doc.querySelector('.design-artwork-mobile svg')!
      const image = mobile.querySelector('image')!.getBoundingClientRect()
      const category = Array.from(mobile.querySelectorAll('text')).find((node) => node.textContent === 'Comidas')!.getBoundingClientRect()
      assert(Math.abs(image.top) < 1, 'El arte dejó un espacio superior')
      assert(category.top > image.bottom, 'La categoría invade las imágenes del encabezado')
      assert(mobile.getBoundingClientRect().width === 390, 'El arte se desborda horizontalmente')
    } finally { frame.remove() }
  })
  // Leave the reproduced screen visible, with the fixed three cards, for inspection.
  await mount({ load: async () => config, source: withSnapshot(createTemplateExportConfiguration()) })
  document.title = results.every((result) => result.passed) ? 'PASS — regresión de exportación' : 'FAIL — regresión de exportación'
  return results
}

Object.assign(window, { designExportRegression: run() })
