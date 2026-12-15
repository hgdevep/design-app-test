import { createRoot } from 'react-dom/client'
import { createRef } from 'react'
import type Konva from 'konva'
import type { Design } from '../../src/data/entities/Design'
import type { BusinessProfile } from '../../src/data/entities/BusinessProfile'
import type { DesignQrTarget } from '../../src/data/entities/DesignQrCode'
import type { DesignTemplate, TemplateDocument } from '../../src/data/entities/DesignTemplate'
import type { TemplateExportConfiguration } from '../../src/data/entities/TemplateExportConfiguration'
import { parseTemplateDocument } from '../../src/helpers/templateDocument'
import { createPrintConfiguration, createTableTentConfiguration, PAPER_SIZES } from '../../src/helpers/templateExportConfiguration'
import { createExportConfiguration } from '../../src/helpers/designExport'
import { buildExportPages } from '../../src/helpers/designExportDocument'
import { buildDirectPdf } from '../../src/helpers/directPdfExport'
import { collectPdfPrintVectors } from '../../src/helpers/pdfPrintVectors'
import { getDesignQrBlocker, qrGeometry, qrSvgContent } from '../../src/helpers/designQrCode'
import { buildDesignArtwork } from '../../src/helpers/designDocument'
import { BasicEditor } from '../../src/ui/pages/BasicEditor/BasicEditor'
import { CreateKitSheet } from '../../src/ui/pages/DesignsPage/CreateKitSheet'
import { CreateDesignSheet } from '../../src/ui/pages/DesignsPage/CreateDesignSheet'
import { EditorCanvas } from '../../src/ui/pages/AdminEditor/components/EditorCanvas'
import { LayerInspector } from '../../src/ui/pages/AdminEditor/components/LayerInspector'
import { DesignExportPage } from '../../src/ui/pages/DesignsPage/DesignExportPage'
import '../../src/index.css'

const checks: string[] = []
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function until(predicate: () => boolean, label: string) {
  const end = Date.now() + 6000
  while (!predicate()) { if (Date.now() > end) throw new Error(`Timeout: ${label}`); await frame() }
  await frame()
}
function check(value: unknown, label: string) { if (!value) throw new Error(label); checks.push(label) }
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((entry) => entry.textContent?.trim() === text)!
const buttonLike = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((entry) => entry.textContent?.replace(/\s+/g, ' ').includes(text))!
const source = parseTemplateDocument({
  version: 1, width: 1000, height: 1400, background: '#223344',
  layers: [{ id: 'qr', type: 'qrCode', src: '{{design.qrCode}}', x: 300, y: 700, width: 400, height: 400 }],
})
const print: TemplateExportConfiguration = {
  version: 1, print: {
    ...createPrintConfiguration(), layouts: ['TABLE_TENT'], tableTent: createTableTentConfiguration(),
    sizes: { presets: [{ id: 'FACE', name: 'Cara 100 × 140', width: 100, height: 140 }], allowCustom: true, min: 10, max: 500 },
    sheet: { sizes: [PAPER_SIZES.find((size) => size.id === 'TABLOID')!], marginMm: 5, gapMm: 3 },
    bleedMm: 3, safeZoneMm: 5, cropMarks: 'REQUIRED',
  }, image: null, social: { story: false, post: false },
}
const branding = { fonts: [], colors: [], businessName: '', typography: { titleFontId: null, subtitleFontId: null, bodyFontId: null },
  publicOrigin: import.meta.env.VITE_ENVIRONMENT === 'development' ? 'http://localhost:5173' : 'https://app.example.test' }
