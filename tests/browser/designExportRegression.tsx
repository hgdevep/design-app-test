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
import { compactPrintDocument, compactPrintPagination, compactPrintProducts } from '../fixtures/compactPrint.mjs'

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
async function withShareApi(canShare: (data?: ShareData) => boolean, share: (data: ShareData) => Promise<void>, task: () => Promise<void>) {
  const descriptors = [Object.getOwnPropertyDescriptor(navigator, 'canShare'), Object.getOwnPropertyDescriptor(navigator, 'share')]
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: canShare })
  Object.defineProperty(navigator, 'share', { configurable: true, value: share })
  try { await task() }
  finally {
    for (const [index, key] of (['canShare', 'share'] as const).entries()) {
      if (descriptors[index]) Object.defineProperty(navigator, key, descriptors[index]!)
      else Reflect.deleteProperty(navigator, key)
    }
  }
}
async function imagesReady() {
  if (host.querySelector('#prepared-images-title')) return
  await new Promise<void>((resolve, reject) => {
    const observer = new MutationObserver(() => {
      if (host.querySelector('#prepared-images-title')) { clearTimeout(timer); observer.disconnect(); resolve() }
      else if (host.querySelector('[role="alert"]')) { clearTimeout(timer); observer.disconnect(); reject(new Error(host.querySelector('[role="alert"]')!.textContent!)) }
    })
    const timer = setTimeout(() => { observer.disconnect(); reject(new Error('Las imágenes no terminaron de prepararse')) }, 30000)
    observer.observe(host, { childList: true, subtree: true })
  })
}
function withSnapshot(configuration: TemplateExportConfiguration | null): Design {
  return { ...design, previewDocument: {
    version: 1, templateDocument: canvas, document: canvas, sampleData: {},
    configuration: { name: design.name, description: '', categoryId: design.categoryId, modality: 'BOTH', hasInventory: false, inventoryType: null, uniqueProductService: false, uniqueItemType: null, exportConfiguration: configuration },
  } }
}

