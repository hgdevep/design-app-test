import { createRoot } from 'react-dom/client'
import { createRef } from 'react'
import type Konva from 'konva'
import type { Design } from '../../src/data/entities/Design'
import type { TemplateDocument } from '../../src/data/entities/DesignTemplate'
import type { TemplateExportConfiguration } from '../../src/data/entities/TemplateExportConfiguration'
import type { DesignExportConfiguration } from '../../src/data/entities/DesignExport'
import { createStickerPrintConfiguration } from '../fixtures/stickerPresets'
import { createExportConfiguration } from '../../src/helpers/designExport'
import { buildExportPages } from '../../src/helpers/designExportDocument'
import { buildDesignArtwork } from '../../src/helpers/designDocument'
import { buildDirectPdf } from '../../src/helpers/directPdfExport'
import { collectPdfPrintVectors } from '../../src/helpers/pdfPrintVectors'
import { preflightFlatPrint } from '../../src/helpers/flatPrintPreflight'
import { fitFlatPrintContent } from '../../src/helpers/flatPrintLayout'
import { prepareFlatPrintPreview } from '../../src/helpers/flatPrintPreview'
import { ExportPagePreview } from '../../src/ui/pages/DesignsPage/ExportPagePreview'
import { preparePrintLogoBounds } from '../../src/helpers/flatPrintBounds'
import { DesignExportPage } from '../../src/ui/pages/DesignsPage/DesignExportPage'
import { ExportConfigurationPanel } from '../../src/ui/pages/AdminEditor/components/ExportConfigurationPanel'
import { EditorCanvas } from '../../src/ui/pages/AdminEditor/components/EditorCanvas'
import { BasicEditor } from '../../src/ui/pages/BasicEditor/BasicEditor'
import type { BusinessProfile } from '../../src/data/entities/BusinessProfile'
import '../../src/index.css'

const results = document.getElementById('results')!, checks: string[] = []
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
function check(value: unknown, label: string) { if (!value) throw new Error(label); checks.push(label) }
async function until(predicate: () => boolean) {
  const end = Date.now() + 6000
  while (!predicate()) { if (Date.now() > end) throw new Error('Timeout de UI'); await frame() }
}
const caps: TemplateExportConfiguration = { version: 1, print: createStickerPrintConfiguration('CIRCLE'), image: null, social: { story: false, post: false } }
const source: TemplateDocument = { version: 1, width: 1000, height: 1000, background: '#eeddbb',
  layers: [{ id: 'qr', type: 'qrCode', src: '{{design.qrCode}}', x: 300, y: 300, width: 400, height: 400 },
    { id: 'name', type: 'text', text: 'MARCA', x: 200, y: 180, width: 600, fontFamily: 'Inter', fontSize: 60, align: 'center', fill: '#111111' }] }
