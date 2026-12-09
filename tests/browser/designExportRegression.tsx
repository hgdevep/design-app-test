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
  const found = Array.from(host.querySelectorAll('button')).find((node) => node.textContent?.includes(label))
  assert(found, `No existe el botón ${label}: ${text()}`)
  return found
}
async function click(label: string) {
  const node = button(label)
  assert(!node.disabled, `El botón ${label} está deshabilitado`)
  await act(async () => { node.click() })
}
function withSnapshot(configuration: TemplateExportConfiguration | null): Design {
  return { ...design, previewDocument: {
    version: 1, templateDocument: canvas, document: canvas, sampleData: {},
    configuration: { name: design.name, description: '', categoryId: design.categoryId, modality: 'BOTH', hasInventory: false, inventoryType: null, uniqueProductService: false, uniqueItemType: null, exportConfiguration: configuration },
  } }
}

export function Harness({ source = design, load, startInPreview = false }: {
  source?: Design; load: (templateId: string) => Promise<TemplateExportConfiguration | null>; startInPreview?: boolean
}) {
  const [preview, setPreview] = useState(startInPreview)
  const result = useFetch(() => load(source.templateId ?? ''), { enabled: true, cacheKey: `${source.id}:${source.templateId}` })
  const exportDesign = withTemplateExportConfiguration(source, result.data)
  const common = { design: exportDesign, products: [], branding, isLoadingConfiguration: result.isLoading, configurationError: result.error, onRetryConfiguration: result.refetch }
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
    assert(text().includes('Consultando configuración'), 'No mostró el estado de carga')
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
    const size = Array.from(host.querySelectorAll('select')).find((node) => Array.from(node.options).some((option) => option.value === 'TABLOID'))
    assert(size, 'No aparecieron los tamaños de la tabla')
    assert(Array.from(size.options).some((option) => option.value === 'LETTER'), 'Falta Carta')
    await act(async () => { size.value = 'TABLOID'; size.dispatchEvent(new Event('change', { bubbles: true })) })
    await click('Continuar')
    assert(text().includes('279.4 × 431.8'), 'El resumen no respetó Tabloide')
    assert(!button('Abrir impresión / PDF').disabled, 'La descarga valida un snapshot vacío en vez de la tabla')
    await click('Vista previa')
    assert(host.querySelector('iframe')?.srcdoc.includes('@page{size:279.4mm 431.8mm'), 'El renderer no recibió la misma configuración')
  })
  await test('imagen usa los tipos/tamaño de la fila y la vista previa permite volver al formulario', async () => {
    await mount({ load: async () => config })
    await click('Imagen')
    assert(text().includes('PNG') && text().includes('WEBP') && text().includes('1080 × 1080'), 'Faltan formatos o lienzo de imagen')
    await click('Vista previa')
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
    assert(!button('Descargar imagen').disabled, 'La salida social no se habilitó')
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
    assert(text().includes('Consultando configuración'), 'Preview no esperó la carga')
    await act(async () => { request.resolve(config) })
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
  // Leave the reproduced screen visible, with the fixed three cards, for inspection.
  await mount({ load: async () => config, source: withSnapshot(createTemplateExportConfiguration()) })
  document.title = results.every((result) => result.passed) ? 'PASS — regresión de exportación' : 'FAIL — regresión de exportación'
  return results
}

Object.assign(window, { designExportRegression: run() })