const target: DesignQrTarget = { id: 'target', name: 'Menú elegido', publicCode: 'menu-elegido', modality: 'DIGITAL', status: 'ACTIVE' }
const design = {
  id: 'source', publicCode: 'hablador', name: 'Hablador de prueba', businessId: 'business', businessSlug: 'local', categoryId: 'category',
  modality: 'PHYSICAL', status: 'ACTIVE', document: source, previewDocument: null,
  hasInventory: false, uniqueProductService: false, inventoryType: null, uniqueItemType: null,
  publishedTemplateExportConfiguration: print, qrCode: { code: '2612150918192001', targetId: target.id, target, lockedByKit: false, kitId: null },
} as Design & { document: TemplateDocument }
const business = { id: 'business', name: 'Local', availableFonts: [], resources: [],
  visualIdentity: { colors: [], logoUrl: null, typography: { titleFontId: null, subtitleFontId: null, bodyFontId: null } },
} as unknown as BusinessProfile
const root = createRoot(document.getElementById('fixture')!)
let binding = design.qrCode
let documentState = { ...source, layers: [...source.layers, { id: 'title', type: 'text' as const, x: 100, y: 100, width: 800, text: 'Una cara', fontSize: 40, fontRole: 'title' as const }] }
const saved: TemplateDocument[] = []
let queryCount = 0, failQuery = true, failSave = true, saveCount = 0, publicPreviews = 0
const loadTargets = async (_search: string, page: number) => {
  queryCount++
  if (failQuery) { failQuery = false; throw new Error('Consulta simulada fallida') }
  if (page) return [target]
  return [
    { ...target, id: 'draft', name: 'Borrador no público', status: 'DRAFT' as const },
    ...Array.from({ length: 19 }, (_, i) => ({ ...target, id: `menu-${i}`, name: `Menú ${i}` })),
  ]
}
function renderEditor() {
  root.render(<BasicEditor design={{ ...design, document: documentState, qrCode: binding }} business={business} products={[]} inventoryItems={[]} loadQrTargets={loadTargets}
    onSaveQrTarget={async (id, externalUrl) => {
      saveCount++
      if (failSave) { failSave = false; throw new Error('Guardado simulado fallido') }
      binding = { code: externalUrl ? '2612150918192101' : '2612150918192001', targetId: id || null,
        target: externalUrl ? null : target, redirectUrl: externalUrl, lockedByKit: false, kitId: null }; renderEditor()
    }}
    onSave={async (value) => { saved.push(structuredClone(value)); documentState = value }}
    onSaveInventory={async () => {}} onSavePaymentMethodsVisibility={async () => {}} onSaveOrderRequests={async () => {}}
    onBack={() => {}} onPreview={() => { publicPreviews++ }} onExport={() => {}} />)
}
async function loadedFrame(html: string) {
  const iframe = document.createElement('iframe')
  iframe.title = 'Molde de producción'
  iframe.style.cssText = 'width:1060px;height:1640px;border:1px solid black'
  const loaded = new Promise<void>((resolve) => { iframe.onload = () => resolve() })
  iframe.srcdoc = html
  document.getElementById('print-fixture')!.append(iframe)
  await loaded
  return iframe
}
async function jpegOf(pdf: Blob) {
  const bytes = new Uint8Array(await pdf.arrayBuffer())
  let start = -1
  for (let i = 0; i < bytes.length - 2; i++) if (bytes[i] === 255 && bytes[i + 1] === 216 && bytes[i + 2] === 255) { start = i; break }
  for (let i = start + 3; start >= 0 && i < bytes.length - 1; i++) if (bytes[i] === 255 && bytes[i + 1] === 217) {
    return createImageBitmap(new Blob([bytes.slice(start, i + 2)], { type: 'image/jpeg' }))
  }
  throw new Error('No se encontró el fondo raster del PDF')
}
async function run() {
  if (import.meta.env.VITE_ENVIRONMENT === 'development') {
    const localSvg = buildDesignArtwork(design, { publicOrigin: 'http://localhost:5173' })
    check(localSvg.includes('data-qr-payload="http://localhost:5173/q/2612150918192001"') && !localSvg.includes('data-qr-placeholder'), 'En desarrollo se renderiza el QR HTTP de localhost con código generado, no un marcador vacío')
    check(getDesignQrBlocker(design, 'http://localhost:5173') === null, 'El QR localhost permite preparar la exportación durante las pruebas locales')
  }
  const payload = 'https://example.org/v/qr-transparente'
  const qrSvg = qrSvgContent(payload), side = qrSvg.size * 4
  const canvas = document.createElement('canvas')
  canvas.width = side; canvas.height = side
  const svgImage = new Image()
  const objectUrl = URL.createObjectURL(new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="0 0 ${qrSvg.size} ${qrSvg.size}">${qrSvg.content}</svg>`], { type: 'image/svg+xml' }))
  try {
    svgImage.src = objectUrl
    await svgImage.decode()
    const context = canvas.getContext('2d')!
    context.drawImage(svgImage, 0, 0)
    check(context.getImageData(6, 6, 1, 1).data[3] === 0, 'Los huecos del QR SVG son transparentes, no blancos')
    check([...context.getImageData(2, 2, 1, 1).data].join() === '0,0,0,255', 'El QR empieza en el borde con módulos negros, sin padding')
  } finally { URL.revokeObjectURL(objectUrl); canvas.width = 0; canvas.height = 0 }
  const stageRef = createRef<Konva.Stage>()
  let qrDocument: TemplateDocument = { ...source, width: side, height: side, background: '#9361E8',
    layers: [{ ...source.layers[0], x: 0, y: 0, width: side, height: side }] }
  let selectedQr: string | null = null
  const patchQr = (patch: Partial<TemplateDocument['layers'][number]>) => {
    qrDocument = { ...qrDocument, layers: [{ ...qrDocument.layers[0], ...patch }] }
    renderQrEditor()
  }
  const renderQrEditor = () => root.render(<>
    <EditorCanvas document={qrDocument} sampleData={{ design: { qrCode: payload } }} selectedId={selectedQr}
      onSelect={(id) => { selectedQr = id; renderQrEditor() }} onPatch={(_id, patch) => patchQr(patch)} stageRef={stageRef} scale={1} preview />
    {selectedQr && <LayerInspector layer={qrDocument.layers[0]} document={qrDocument} sampleData={{}} onPatch={patchQr}
      onDelete={() => {}} onDuplicate={() => {}} onAlign={() => {}} onImageUpload={() => {}} />}
  </>)
  renderQrEditor()
  await until(() => Boolean(stageRef.current?.findOne((node: Konva.Node) => node.getAttr('sourceId') === 'qr')), 'QR authoring canvas')
  const captured = stageRef.current!.toCanvas()
  check([...captured.getContext('2d')!.getImageData(6, 6, 1, 1).data].join() === '147,97,232,255',
    'Konva y PNG dejan ver el fondo del diseño entre módulos, sin cuadro blanco')
  check([...captured.getContext('2d')!.getImageData(2, 2, 1, 1).data].join() === '0,0,0,255',
    'Konva dibuja la misma matriz compacta sin margen')
  captured.width = 0; captured.height = 0
  stageRef.current!.findOne((node: Konva.Node) => node.getAttr('sourceId') === 'qr')!.fire('click', {}, true)
  await until(() => Boolean(button('Fondo transparente') || [...document.querySelectorAll('label')].some((node) => node.textContent?.includes('Usar color de fondo'))), 'QR properties')
  const backgroundToggle = [...document.querySelectorAll('label')].find((node) => node.textContent?.includes('Usar color de fondo'))!.querySelector<HTMLInputElement>('input')!
  check(!backgroundToggle.checked, 'Seleccionar un QR ofrece fondo opcional, transparente por defecto')
  backgroundToggle.click()
  await until(() => qrDocument.layers[0].qrBackgroundColor === '#ffffff', 'white QR background')
  const sampleQrGap = () => {
    const capture = stageRef.current!.toCanvas()
    const pixel = [...capture.getContext('2d')!.getImageData(6, 6, 1, 1).data].join()
    capture.width = 0; capture.height = 0
    return pixel
  }
  check(sampleQrGap() === '255,255,255,255', 'Activar el fondo pinta blanco detrás de los módulos en el editor')
  const picker = [...document.querySelectorAll('label')].find((node) => node.querySelector('span')?.textContent === 'Color de fondo del QR')!.querySelector<HTMLInputElement>('input')!
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(picker, '#faeec0')
  picker.dispatchEvent(new Event('input', { bubbles: true }))
  await frame()
  picker.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  await until(() => qrDocument.layers[0].qrBackgroundColor === '#faeec0', 'custom QR background')
  check(sampleQrGap() === '250,238,192,255', 'El selector aplica el color elegido sin cambiar los módulos negros')
  check(parseTemplateDocument(JSON.parse(JSON.stringify(qrDocument))).layers[0].qrBackgroundColor === '#faeec0',
    'El color de fondo se conserva al guardar y volver a importar el JSON')
  button('Fondo transparente').click()
  await until(() => qrDocument.layers[0].qrBackgroundColor === '', 'clear QR background')
  check(sampleQrGap() === '147,97,232,255', 'Fondo transparente elimina el color y vuelve a mostrar el diseño')
  renderEditor()
  await until(() => Boolean(document.querySelector('.be-artwork-mobile text')), 'editor')
  const title = document.querySelector<SVGTextElement>('.be-artwork-mobile [data-source-id=title] text')!
  check(title.getAttribute('font-size') === '40', 'El hablador conserva el tamaño tipográfico de impresión en móvil')
  const qr = document.querySelector('.be-artwork-reference [data-qr-code], .be-artwork-reference [data-qr-placeholder]')!
  qr.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await until(() => Boolean(buttonLike('Menú elegido')), 'QR destination sheet')
  buttonLike('Menú elegido').click()
  await until(() => document.body.textContent!.includes('Consulta simulada fallida'), 'query error')
  button('Reintentar consulta').click()
  await until(() => Boolean(button('Cargar más')), 'target catalog')
  check(buttonLike('Borrador no público').disabled, 'Los borradores digitales se muestran pero no se pueden seleccionar')
  button('Cargar más').click()
  await until(() => Boolean(buttonLike('Menú elegidoSeleccionado')), 'pagination')
  buttonLike('Menú elegidoSeleccionado').click()
  await until(() => Boolean(button('Vincular QR')), 'destination sheet after selection')
  button('Vincular QR').click()
  await until(() => document.body.textContent!.includes('Guardado simulado fallido'), 'save failure')
  check(!document.querySelector('[aria-labelledby=full-sheet-menu-title]'), 'El error de guardado conserva la vinculación sin cerrar el sheet')
  buttonLike('Menú elegido').click()
  await until(() => Boolean(button('Cargar más')), 'reopen selector')
  button('Cargar más').click()
  await until(() => Boolean(buttonLike('Menú elegidoSeleccionado')), 'reopen selector')
  buttonLike('Menú elegidoSeleccionado').click()
  await until(() => Boolean(document.querySelector('.be-qr-target-menu')), 'selected target returns to QR sheet')
  check(Boolean(button('Vincular QR')) && !document.querySelector('[aria-labelledby=full-sheet-menu-title]'), 'Seleccionar un diseño no guarda hasta confirmar Vincular QR')
  button('Vincular QR').click()
  await until(() => !document.querySelector('.be-qr-target-menu'), 'selection saved')
  check(saveCount === 2 && binding?.targetId === target.id, 'Se guarda el destino y el reintento no duplica la selección')
  button('Textos').click()
  await until(() => Boolean(button('Interlineado')), 'text settings')
  button('Interlineado').click()
  await frame()
  document.querySelector<HTMLButtonElement>('[aria-label="Aumentar interlineado de títulos"]')!.click()
  await until(() => saved.some((item) => Boolean(item.brandOverrides?.textLineHeights?.title)), 'save after QR')
  check(true, 'Vincular el QR no congela el autoguardado del resto del editor')
  document.querySelector<HTMLButtonElement>('[aria-label="Cerrar Textos"]')!.click()
  binding = { code: '2612150918192001', targetId: target.id, target, lockedByKit: true, kitId: 'kit' }; renderEditor()
  await frame()
  const before = queryCount
  document.querySelector('.be-artwork-reference [data-qr-code], .be-artwork-reference [data-qr-placeholder]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await until(() => Boolean(buttonLike('Menú elegido')), 'editable kit QR')
  buttonLike('Menú elegido').click()
  await until(() => Boolean(document.querySelector('input[aria-label="Buscar diseño digital"]')), 'digital selector')
  check(queryCount > before && !document.body.textContent!.includes('Destino obligatorio de este kit.'), 'El destino inicial de kit permite consultar y seleccionar alternativas')
  button('Enlace').click()
  await until(() => Boolean(document.querySelector('.be-qr-target-menu input[type=url]')), 'external URL')
  const external = document.querySelector<HTMLInputElement>('.be-qr-target-menu input[type=url]')!
   check(external.value === 'https://' && button('Vincular QR').disabled, 'El enlace externo comienza con https:// y no permite guardar sin dominio')
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(external, 'https://example.com/menu')
  external.dispatchEvent(new Event('input', { bubbles: true }))
   await until(() => !button('Vincular QR').disabled, 'valid external URL')
   button('Vincular QR').click()
  await until(() => !document.querySelector('.be-qr-target-menu'), 'external saved')
  check(binding?.targetId === null && binding.redirectUrl === 'https://example.com/menu', 'La vinculación acepta enlace externo y conserva el valor guardado')
  document.querySelector('.be-artwork-reference [data-qr-code]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await until(() => document.querySelector<HTMLInputElement>('.be-qr-target-menu input[type=url]')?.value === 'https://example.com/menu', 'external reopened')
  check(Boolean(document.querySelector('.be-artwork-reference [data-qr-payload$="/q/2612150918192101"]')), 'El arte usa /q/código nuevo, nunca la URL externa directamente')
  document.querySelector('.be-qr-target-menu')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await until(() => !document.querySelector('.be-qr-target-menu'), 'escape')
  check(document.body.style.overflow !== 'hidden', 'Cerrar el sheet restaura el scroll')
  button('Más').click()
  await until(() => Boolean(button('Configuración')), 'more options')
  check(!button('Vista previa') && publicPreviews === 0, 'El hablador físico no ofrece Vista previa ni abre un enlace público inexistente')

  // Kit creation uses one request token across an error/retry.
  const tokens: string[] = []
  const kitTemplate = { id: 'kit-template', name: 'Kit gastronómico', description: '', templateIds: ['source', 'target'], qrTargets: { source: 'target' }, createdAt: '', updatedAt: '' }
  root.render(<CreateKitSheet load={async () => [kitTemplate]} onClose={() => {}} onCreate={async (_id, token) => { tokens.push(token); if (tokens.length === 1) throw new Error('Reintenta crear el kit') }} />)
  await until(() => Boolean(button('Crear para mi negocio')), 'kit catalog')
  button('Crear para mi negocio').click()
  await until(() => document.body.textContent!.includes('Reintenta crear el kit'), 'kit create failure')
  button('Crear para mi negocio').click()
  await until(() => tokens.length === 2 && !button('Crear para mi negocio').disabled, 'kit retry')
  check(tokens[0] === tokens[1], 'Crear kit reutiliza la solicitud idempotente después de un error')
  const individualTokens: string[] = []
  const individualTemplate = { id: 'individual-template', name: 'Hablador individual', description: '', modality: 'PHYSICAL' } as DesignTemplate
  root.render(<CreateDesignSheet load={async () => [individualTemplate]} onClose={() => {}} onCreate={async (_id, token) => {
    individualTokens.push(token); if (individualTokens.length === 1) throw new Error('Reintenta crear el diseño')
  }} />)
  await until(() => document.body.textContent!.includes('Hablador individual') && Boolean(button('Crear para mi negocio')), 'individual template catalog')
  button('Crear para mi negocio').click()
  await until(() => document.body.textContent!.includes('Reintenta crear el diseño'), 'individual retry error')
  button('Crear para mi negocio').click()
  await until(() => individualTokens.length === 2 && !button('Crear para mi negocio').disabled, 'individual retry')
  check(individualTokens[0] === individualTokens[1], 'Crear un hablador individual también conserva su solicitud en los reintentos')
  const fixtureUrl = window.location.href
  window.history.replaceState({}, '', `${window.location.pathname}?step=2`)
  root.render(<DesignExportPage design={design} products={[]} branding={branding}
    onBack={() => {}} onViewPreview={() => {}} onExportComplete={() => {}} />)
  await until(() => Boolean(document.querySelector('[role=switch][aria-label="Llenar el papel con copias del hablador"]')), 'table-tent switch')
  const fillSheet = document.querySelector<HTMLButtonElement>('[role=switch][aria-label="Llenar el papel con copias del hablador"]')!
  check(fillSheet.getAttribute('aria-checked') === 'false', 'Repetir habladores se presenta como switch desactivado por defecto')
  fillSheet.click()
  await until(() => fillSheet.getAttribute('aria-checked') === 'true', 'fill sheet enabled')
  fillSheet.click()
  await until(() => fillSheet.getAttribute('aria-checked') === 'false', 'fill sheet disabled')
  check(!document.body.textContent!.includes('QR y marcas vectoriales, arte a'), 'El formulario omite el párrafo técnico de QR y marcas')
  window.history.replaceState({}, '', fixtureUrl)
  root.unmount()

  const config = createExportConfiguration(print, 'PRINT_PDF')
  const original = JSON.stringify(design.document)
  const pages = buildExportPages(design, [], config, [], undefined, branding)
  const preview = await loadedFrame(pages[0].html)
  const doc = preview.contentDocument!
  const vectors = collectPdfPrintVectors(doc)
  const faces = [...doc.querySelectorAll<SVGSVGElement>('svg[data-tent-face]')]
  const transform = faces[0].getScreenCTM()!
  check(faces.length === 2 && Math.abs(Math.hypot(transform.a, transform.b) * faces[0].viewBox.baseVal.width * 25.4 / 96 - 100) < 0.01, 'El molde muestra dos caras de 100 mm a escala 1:1')
  check(vectors.filter((item) => item.kind === 'line').length === 23, 'Corte y hendido conservan marcas exteriores y completan el contorno y los dobleces')
  check(doc.querySelectorAll('[data-print-guide=outline]').length === 6 && doc.querySelectorAll('[data-print-guide=crease]').length === 3,
    'Cada molde lleva contorno continuo y tres guías de doblez prolongadas hasta el margen blanco')
  check(vectors.filter((item) => item.kind === 'line' && item.dashed).length === 9
    && vectors.filter((item) => item.kind === 'line' && !item.dashed).length === 14,
    'El PDF distingue corte continuo de doblez discontinuo, también en el margen blanco')
  check(vectors.filter((item) => item.kind === 'line' && item.stroke === '#ffffff').length === 5
    && vectors.filter((item) => item.kind === 'line').every((item) => Math.abs(item.width - 0.0882) < 0.0001),
    'Las guías sobre fondo oscuro conservan blanco y grosor fino al pasarlas a vectores PDF')
  const qrNodes = [...doc.querySelectorAll('[data-qr-code]')]
  const expectedRuns = qrNodes.reduce((sum, node) => sum + qrGeometry(node.getAttribute('data-qr-payload')!).runs.length, 0)
  check(qrNodes.length === 2 && qrNodes.every((node) => !node.querySelector('rect'))
    && vectors.filter((item) => item.kind === 'polygon').length === expectedRuns,
    'Ambos QR solo dibujan módulos negros vectoriales, sin fondo blanco ni margen añadido')
  const withBackground = { ...design, document: { ...source, layers: [{ ...source.layers[0], qrBackgroundColor: '#faeec0' }] } }
  const backgroundPages = buildExportPages(withBackground, [], config, [], undefined, branding)
  const backgroundFrame = await loadedFrame(backgroundPages[0].html)
  const backgroundVectors = collectPdfPrintVectors(backgroundFrame.contentDocument!)
  check(backgroundFrame.contentDocument!.querySelectorAll('[data-qr-background][fill="#faeec0"]').length === 2
    && backgroundVectors.filter((item) => item.kind === 'polygon' && item.fill === '#faeec0').length === 2,
    'La exportación conserva el fondo elegido en ambas caras y en los vectores PDF')
  const firstBacking = backgroundVectors.findIndex((item) => item.kind === 'polygon' && item.fill === '#faeec0')
  check(firstBacking >= 0 && backgroundVectors[firstBacking + 1].kind === 'polygon'
    && (backgroundVectors[firstBacking + 1] as { fill: string }).fill === '#000000', 'En PDF se pinta primero el fondo y después los módulos negros')
  const coloredPdf = await buildDirectPdf(backgroundPages, 72, 'QR con fondo personalizado')
  check(coloredPdf.type === 'application/pdf' && coloredPdf.size > 1000, 'El PDF real admite un QR con fondo personalizado')
  backgroundFrame.remove()
  const pdf = await buildDirectPdf(pages, 300, 'Hablador triangular de prueba')
  const bytes = new Uint8Array(await pdf.arrayBuffer()), text = new TextDecoder('latin1').decode(bytes)
  check(/\/MediaBox \[0 0 792(?:\.0*)? 1224(?:\.0*)?\]/.test(text), 'El PDF real conserva Tabloide de 279,4 × 431,8 mm')
  let vectorFills = 0, whiteStrokes = 0
  for (const match of text.matchAll(/<<[^>]*\/Filter \/FlateDecode[^>]*>>\s*stream\r?\n/g)) {
    const length = Number(match[0].match(/\/Length (\d+)/)?.[1])
    if (!length) continue
    const start = match.index! + match[0].length
    const decoded = await new Response(new Blob([bytes.slice(start, start + length)]).stream().pipeThrough(new DecompressionStream('deflate'))).text()
    vectorFills += (decoded.match(/\nf\b/g) ?? []).length
    whiteStrokes += (decoded.match(/(?:^|\n)1(?:\.0*)? G\n/g) ?? []).length
  }
  check(vectorFills > 100, 'El PDF contiene las formas vectoriales de los QR, no solo una fotografía de la hoja')
  check(whiteStrokes >= 5, 'El PDF real imprime también el borde y los dobleces blancos sobre el fondo oscuro')
  const image = await jpegOf(pdf)
  check(image.width === 3300 && image.height === 5100, 'El fondo del PDF mantiene los 300 ppp en todo el pliego')
  const raster = document.createElement('canvas')
  raster.width = image.width; raster.height = image.height
  const context = raster.getContext('2d')!
  context.drawImage(image, 0, 0); image.close()
  const region = vectors.find((item) => item.kind === 'polygon')!
  const center = region.points.reduce((sum, p) => ({ x: sum.x + p.x / 4, y: sum.y + p.y / 4 }), { x: 0, y: 0 })
  const pixel = context.getImageData(Math.round(center.x / 25.4 * 300), Math.round(center.y / 25.4 * 300), 1, 1).data
  check(Math.abs(pixel[0] - 34) < 5 && Math.abs(pixel[1] - 51) < 5 && Math.abs(pixel[2] - 68) < 5, 'El QR se excluye del JPEG y se imprime por separado como vector')
  raster.width = 0; raster.height = 0
  check(JSON.stringify(design.document) === original, 'Exportar no duplica ni modifica el documento guardado de una cara')
  for (const [side, x, expected] of [[40, 300, 'pequeño'], [400, 0, 'zona']] as const) {
    const bad = { ...design, document: { ...source, layers: [{ ...source.layers[0], width: side, height: side, x }] } }
    const badPage = buildExportPages(bad, [], config, [], undefined, branding)
    const badFrame = await loadedFrame(badPage[0].html)
    let message = ''
    try { collectPdfPrintVectors(badFrame.contentDocument!) } catch (cause) { message = (cause as Error).message }
    check(message.includes(expected), `Preflight rechaza un QR fuera de especificación: ${expected}`)
    badFrame.remove()
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(pdf); link.download = 'hablador-prueba-local.pdf'; link.textContent = 'Descargar PDF de prueba local'
  document.getElementById('results')!.after(link)
  document.getElementById('results')!.textContent = `PASS ${checks.length}\n${checks.join('\n')}`
  document.getElementById('results')!.dataset.passed = 'true'
}
void run().catch((error) => {
  document.getElementById('results')!.textContent = `FAIL\n${checks.join('\n')}\n${error.stack}`
  document.getElementById('results')!.dataset.passed = 'false'
  console.error(error)
})