const design = { id: 'sticker-local', businessId: 'local', businessSlug: 'local', name: 'Sticker de prueba', publicCode: 'sticker',
  modality: 'PHYSICAL', categoryId: 'any-category', hasInventory: false, inventoryType: null, uniqueItemType: null, uniqueProductService: false,
  document: source, previewDocument: null, publishedTemplateExportConfiguration: caps,
  qrCode: { code: '2612150918192001', targetId: 'target', lockedByKit: false, kitId: null, target: { id: 'target', name: 'Menú', publicCode: 'menu', modality: 'DIGITAL', status: 'ACTIVE' } },
} as Design
const branding = { fonts: [], colors: [], publicOrigin: 'https://example.test' }
const root = createRoot(document.getElementById('fixture')!)
async function load(html: string) {
  const iframe = document.createElement('iframe')
  iframe.style.cssText = 'width:1080px;height:850px;border:1px solid #ddd'
  const loaded = new Promise<void>((resolve) => { iframe.onload = () => resolve() })
  iframe.srcdoc = html
  document.getElementById('print-fixture')!.append(iframe)
  await loaded; await iframe.contentDocument!.fonts.ready
  return iframe
}
async function run() {
  let changed = caps
  root.render(<ExportConfigurationPanel value={caps} document={source} onChange={(v) => { changed = v }} />)
  await until(() => document.body.textContent!.includes('Configuración JSON'))
  check(!document.body.textContent!.includes('catálogo de medidas de stickers') && !document.body.textContent!.includes('Pieza plana ·'),
    'AdminEditor no ofrece catálogos ni activadores específicos de stickers')
  const json = document.querySelector<HTMLTextAreaElement>('.ae-json-field textarea')!
  const configuration = JSON.parse(json.value)
  configuration.print.flatArtwork.cornerRadiusMm = 2
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(json, JSON.stringify(configuration))
  json.dispatchEvent(new Event('input', { bubbles: true }))
  await frame()
  document.querySelector<HTMLButtonElement>('.ae-json-field button')!.click()
  await frame()
  check(changed.print?.flatArtwork?.cornerRadiusMm === 2 && caps.print?.flatArtwork?.cornerRadiusMm === 0,
    'La configuración física se modifica desde el JSON genérico sin inyectar moldes')
  const stageRef = createRef<Konva.Stage>()
  root.render(<EditorCanvas document={source} sampleData={{}} selectedId={null} onSelect={() => {}} onPatch={() => {}} stageRef={stageRef}
    scale={0.3} preview={false} printConfiguration={caps.print} />)
  await until(() => Boolean(stageRef.current && document.querySelector('[data-role=editor-guide]')))
  check(document.querySelector('[data-role=editor-guide]')?.getAttribute('viewBox') === '-3 -3 56 56'
    && stageRef.current!.getLayers().length === 2, 'Guías de corte, seguridad y sangrado fuera del Stage exportable')
  const business = { id: 'local', name: 'Local', availableFonts: [], resources: [],
    visualIdentity: { colors: [], logoUrl: null, typography: { titleFontId: null, subtitleFontId: null, bodyFontId: null } } } as unknown as BusinessProfile
  let saved = 0
  root.render(<BasicEditor design={design as Design & { document: TemplateDocument }} business={business} products={[]} inventoryItems={[]}
    onSave={async () => { saved++ }} onSaveInventory={async () => {}} onSavePaymentMethodsVisibility={async () => {}}
    onSaveOrderRequests={async () => {}} onBack={() => {}} onExport={() => {}} />)
  await until(() => Boolean(document.querySelector('.be-flat-artwork .be-canvas-scroll')))
  check(getComputedStyle(document.querySelector('.be-canvas-scroll')!).backgroundColor === 'rgb(245, 245, 243)'
    && document.querySelector('.be-artwork-reference svg')?.querySelector('clipPath[id$="-finished"]') && saved === 0,
    'BasicEditor distingue el contorno sobre neutral, sin guardar al abrir')
  const url = window.location.href
  window.history.replaceState({}, '', `${location.pathname}?step=2`)
  const selectableCaps: TemplateExportConfiguration = { ...caps, print: { ...caps.print!,
    shapes: ['SQUARE', 'CIRCLE', 'ROUNDED'], flatArtwork: { ...caps.print!.flatArtwork!, cornerRadiusMm: 5 },
    sizes: { ...caps.print!.sizes, presets: caps.print!.sizes.presets.map((size) => ({ ...size, name: `${size.width / 10} × ${size.height / 10} cm` })) },
  } }
  const selectableDesign = { ...design, document: { ...source, layers: [source.layers[0], { ...source.layers[1], y: 140 }] },
    publishedTemplateExportConfiguration: selectableCaps }
  const storageKey = `design-export:v1:${design.id}`
  const previousStored = sessionStorage.getItem(storageKey)
  sessionStorage.setItem(storageKey, JSON.stringify({ ...createExportConfiguration(selectableCaps, 'PRINT_PDF'),
    sizeId: 'A4', width: 210, height: 297, shape: 'RECTANGLE' }))
  const requested: DesignExportConfiguration[] = []
  let completed = 0
  root.render(<DesignExportPage design={selectableDesign} products={[]} branding={branding} onBack={() => {}} onExportComplete={() => { completed++ }} onViewPreview={(config) => { requested.push(config) }} />)
  await until(() => document.body.textContent!.includes('Acabado solicitado'))
  const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === text)!
  check(button('Pieza única · un diseño en el PDF').getAttribute('aria-pressed') === 'true', 'La descarga individual es la opción predeterminada')
  check(button('5 × 5 cm · 50 × 50 mm').getAttribute('aria-pressed') === 'true',
    'Cambiar el JSON invalida la selección A4 antigua y recupera medidas de corte')
  for (const [label, shape] of [['Cuadrada', 'SQUARE'], ['Circular', 'CIRCLE'], ['Redondeada', 'ROUNDED']]) {
    button(label).click()
    await frame()
    button('Ver').click()
    await frame()
    check(requested.at(-1)?.shape === shape && button(label).getAttribute('aria-pressed') === 'true',
      `Imprimible permite al negocio elegir ${label.toLowerCase()} según el JSON`)
  }
  button('7 × 7 cm · 70 × 70 mm').click()
  await frame()
  button('Ver').click()
  await frame()
  const chosen = requested.at(-1)!
  const chosenPage = buildExportPages(selectableDesign, [], chosen, [], undefined, branding)[0]
  check(chosen.width === 70 && chosen.height === 70 && chosenPage.width === 76 && chosenPage.height === 76
    && chosenPage.html.includes('data-shape="ROUNDED"'),
    'La medida elegida cambia el PDF físico y conserva la forma, sin convertir la pieza en A4')
  button('Pliegos · cantidad exacta').click()
  await until(() => Boolean([...document.querySelectorAll('input')].find((input) => input.type === 'number')))
  check(document.body.textContent!.includes('Cantidad exacta de piezas'), 'El negocio puede pedir cantidad exacta en pliegos')
  button('Continuar').click()
  await until(() => Boolean(button('Descargar')))
  check(!document.body.textContent!.includes('Contorno de corte separado') && !button('Descargar arte (PDF)'),
    'La descarga se llama Descargar y no muestra una tarjeta de contorno separado')
  const anchorClick = HTMLAnchorElement.prototype.click
  const downloads: string[] = []
  HTMLAnchorElement.prototype.click = function () { downloads.push(this.download) }
  try {
    button('Descargar').click()
    await until(() => completed === 1)
    check(downloads.length === 1 && downloads[0].endsWith('.pdf') && !downloads[0].includes('contorno-corte'),
      'Un clic descarga un solo PDF con arte y corte y completa la exportación')
  } finally { HTMLAnchorElement.prototype.click = anchorClick }
  if (previousStored === null) sessionStorage.removeItem(storageKey)
  else sessionStorage.setItem(storageKey, previousStored)
  window.history.replaceState({}, '', url)
  root.unmount()

  const config = createExportConfiguration(caps, 'PRINT_PDF')
  const page = buildExportPages(design, [], config, [], undefined, branding)[0]
  const preview = await load(page.html), doc = preview.contentDocument!
  fitFlatPrintContent(doc)
  preflightFlatPrint(doc)
  check(doc.querySelector('[data-flat-face]')?.getAttribute('data-content-scale') === '1',
    'Una composición que ya cabe no cambia de tamaño ni posición')
  const vectors = collectPdfPrintVectors(doc)
  check(vectors.filter((v) => v.kind === 'polygon').length > 100 && vectors.filter((v) => v.kind === 'contour').length === 1,
    'QR vectorial y un borde de corte vectorial por pieza en el mismo PDF')
  const face = doc.querySelector<SVGSVGElement>('svg[data-flat-face]')!, m = face.getScreenCTM()!
  check(Math.abs(Math.hypot(m.a, m.b) * 50 * 25.4 / 96 - 50) < 0.01, 'Corte circular de 50 mm a escala física 1:1')
  check(buildDesignArtwork(design, branding).includes('-finished'), 'La vista del negocio muestra el contorno acabado, sin guías')
  const pdf = await buildDirectPdf([page], 300, 'Sticker circular 50 mm')
  const bytes = new Uint8Array(await pdf.arrayBuffer()), raw = new TextDecoder('latin1').decode(bytes)
  check(raw.includes('/TrimBox [8.50393701') && raw.includes('/BleedBox [0. 0. 158.74015748'), 'El PDF real incluye TrimBox 50 mm y sangrado 56 mm')
  check(/\/Width 662\s*\/Height 662/.test(raw), 'El arte rasterizado conserva 662 × 662 px a 300 ppp')
  let jpegStart = -1, jpegEnd = -1
  for (let i = 0; i < bytes.length - 2; i++) if (bytes[i] === 255 && bytes[i + 1] === 216 && bytes[i + 2] === 255) { jpegStart = i; break }
  for (let i = jpegStart + 3; jpegStart >= 0 && i < bytes.length - 1; i++) if (bytes[i] === 255 && bytes[i + 1] === 217) { jpegEnd = i + 2; break }
  check(jpegStart >= 0 && jpegEnd > jpegStart, 'PDF híbrido contiene el arte rasterizado con fuentes resueltas')
  const image = await createImageBitmap(new Blob([bytes.slice(jpegStart, jpegEnd)], { type: 'image/jpeg' }))
  const raster = document.createElement('canvas'); raster.width = image.width; raster.height = image.height
  const ctx = raster.getContext('2d')!; ctx.drawImage(image, 0, 0); image.close()
  const bleed = ctx.getImageData(331, 12, 1, 1).data, outside = ctx.getImageData(2, 2, 1, 1).data
  check(Math.abs(bleed[0] - 238) < 5 && Math.abs(bleed[1] - 221) < 5 && Math.abs(bleed[2] - 187) < 5
    && outside[0] > 250 && outside[1] > 250 && outside[2] > 250, 'Fondo real hasta el sangrado circular; esquinas fuera de la forma sin tinta')
  raster.width = 0; raster.height = 0
  let fills = 0, contentStream = ''
  for (const match of raw.matchAll(/<<[^>]*\/Filter \/FlateDecode[^>]*>>\s*stream\r?\n/g)) {
    const length = Number(match[0].match(/\/Length (\d+)/)?.[1]), start = match.index! + match[0].length
    if (!length) continue
    const decoded = await new Response(new Blob([bytes.slice(start, start + length)]).stream().pipeThrough(new DecompressionStream('deflate'))).text()
    contentStream += decoded
    fills += (decoded.match(/\nf\b/g) ?? []).length
  }
  check(fills > 100, 'El archivo final contiene operaciones vectoriales del QR')
  check(contentStream.includes('0. G') && contentStream.includes('[2.83464567 2.83464567] 0. d')
    && (contentStream.match(/ c\n/g) ?? []).length === 4 && contentStream.includes('\nS'),
    'El PDF final conserva un círculo vectorial negro con cuatro curvas, guiones de 1 mm y trazo visible')
  preview.remove()
  const large = { ...design, document: { ...source, layers: [{ id: 'name', type: 'text' as const, x: 10, y: 10, width: 400, fontSize: 100, text: 'FUERA' }] } }
  const badFrame = await load(buildExportPages(large, [], config, [], undefined, branding)[0].html)
  let error = ''
  try { preflightFlatPrint(badFrame.contentDocument!) } catch (cause) { error = (cause as Error).message }
  check(error.includes('zona segura'), 'Preflight detecta texto en la esquina del círculo, aunque quepa en su bounding box')
  fitFlatPrintContent(badFrame.contentDocument!)
  preflightFlatPrint(badFrame.contentDocument!)
  check(Boolean(badFrame.contentDocument!.querySelector('[data-print-content][transform]')),
    'La adaptación centra el texto fuera de la zona segura antes de validar')
  badFrame.remove()
  // Large, rotated logo nested in a transformed group, plus text at the opposite edge.
  const logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
  const overflowing = { ...design, qrCode: null, document: { ...source, layers: [
    { id: 'background', type: 'rect' as const, x: 0, y: 0, width: 1000, height: 1000, fill: '#eeddbb' },
    { id: 'brand', type: 'group' as const, x: 30, y: 10, rotation: 8, scaleX: 1.1, scaleY: 1.1, children: [
      { id: 'brand-logo', type: 'image' as const, isLogo: true, src: logo, x: 10, y: 10, width: 820, height: 500 },
    ] },
    { ...source.layers[1], x: 0, y: 930, width: 1000, text: 'MARCA COMPLETA' },
  ] } }
  const original = JSON.stringify(overflowing.document)
  let adaptedPage = page
  for (const shape of ['CIRCLE', 'SQUARE', 'ROUNDED'] as const) {
    for (const size of [30, 50, 100]) {
      const conf = { ...config, shape, width: size, height: size,
        sizeId: caps.print!.sizes.presets.find((s) => s.width === size)!.id }
      const capabilities = { ...caps, print: { ...caps.print!, shapes: [shape], flatArtwork: { ...caps.print!.flatArtwork!, cornerRadiusMm: 5 } } }
      const fitPage = buildExportPages({ ...overflowing, publishedTemplateExportConfiguration: capabilities }, [], conf, [], undefined, branding)[0]
      const fitFrame = await load(fitPage.html), fitDoc = fitFrame.contentDocument!
      error = ''
      try { preflightFlatPrint(fitDoc) } catch (cause) { error = (cause as Error).message }
      check(error.includes('brand-logo'), `Logo original desbordado detectado: ${shape} ${size} mm`)
      fitFlatPrintContent(fitDoc)
      preflightFlatPrint(fitDoc)
      const fitted = fitDoc.querySelector('[data-print-content]')!.getAttribute('transform')
      fitFlatPrintContent(fitDoc)
      check(fitted === fitDoc.querySelector('[data-print-content]')!.getAttribute('transform')
        && Number(fitDoc.querySelector<SVGSVGElement>('[data-flat-face]')!.dataset.contentScale) < 1
        && fitDoc.querySelector('[data-print-label$="brand-logo"]')!.getAttribute('transform')?.includes('translate(10 10)'),
        `Logo y texto caben sin deformarse; ajuste idempotente: ${shape} ${size} mm`)
      fitFrame.remove()
      if (shape === 'CIRCLE' && size === 50) adaptedPage = fitPage
    }
  }
  check(JSON.stringify(overflowing.document) === original, 'Adaptar la salida no modifica el diseño guardado')
  const fittedHtml = await prepareFlatPrintPreview(adaptedPage, new AbortController().signal)
  const fittedFrame = await load(fittedHtml)
  preflightFlatPrint(fittedFrame.contentDocument!)
  const frozenTransform = fittedFrame.contentDocument!.querySelector('[data-print-content]')!.getAttribute('transform')
  fitFlatPrintContent(fittedFrame.contentDocument!)
  check(frozenTransform === fittedFrame.contentDocument!.querySelector('[data-print-content]')!.getAttribute('transform'),
    'La vista previa usa el mismo ajuste con fuentes congeladas y sin scripts')
  const previewContour = fittedFrame.contentDocument!.querySelector('[data-print-contour]')!
  check(previewContour.querySelector('circle')?.getAttribute('r') === '25'
    && previewContour.getAttribute('stroke') === '#000000' && previewContour.getAttribute('stroke-dasharray') === '1 1'
    && adaptedPage.html.includes('data-print-contour'), 'La vista previa y el arte incluyen el mismo borde negro discontinuo de corte')
  const adaptedPdf = await buildDirectPdf([adaptedPage], 300, 'Logo adaptado')
  const adaptedRaw = new TextDecoder('latin1').decode(await adaptedPdf.arrayBuffer())
  check(adaptedRaw.includes('/TrimBox [8.50393701') && adaptedPdf.size > 1000, 'PDF circular real con logo adaptado conserva el corte de 50 mm')
  fittedFrame.remove()
  const previewHost = document.createElement('div')
  document.getElementById('fixture')!.append(previewHost)
  const previewRoot = createRoot(previewHost)
  previewRoot.render(<ExportPagePreview page={adaptedPage} isPrint title="Logo adaptado" />)
  await frame()
  check(Boolean(previewHost.querySelector('[aria-busy="true"] .animate-pulse, [aria-busy="true"].animate-pulse'))
    && !previewHost.textContent!.includes('Adaptando contenido'), 'La adaptación muestra un skeleton sin texto visible')
  await until(() => Boolean(previewHost.querySelector('iframe')))
  check(previewHost.querySelector('iframe')!.getAttribute('srcdoc')!.includes('data-content-scale="0.')
    && previewHost.querySelector('iframe')!.getAttribute('sandbox') === '',
    'El componente muestra el arte adaptado y mantiene el sandbox sin scripts')
  previewRoot.unmount(); previewHost.remove()
  const repeatedPage = buildExportPages(overflowing, [], { ...config, composition: 'REPEATED_GRID', quantity: 2, sheetSizeId: 'TABLOID' }, [], undefined, branding)[0]
  const repeatedFrame = await load(repeatedPage.html)
  fitFlatPrintContent(repeatedFrame.contentDocument!)
  preflightFlatPrint(repeatedFrame.contentDocument!)
  const scales = [...repeatedFrame.contentDocument!.querySelectorAll<SVGSVGElement>('[data-flat-face]')].map((f) => Number(f.dataset.contentScale))
  check(scales.length === 2 && Math.abs(scales[0] - scales[1]) < 1e-10, 'Las copias del pliego reciben el mismo ajuste, sin cambiar su tamaño físico')
  repeatedFrame.remove()
  const transparentCanvas = document.createElement('canvas')
  transparentCanvas.width = 400; transparentCanvas.height = 200
  const logoContext = transparentCanvas.getContext('2d')!
  logoContext.fillStyle = '#c00000'
  logoContext.beginPath(); logoContext.arc(200, 100, 95, 0, Math.PI * 2); logoContext.fill()
  const transparentSource = transparentCanvas.toDataURL()
  const paddedLogoDesign = { ...design, qrCode: null, document: { ...source, layers: [
    { id: 'brand-logo', type: 'image' as const, isLogo: true, src: transparentSource, x: 0, y: 0, width: 1000, height: 1000 },
  ] } }
  const paddedPage = buildExportPages(paddedLogoDesign, [], config, [], undefined, branding)[0]
  const paddedFrame = await load(paddedPage.html), paddedDoc = paddedFrame.contentDocument!
  fitFlatPrintContent(paddedDoc)
  const boxedScale = Number(paddedDoc.querySelector<SVGSVGElement>('[data-flat-face]')!.dataset.contentScale)
  await preparePrintLogoBounds(paddedDoc)
  fitFlatPrintContent(paddedDoc)
  preflightFlatPrint(paddedDoc)
  const paintedScale = Number(paddedDoc.querySelector<SVGSVGElement>('[data-flat-face]')!.dataset.contentScale)
  check(paintedScale === 1 && paintedScale > boxedScale
    && JSON.parse(paddedDoc.querySelector('[data-print-visible-points]')!.getAttribute('data-print-visible-points')!).length > 8,
    'El ajuste mide la silueta pintada: ignora transparencia y letterboxing sin encoger por las esquinas vacías del logo')
  paddedFrame.remove()
  logoContext.fillStyle = '#ffffff'; logoContext.fillRect(0, 0, 400, 200)
  const whiteLogoDesign = { ...paddedLogoDesign, document: { ...source, layers: [{ ...paddedLogoDesign.document.layers[0], src: transparentCanvas.toDataURL() }] } }
  const whiteFrame = await load(buildExportPages(whiteLogoDesign, [], config, [], undefined, branding)[0].html)
  await preparePrintLogoBounds(whiteFrame.contentDocument!)
  fitFlatPrintContent(whiteFrame.contentDocument!)
  preflightFlatPrint(whiteFrame.contentDocument!)
  check(Number(whiteFrame.contentDocument!.querySelector<SVGSVGElement>('[data-flat-face]')!.dataset.contentScale) < 1,
    'Los píxeles blancos opacos siguen siendo parte del logo: no se elimina tinta real')
  whiteFrame.remove(); transparentCanvas.width = 0; transparentCanvas.height = 0
  const misplacedQr = { ...design, document: { ...source, layers: [{ ...source.layers[0], x: 0, y: 0 }] } }
  const qrFrame = await load(buildExportPages(misplacedQr, [], config, [], undefined, branding)[0].html)
  fitFlatPrintContent(qrFrame.contentDocument!)
  preflightFlatPrint(qrFrame.contentDocument!)
  check(qrFrame.contentDocument!.querySelector<SVGSVGElement>('[data-flat-face]')!.dataset.contentScale === '1'
    && collectPdfPrintVectors(qrFrame.contentDocument!).length > 100,
    'El QR descentrado se recoloca con sus cuatro módulos libres y conserva su escala y vectores')
  qrFrame.remove()
  const shrinkQr = { ...design, document: { ...source, layers: [
    source.layers[0], { ...source.layers[1], y: 2000 },
  ] } }
  const shrinkQrFrame = await load(buildExportPages(shrinkQr, [], config, [], undefined, branding)[0].html)
  fitFlatPrintContent(shrinkQrFrame.contentDocument!)
  error = ''
  try { preflightFlatPrint(shrinkQrFrame.contentDocument!) } catch (cause) { error = (cause as Error).message }
  check(error.includes('20 mm'), 'El ajuste no elude el mínimo legible del QR cuando reduce toda la composición')
  shrinkQrFrame.remove()
  const small = { ...design, document: { ...source, layers: [{ ...source.layers[0], x: 450, y: 450, width: 100, height: 100 }] } }
  const smallFrame = await load(buildExportPages(small, [], config, [], undefined, branding)[0].html)
  fitFlatPrintContent(smallFrame.contentDocument!)
  error = ''
  try { preflightFlatPrint(smallFrame.contentDocument!) } catch (cause) { error = (cause as Error).message }
  check(error.includes('20 mm'), 'QR demasiado pequeño bloquea la impresión, sin desaparecer silenciosamente')
  smallFrame.remove()
  const overlap = { ...design, document: { ...source, layers: [source.layers[0], { ...source.layers[1], x: 300, y: 330, width: 400 }] } }
  const overlapFrame = await load(buildExportPages(overlap, [], config, [], undefined, branding)[0].html)
  fitFlatPrintContent(overlapFrame.contentDocument!)
  error = ''
  try { preflightFlatPrint(overlapFrame.contentDocument!) } catch (cause) { error = (cause as Error).message }
  check(error.includes('superpone al QR'), 'Texto o logo que invade el QR y su reserva bloquea la impresión')
  overlapFrame.remove()

  const noQr = { ...design, document: { ...source, layers: [] }, qrCode: null }
  const sheets = buildExportPages(noQr, [], { ...config, composition: 'REPEATED_GRID', quantity: 100, sheetSizeId: 'TABLOID' }, [], undefined, branding)
  const sheetPdf = await buildDirectPdf(sheets, 300, '100 stickers')
  const sheetRaw = new TextDecoder('latin1').decode(await sheetPdf.arrayBuffer())
  check((sheetRaw.match(/\/Type \/Page\b/g) ?? []).length === 4 && sheetRaw.includes('/MediaBox [0 0 792. 1224.]'), 'PDF real: cuatro hojas Tabloide para 100 piezas, sin reducir tamaño')
  results.textContent = `PASS ${checks.length}\n${checks.join('\n')}`
  document.body.dataset.testStatus = 'pass'
}
void run().catch((error) => {
  results.textContent = `FAIL\n${checks.join('\n')}\n${error.stack ?? error}`
  document.body.dataset.testStatus = 'fail'
})