export function Harness({ source = design, load, startInPreview = false, products = [], onComplete = () => {} }: {
  source?: Design; load: (templateId: string) => Promise<TemplateExportConfiguration | null>; startInPreview?: boolean; products?: Item[]; onComplete?: () => void
}) {
  const [preview, setPreview] = useState(startInPreview)
  const result = useFetch(() => load(source.templateId ?? ''), { enabled: true, cacheKey: `${source.id}:${source.templateId}` })
  const exportDesign = withTemplateExportConfiguration(source, result.data)
  const common = { design: exportDesign, products, branding, isLoadingConfiguration: result.isLoading, configurationError: result.error, onRetryConfiguration: result.refetch }
  return preview ? <DesignExportPreviewPage {...common} configuration={loadDesignExportConfiguration(source.id)} onBack={() => {
    history.replaceState(null, '', `${location.pathname}?step=2`)
    setPreview(false)
  }} /> : <DesignExportPage {...common} onBack={() => {}} onExportComplete={onComplete} onViewPreview={(selection: DesignExportConfiguration) => {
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
  const compactConfig: TemplateExportConfiguration = { ...pagedConfig, pagination: compactPrintPagination }
  const compactDesign = { ...pagedDesign, document: compactPrintDocument }
  await test('Carta: compacto produce 2 páginas y original 4; cambiar distribución limpia selección y coincide con preview', async () => {
    await mount({ source: compactDesign, products: compactPrintProducts, load: async () => compactConfig })
    await click('Imprimible')
    await click('Carta')
    const cards = () => Array.from(host.querySelectorAll<HTMLButtonElement>('button[aria-label^="Página "]'))
    assert(button('Compacto · ahorrar papel').getAttribute('aria-pressed') === 'true', 'No inició en distribución compacta')
    assert(cards().length === 2, 'El menú compacto no cabe en dos páginas Carta')
    assert(host.querySelector('iframe')?.srcdoc.includes('Clase 2'), 'Clase 2 no quedó en la primera página')
    await click('Original · conservar espacios')
    assert(cards().length === 4, 'Original no conserva la distribución anterior')
    await click('Página 4')
    await click('Compacto · ahorrar papel')
    assert(cards().length === 2 && cards().every((card) => card.getAttribute('aria-pressed') === 'true'), 'Reutilizó selección de páginas inexistentes')
    await click('Continuar')
    assert(text().includes('compacto · ahorrar papel'), 'El resumen no identifica la distribución')
    await click('Ver')
    assert(host.querySelectorAll('iframe').length === 2, 'Preview no coincide con las dos páginas')
    await click('Volver a configurar')
    assert(button('Compacto · ahorrar papel').getAttribute('aria-pressed') === 'true', 'Perdió la distribución al volver')
    await click('Pieza única')
    assert(!text().includes('Distribución del texto') && !button('Continuar').disabled, 'Pieza única conserva una opción paginada inválida')
    await click('Volver')
    await click('Imagen')
    assert(!text().includes('Distribución del texto'), 'Se cambió también la composición digital')
  })
  await test('PDF real del menú compacto: 2 hojas Carta a 300 ppp, sin reducir letra ni resolución', async () => {
    const { exportDesignInBrowser } = await import('../../src/helpers/browserDesignExport')
    const { createExportConfiguration } = await import('../../src/helpers/designExport')
    const source = withTemplateExportConfiguration(compactDesign, compactConfig)
    const choice = { ...createExportConfiguration(compactConfig, 'PRINT_PDF'), sizeId: 'LETTER', width: 215.9, height: 279.4 }
    const saved: Blob[] = []
    const downloads: Promise<void>[] = []
    const originalClick = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () { downloads.push(fetch(this.href).then((response) => response.blob()).then((blob) => { saved.push(blob) })) }
    try {
      assert(await exportDesignInBrowser(source, compactPrintProducts, choice, branding) === 'DOWNLOADED', 'No produjo el PDF')
      await Promise.all(downloads)
      assert(saved.length === 1 && saved[0].type === 'application/pdf', 'No descargó un único PDF')
      const pdf = new TextDecoder('latin1').decode(await saved[0].arrayBuffer())
      const boxes = [...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)]
      assert(boxes.length === 2, 'El PDF no contiene exactamente dos hojas')
      assert(boxes.every((box) => Math.abs(Number(box[1]) - 612) < 0.01 && Math.abs(Number(box[2]) - 792) < 0.01), 'El PDF no usa Carta vertical')
      const images = [...pdf.matchAll(/\/Subtype \/Image[\s\S]*?endobj/g)]
      assert(images.length === 2 && images.every(([image]) => image.includes('/Width 2550') && image.includes('/Height 3300')), 'El PDF redujo los 300 ppp')
    } finally { HTMLAnchorElement.prototype.click = originalClick }
  })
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
  await test('prepara imágenes individuales sin ZIP ni descargas automáticas, con dimensiones y numeración originales', async () => {
    const { exportDesignInBrowser } = await import('../../src/helpers/browserDesignExport')
    const { createExportConfiguration } = await import('../../src/helpers/designExport')
    const { downloadExportFile } = await import('../../src/helpers/imageExportDelivery')
    const source = withTemplateExportConfiguration(pagedDesign, pagedConfig)
    const choice = { ...createExportConfiguration(pagedConfig, 'SOCIAL'), socialProfileId: 'INSTAGRAM_POST' as const, pages: [0, 2] }
    const saved: { name: string; blob: Blob }[] = []
    const downloads: Promise<void>[] = []
    const original = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () { downloads.push(fetch(this.href).then((r) => r.blob()).then((blob) => { saved.push({ name: this.download, blob }) })) }
    try {
      const result = await exportDesignInBrowser(source, paginatedProducts, choice, branding)
      assert(typeof result !== 'string' && result.type === 'IMAGES_READY', 'No preparó los archivos')
      assert(saved.length === 0, 'Descargó archivos sin una nueva acción del usuario')
      assert(result.files.map((file) => file.name).join(',') === 'Menú de prueba-01.png,Menú de prueba-03.png', 'Perdió la numeración original')
      for (const file of result.files) {
        assert(file.type === 'image/png', 'Produjo ZIP u otro formato')
        const image = await createImageBitmap(file)
        assert(image.width === 1080 && image.height === 1350, 'Dimensiones de imagen incorrectas')
        image.close()
      }
      downloadExportFile(result.files[0])
      await Promise.all(downloads)
      assert(saved[0]?.name.endsWith('-01.png') && saved[0].blob.type === 'image/png', 'No descargó la imagen individual')
      const single = await exportDesignInBrowser(source, paginatedProducts, { ...choice, pages: [1] }, branding)
      assert(typeof single !== 'string' && single.files.length === 1 && single.files[0].name.endsWith('-02.png'), 'Una página debe preparar PNG y no ZIP')
    } finally { HTMLAnchorElement.prototype.click = original }
  })
  await test('Web Share usa archivos y gesto directo; cancelar, permisos denegados o falta de soporte no descargan automáticamente', async () => {
    const { shareExportImages } = await import('../../src/helpers/imageExportDelivery')
    const files = [new File(['png'], '01.png', { type: 'image/png' }), new File(['jpg'], '02.jpg', { type: 'image/jpeg' })]
    let called = false
    await withShareApi((data) => data?.files === files, async (data) => { called = true; assert(data.files === files, 'Cambió los archivos') }, async () => {
      const pending = shareExportImages(files)
      assert(called, 'Perdió el gesto del usuario esperando antes de navigator.share')
      assert(await pending === 'SHARED', 'No detectó entrega al sistema')
    })
    await withShareApi(() => true, async () => { throw new DOMException('Cancelado', 'AbortError') }, async () => {
      assert(await shareExportImages(files) === 'CANCELLED', 'Cancelar fue tratado como éxito o error')
    })
    await withShareApi(() => false, async () => { throw new Error('No debe invocarse') }, async () => {
      assert(await shareExportImages(files) === 'UNSUPPORTED', 'No respetó canShare')
    })
    await withShareApi(() => true, async () => { throw new DOMException('Denegado', 'NotAllowedError') }, async () => {
      let message = ''
      try { await shareExportImages(files) } catch (error) { message = String(error) }
      assert(message.includes('individualmente'), 'No informó la alternativa sin confirmar guardado')
    })
  })
  await test('imágenes mobile-first: preparación sin compartir; segundo toque comparte y cancelar permite reintentar sin regenerar', async () => {
    const { createExportConfiguration } = await import('../../src/helpers/designExport')
    let completions = 0
    const shares: File[][] = []
    await withShareApi((data) => Boolean(data?.files?.length), async (data) => {
      shares.push(data.files!)
      if (shares.length === 1) throw new DOMException('Cancelado', 'AbortError')
    }, async () => {
      history.replaceState(null, '', `${location.pathname}?step=2`)
      saveDesignExportConfiguration(design.id, { ...createExportConfiguration(pagedConfig, 'SOCIAL'), pages: [0, 2] })
      await mount({ source: pagedDesign, products: paginatedProducts, load: async () => pagedConfig, onComplete: () => { completions++ } })
      await click('Continuar')
      await click('Descargar')
      await imagesReady()
      assert(shares.length === 0 && completions === 0, 'Compartió o marcó éxito sin un nuevo toque')
      await click('Guardar o compartir')
      assert(completions === 0 && host.querySelector('#prepared-images-title'), 'Cancelar cerró las imágenes preparadas')
      assert(!host.querySelector('[role="alert"]'), 'Cancelar abrió un error')
      await click('Guardar o compartir')
      assert(completions === 1 && shares.length === 2, 'No completó el reintento')
      assert(shares[0] === shares[1] && shares[0].length === 2 && shares[0].every((file) => file.type === 'image/png'), 'Regeneró, archivó o perdió las imágenes')
    })
  })
  await test('sin compartir archivos: descarga una imagen por toque, nunca ZIP ni varias automáticas', async () => {
    const { createExportConfiguration } = await import('../../src/helpers/designExport')
    const original = HTMLAnchorElement.prototype.click
    const saved: string[] = []
    let completions = 0
    HTMLAnchorElement.prototype.click = function () { saved.push(this.download) }
    try {
      await withShareApi(() => false, async () => { throw new Error('No debe compartir') }, async () => {
        history.replaceState(null, '', `${location.pathname}?step=2`)
        saveDesignExportConfiguration(design.id, { ...createExportConfiguration(pagedConfig, 'SOCIAL'), pages: [0, 2] })
        await mount({ source: pagedDesign, products: paginatedProducts, load: async () => pagedConfig, onComplete: () => { completions++ } })
        await click('Continuar')
        await click('Descargar')
        await imagesReady()
        assert(saved.length === 0 && completions === 0, 'Preparar inició descargas o navegó a éxito')
        await click('Descargar 1 de 2')
        assert(saved.length === 1 && saved[0].endsWith('-01.png') && completions === 0, 'No descargó únicamente la primera imagen')
        await click('Descargar 2 de 2')
        assert(saved.length === 2 && saved[1].endsWith('-03.png') && completions === 1, 'No conservó orden o confirmó éxito antes de completar')
      })
    } finally { HTMLAnchorElement.prototype.click = original }
  })
  await test('PDF directo descarga 1/2/4 por hoja con MediaBox fijo, selección previa y sin imprimir', async () => {
    const { exportDesignInBrowser } = await import('../../src/helpers/browserDesignExport')
    const { createExportConfiguration } = await import('../../src/helpers/designExport')
    const settings = { ...pagedConfig, print: { ...pagedConfig.print!, rasterDpi: 72 } }
    const source = withTemplateExportConfiguration(pagedDesign, settings)
    const saved: { name: string; blob: Blob }[] = []
    const downloads: Promise<void>[] = []
    const originalClick = HTMLAnchorElement.prototype.click
    const originalOpen = window.open
    const originalPrint = window.print
    window.open = () => { throw new Error('El PDF no debe abrir popups') }
    window.print = () => { throw new Error('El PDF no debe abrir impresión') }
    HTMLAnchorElement.prototype.click = function () { downloads.push(fetch(this.href).then((r) => r.blob()).then((blob) => { saved.push({ name: this.download, blob }) })) }
    const framesBefore = document.querySelectorAll('iframe').length
    try {
      for (const count of [1, 2, 4] as const) {
        const choice = { ...createExportConfiguration(settings, 'PRINT_PDF'), pages: [0, 1, 2, 3, 4, 5], pagesPerSheet: count }
        assert(await exportDesignInBrowser(source, paginatedProducts, choice, branding) === 'DOWNLOADED', 'No terminó la descarga')
        await Promise.all(downloads)
        const file = saved.at(-1)!
        assert(file.name === 'Menú de prueba.pdf' && file.blob.type === 'application/pdf', 'No produjo un PDF real con nombre correcto')
        const pdf = await file.blob.text()
        assert(pdf.startsWith('%PDF-'), 'Archivo PDF inválido')
        const boxes = [...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)]
        assert(boxes.length === Math.ceil(6 / count), 'Cantidad de hojas físicas incorrecta')
        for (const box of boxes) {
          const expected = count === 2 ? [297, 210] : [210, 297]
          assert(Math.abs(Number(box[1]) * 25.4 / 72 - expected[0]) < 0.01 && Math.abs(Number(box[2]) * 25.4 / 72 - expected[1]) < 0.01, 'El PDF cambió el papel o su orientación')
        }
      }
      assert(document.querySelectorAll('iframe').length === framesBefore, 'La descarga dejó iframes de exportación')
    } finally {
      HTMLAnchorElement.prototype.click = originalClick
      window.open = originalOpen
      window.print = originalPrint
    }
  })
  await test('Tabloide a 300 ppp y 1 por hoja descarga cinco hojas sin reducir resolución ni cambiar el papel', async () => {
    const { exportDesignInBrowser } = await import('../../src/helpers/browserDesignExport')
    const { createExportConfiguration } = await import('../../src/helpers/designExport')
    const source = withTemplateExportConfiguration(pagedDesign, pagedConfig)
    const choice = { ...createExportConfiguration(pagedConfig, 'PRINT_PDF'), sizeId: 'TABLOID', width: 279.4, height: 431.8, pagesPerSheet: 1 as const, pages: [0, 1, 2, 3, 4] }
    const saved: Blob[] = []
    const downloads: Promise<void>[] = []
    const original = HTMLAnchorElement.prototype.click
    const framesBefore = document.querySelectorAll('iframe').length
    HTMLAnchorElement.prototype.click = function () { downloads.push(fetch(this.href).then((response) => response.blob()).then((blob) => { saved.push(blob) })) }
    try {
      await exportDesignInBrowser(source, paginatedProducts, choice, branding)
      await Promise.all(downloads)
      assert(saved.length === 1 && saved[0].type === 'application/pdf', 'No descargó un único PDF Tabloide')
      const pdf = new TextDecoder('latin1').decode(await saved[0].arrayBuffer())
      const boxes = [...pdf.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)]
      assert(boxes.length === 5, 'No generó cinco hojas físicas')
      for (const box of boxes) assert(Math.abs(Number(box[1]) - 792) < 0.01 && Math.abs(Number(box[2]) - 1224) < 0.01, 'Cambió el tamaño Tabloide o la orientación')
      const images = [...pdf.matchAll(/\/Subtype \/Image[\s\S]*?endobj/g)]
      assert(images.length === 5 && images.every(([image]) => image.includes('/Width 3300') && image.includes('/Height 5100')), 'Redujo los 300 ppp o volvió a juntar las páginas')
      assert(document.querySelectorAll('iframe').length === framesBefore, 'Quedaron iframes de exportación sin liberar')
    } finally { HTMLAnchorElement.prototype.click = original }
  })
  await test('PDF A4 horizontal a 300 ppp: imagen idéntica en viewport PC y móvil con DPR distinto', async () => {
    const { buildExportPages, getExportOutputPages } = await import('../../src/helpers/designExportDocument')
    const { createExportConfiguration } = await import('../../src/helpers/designExport')
    const source = withTemplateExportConfiguration(pagedDesign, pagedConfig)
    const choice = { ...createExportConfiguration(pagedConfig, 'PRINT_PDF'), pages: [0, 2], pagesPerSheet: 2 as const }
    const pages = getExportOutputPages(buildExportPages(source, paginatedProducts, choice), choice)
    const images: string[][] = []
    for (const [width, dpr] of [[1280, 1], [390, 3]]) {
      const frame = document.createElement('iframe')
      frame.style.cssText = `width:${width}px;height:800px;border:0`
      frame.srcdoc = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script type="module">import {buildDirectPdf} from "/src/helpers/directPdfExport.ts"; window.buildPdf=buildDirectPdf;</script></body></html>'
      const loaded = new Promise<void>((resolve) => { frame.onload = () => resolve() })
      host.append(frame)
      try {
        await loaded
        const win = frame.contentWindow! as Window & { buildPdf: typeof import('../../src/helpers/directPdfExport')['buildDirectPdf'] }
        Object.defineProperty(win, 'devicePixelRatio', { value: dpr, configurable: true })
        assert(frame.contentDocument!.documentElement.clientWidth === width, 'Viewport de prueba incorrecto')
        const pdf = new TextDecoder('latin1').decode(await (await win.buildPdf(pages, 300, 'Prueba común')).arrayBuffer())
        const embedded = [...pdf.matchAll(/\/Subtype \/Image[\s\S]*?endobj/g)].map((match) => match[0])
        assert(embedded.length >= 1 && embedded.length <= 2, 'Debe haber una imagen por hoja, con máscara alpha opcional')
        assert(embedded[0].includes('/Width 3508') && embedded[0].includes('/Height 2481'), 'No respetó 300 ppp en A4 horizontal')
        images.push(embedded)
      } finally { frame.remove() }
    }
    assert(JSON.stringify(images[0]) === JSON.stringify(images[1]), 'Los píxeles del PDF varían según el viewport o DPR')
  })
  await test('PDF rechaza fuentes inaccesibles y hojas demasiado grandes sin descargar archivos incompletos', async () => {
    const { buildDirectPdf } = await import('../../src/helpers/directPdfExport')
    const originalFetch = window.fetch
    const html = '<html><body><main class="export-page"><div class="export-piece" style="width:210mm;height:297mm"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><text font-family="FuenteNoDisponible" x="10" y="20">Texto</text></svg></div></main></body></html>'
    const page = { index: 0, width: 210, height: 297, html }
    const framesBefore = document.querySelectorAll('iframe').length
    window.fetch = async () => new Response('', { status: 404 })
    try {
      let failed = false
      try { await buildDirectPdf([page], 72, 'Error') } catch (error) { failed = String(error).includes('fuente') }
      assert(failed, 'Se exportó silenciosamente con una fuente sustituta')
      failed = false
      try { await buildDirectPdf([{ ...page, width: 1000, height: 1000 }], 1200, 'Error') } catch (error) { failed = String(error).includes('resolución') }
      assert(failed, 'No se aplicó el límite de memoria por hoja')
      assert(document.querySelectorAll('iframe').length === framesBefore, 'Un error dejó iframes de exportación')
    } finally { window.fetch = originalFetch }
  })
  await test('PDF con catálogo multivariante: solicita solo glifos usados una vez para seis hojas, nunca el catálogo', async () => {
    const { buildDirectPdf } = await import('../../src/helpers/directPdfExport')
    const { withExportDocument } = await import('../../src/helpers/browserExportResources')
    const variants = '100;200;300;400;500;600;700;800;900'
    const catalogue = `https://fonts.googleapis.com/css2?${new URLSearchParams({ family: `Inter:wght@${variants}` })}&${new URLSearchParams({ family: `Noto Sans SC:wght@${variants}` })}`
    const pages = Array.from({ length: 6 }, (_, index) => ({ index, width: 50, height: 50,
      html: `<html><head><link rel="stylesheet" href="${catalogue.replaceAll('&', '&amp;')}"></head><body><main class="export-page"><div class="export-piece" style="width:50mm;height:50mm"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><text font-family="Inter" font-weight="${index === 5 ? 700 : 400}" x="10" y="30">¡Menú café ñ €! ${index}</text></svg></div></main></body></html>` }))
    const originalFetch = window.fetch
    const requests: string[] = []
    window.fetch = (input, init) => { requests.push(String(input)); return originalFetch(input, init) }
    try {
      const pdf = await buildDirectPdf(pages, 72, 'Catálogo grande')
      assert((await pdf.text()).match(/\/MediaBox/g)?.length === 6, 'No generó las seis hojas')
      const cssRequests = requests.filter((url) => url.startsWith('https://fonts.googleapis.com/'))
      assert(cssRequests.length === 1, `Descargó CSS por hoja o variante: ${cssRequests.length}`)
      const query = new URL(cssRequests[0]).searchParams
      assert(query.getAll('family').length === 1 && !cssRequests[0].includes('Noto'), 'Descargó fuentes no usadas')
      assert(query.get('text')?.includes('ñ') && query.get('text')?.includes('5') && query.get('text')!.length < 40, 'No congeló los glifos de todas las hojas')
      assert(requests.length <= 3, `Descargó subconjuntos o variantes innecesarios: ${requests.length} solicitudes`)
      await withExportDocument(pages[0].html, { width: 200, height: 200 }, async (doc) => {
        assert(doc.querySelectorAll('link[rel="stylesheet"]').length === 0, 'El iframe vuelve a cargar el catálogo de fuentes')
      }, { skipFontLoading: true })
    } finally { window.fetch = originalFetch }
  })
  await test('PDF corta una fuente sobredimensionada durante el streaming y cancela el cuerpo', async () => {
    const { buildDirectPdf } = await import('../../src/helpers/directPdfExport')
    const originalFetch = window.fetch
    let requests = 0, cancelled = false, emitted = 0
    window.fetch = async () => {
      requests++
      if (requests === 1) return new Response('@font-face{font-family:Inter;src:url(https://fixture.test/font.woff2)}')
      return new Response(new ReadableStream<Uint8Array>({
        pull(controller) { emitted++; controller.enqueue(new Uint8Array(1_000_000)) },
        cancel() { cancelled = true },
      }))
    }
    const page = { index: 0, width: 50, height: 50, html: '<svg><text font-family="Inter">Menú</text></svg>' }
    try {
      let message = ''
      try { await buildDirectPdf([page], 72, 'Error') } catch (error) { message = String(error) }
      assert(message.includes('memoria'), 'No detectó el exceso antes de decodificar la fuente')
      assert(cancelled && requests === 2 && emitted <= 4, 'Continuó descargando después de alcanzar el límite')
    } finally { window.fetch = originalFetch }
  })
  await test('PDF cancelable: aborta la petición pendiente, bloquea exportaciones simultáneas y permite reintentar', async () => {
    const { buildDirectPdf } = await import('../../src/helpers/directPdfExport')
    const originalFetch = window.fetch
    const controller = new AbortController()
    const page = { index: 0, width: 50, height: 50, html: '<svg><text font-family="Inter">Menú</text></svg>' }
    let started!: () => void
    const pending = new Promise<void>((resolve) => { started = resolve })
    let aborted = false
    window.fetch = (_input, init) => new Promise((_resolve, reject) => {
      const signal = init!.signal!
      signal.addEventListener('abort', () => { aborted = true; reject(signal.reason) }, { once: true })
      started()
    })
    const first = buildDirectPdf([page], 72, 'Cancelado', { signal: controller.signal }).catch((error: Error) => error)
    try {
      await pending
      let message = ''
      try { await buildDirectPdf([page], 72, 'Duplicado') } catch (error) { message = String(error) }
      assert(message.includes('Ya hay un PDF'), 'Permitió dos PDF simultáneos')
      controller.abort()
      const error = await first
      assert(aborted && error instanceof Error && error.name === 'AbortError', 'Cancelar no detuvo la petición pendiente')
      window.fetch = async () => new Response('', { status: 404 })
      try { await buildDirectPdf([page], 72, 'Reintento') } catch (error) { message = String(error) }
      assert(message.includes('fuente') && !message.includes('Ya hay'), 'La cancelación dejó bloqueada una exportación nueva')
    } finally { controller.abort(); await first; window.fetch = originalFetch }
  })
  await test('Cancelar exportación desde la pantalla termina la carga sin descargar ni mostrar éxito', async () => {
    const originalFetch = window.fetch
    const originalClick = HTMLAnchorElement.prototype.click
    let downloads = 0
    HTMLAnchorElement.prototype.click = () => { downloads++ }
    let started!: () => void
    const pending = new Promise<void>((resolve) => { started = resolve })
    window.fetch = (_input, init) => new Promise((_resolve, reject) => {
      init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason), { once: true })
      started()
    })
    try {
      await mount({ source: pagedDesign, products: paginatedProducts, load: async () => pagedConfig })
      await click('Imprimible')
      await click('Continuar')
      await click('Descargar')
      await pending
      assert(text().includes('Preparando fuentes del PDF'), 'No mostró progreso de fuentes')
      await click('Cancelar exportación')
      assert(!Array.from(host.querySelectorAll('button')).some((node) => node.textContent?.includes('Cancelar exportación')) && !button('Descargar').disabled, 'Cancelar dejó la UI bloqueada')
      assert(!host.querySelector('[role="alert"]'), 'Cancelar se mostró como un fallo')
      assert(downloads === 0, 'Cancelar inició una descarga')
    } finally { window.fetch = originalFetch; HTMLAnchorElement.prototype.click = originalClick }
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
