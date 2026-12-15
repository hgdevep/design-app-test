import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import QRCode from 'qrcode'
import { parseTemplateDocument } from '../src/helpers/templateDocument.ts'
import { renderTemplateDocument } from '../src/helpers/templateRenderer.ts'
import { buildDesignArtwork } from '../src/helpers/designDocument.ts'
import { getEditableDesignImages, applyDesignImageOverrides } from '../src/helpers/designImages.ts'
import { publicDesignUrl, designQrUrl, hasDesignQrCode, getDesignQrBlocker, isQrCodeUrl, qrGeometry, qrSvgContent } from '../src/helpers/designQrCode.ts'
import { createPrintConfiguration, createTableTentConfiguration, parseTemplateExportConfiguration, PAPER_SIZES } from '../src/helpers/templateExportConfiguration.ts'
import { createExportConfiguration, validateExportConfiguration } from '../src/helpers/designExport.ts'
import { tableTentGeometry } from '../src/helpers/tableTentGeometry.ts'
import { buildExportPages } from '../src/helpers/designExportDocument.ts'
import { ManageDesignTemplateKits } from '../src/data/useCases/ManageDesignTemplateKits.ts'
import { ManageDesignQr } from '../src/data/useCases/ManageDesignQr.ts'
import { SupabaseDesignQrRepository } from '../src/data/repositories/supabase/SupabaseDesignQrRepository.ts'
import { usesReferenceArtwork } from '../src/helpers/designArtworkMode.ts'

const first = '01a25699-75a0-7592-b78e-970f28857b7f'
const second = '11111111-1111-7111-b111-111111111111'
const qrLayer = { id: 'qr', type: 'image', src: '{{design.qrCode}}', x: 100, y: 700, width: 300, height: 300 }
const source = (layers = [qrLayer]) => ({ version: 1, width: 1000, height: 1400, background: '#123456', layers })
const target = { id: first, name: 'Menú', publicCode: 'mi-menu', modality: 'DIGITAL', status: 'ACTIVE' }
const design = () => ({ id: second, businessSlug: 'crispapas', name: 'Hablador', modality: 'PHYSICAL', document: parseTemplateDocument(source()),
  qrCode: { code: '2612150918192001', status: 'ACTIVE', targetId: first, target, lockedByKit: false, kitId: null }, previewDocument: null })
function capabilities() {
  const print = createPrintConfiguration()
  Object.assign(print, { layouts: ['TABLE_TENT'], shapes: ['RECTANGLE'], orientations: ['ORIGINAL'],
    tableTent: createTableTentConfiguration(), sizes: { presets: [{ id: 'FACE', name: 'Cara', width: 100, height: 140 }], allowCustom: true, min: 10, max: 500 },
    sheet: { sizes: [PAPER_SIZES.find((s) => s.id === 'TABLOID'), PAPER_SIZES[0]], marginMm: 5, gapMm: 3 },
    bleedMm: 3, safeZoneMm: 5, cropMarks: 'REQUIRED' })
  return { version: 1, print, image: null, social: { story: false, post: false } }
}

test('legacy QR image slots normalize to a reserved, square QR layer', () => {
  const parsed = parseTemplateDocument(source([{ ...qrLayer, tint: '#ff0000' }]))
  assert.equal(parsed.layers[0].type, 'qrCode')
  assert.equal(parsed.layers[0].tint, undefined)
  assert.ok(hasDesignQrCode(parsed))
  assert.throws(() => parseTemplateDocument(source([{ ...qrLayer, height: 301 }])), /cuadrado/)
  assert.throws(() => parseTemplateDocument(source([{ ...qrLayer, scaleX: 2, scaleY: 1 }])), /cuadrado/)
  assert.deepEqual(getEditableDesignImages(source()), [])
  const overridden = { ...source(), brandOverrides: { imageOverrides: { qr: { url: 'https://evil.test/photo.png', tint: '#ff0000', scale: 2 } } } }
  assert.equal(applyDesignImageOverrides(overridden).layers[0].src, '{{design.qrCode}}')
})

test('runtime QR ignores dummy values, flat aliases and image overrides', () => {
  const d = design()
  d.previewDocument = { sampleData: { design: { qrCode: 'https://evil.test' }, 'design.qrCode': 'https://evil.test' } }
  d.document.brandOverrides = { imageOverrides: { qr: { url: 'https://evil.test/photo.png' } } }
  const svg = buildDesignArtwork(d, { publicOrigin: 'https://app.example.test', useBusinessBranding: true })
  assert.match(svg, /data-qr-payload="https:\/\/app.example.test\/q\/2612150918192001"/)
  assert.doesNotMatch(svg, /evil\.test/)
  assert.match(svg, /data-qr-code/)
  assert.match(buildDesignArtwork({ ...d, qrCode: null }), /data-qr-placeholder/)
  const rendered = renderTemplateDocument(d.document, { design: { qrCode: 'https://app.example.test/v/menu' } })
  assert.match(rendered, /data-qr-code[^>]*><path fill="#000000"/)
  assert.doesNotMatch(rendered, /fill="#ffffff"/)
})

test('printed URLs require an explicit canonical HTTPS origin; inactive targets cannot be exported', () => {
  assert.equal(publicDesignUrl('menú/1', 'crispapas', 'https://app.example.test'), 'https://app.example.test/crispapas/men%C3%BA%2F1')
  for (const origin of ['', 'http://app.example.test', 'https://localhost', 'https://127.0.0.1', 'https://app.example.test/subpath', 'https://user:password@app.example.test']) {
    assert.equal(publicDesignUrl('menu', 'crispapas', origin), null)
  }
  assert.equal(designQrUrl(design(), 'https://app.example.test'), 'https://app.example.test/q/2612150918192001')
  assert.equal(designQrUrl({ qrCode: { target: { ...target, status: 'INACTIVE' } } }, 'https://app.example.test'), null)
  assert.match(getDesignQrBlocker({ ...design(), qrCode: null }), /Selecciona/)
  assert.match(getDesignQrBlocker({ ...design(), qrCode: { ...design().qrCode, target: { ...target, status: 'INACTIVE' } } }), /ya no está público/)
})

test('QR is exactly the raw matrix with transparent gaps, no background and no automatic margin', () => {
  const url = 'https://app.example.test/v/menu'
  const { size, runs } = qrGeometry(url)
  const matrix = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules
  assert.equal(size, matrix.size)
  assert.ok(runs.length > 50)
  const cells = new Set(runs.flatMap(({ x, y, width }) => Array.from({ length: width }, (_, i) => `${x + i},${y}`)))
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) assert.equal(cells.has(`${x},${y}`), Boolean(matrix.get(y, x)))
  assert.equal(Math.min(...runs.map((run) => run.x)), 0)
  assert.equal(Math.max(...runs.map((run) => run.x + run.width)), size)
  assert.equal(Math.min(...runs.map((run) => run.y)), 0)
  assert.equal(Math.max(...runs.map((run) => run.y)), size - 1)
  const svg = qrSvgContent(url)
  assert.equal(svg.size, matrix.size)
  assert.match(svg.content, /^<path fill="#000000"/)
  assert.doesNotMatch(svg.content, /rect|#fff|white|background|padding|margin/i)
})

test('QR backing color is opt-in, persists through JSON, and never changes modules, size or margin', () => {
  const url = 'https://app.example.test/v/menu'
  const transparent = qrSvgContent(url)
  const document = parseTemplateDocument(source([{ ...qrLayer, qrBackgroundColor: '#faeEc0' }]))
  const restored = parseTemplateDocument(JSON.parse(JSON.stringify(document)))
  assert.equal(restored.layers[0].qrBackgroundColor, '#faeEc0')
  assert.equal(restored.layers[0].src, '{{design.qrCode}}')
  const colored = qrSvgContent(url, restored.layers[0].qrBackgroundColor)
  assert.equal(colored.size, transparent.size)
  assert.match(colored.content, /^<rect data-qr-background="" width="\d+" height="\d+" fill="#faeEc0"\/><path fill="#000000"/)
  assert.equal(colored.content.slice(colored.content.indexOf('<path')), transparent.content)
  const artwork = renderTemplateDocument(restored, { design: { qrCode: url } })
  assert.match(artwork, /data-qr-background=""[^>]*fill="#faeEc0"/)
  assert.match(artwork, /<path fill="#000000"/)
  const cleared = parseTemplateDocument(source([{ ...qrLayer, qrBackgroundColor: '' }]))
  assert.doesNotMatch(renderTemplateDocument(cleared, { design: { qrCode: url } }), /data-qr-background/)
  for (const value of [null, 12, '#fff', '#ffffff00', 'red', 'url(javascript:alert(1))', '{{brand.color0}}']) {
    assert.throws(() => parseTemplateDocument(source([{ ...qrLayer, qrBackgroundColor: value }])), /fondo del QR/)
    assert.equal(qrSvgContent(url, value).content, transparent.content, 'unvalidated runtime color cannot inject markup or force a background')
  }
})

test('local HTTP QR links work throughout validation in development, never in production or unknown environments', () => {
  for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://[::1]:5173', 'https://localhost:5173']) {
    const url = `${origin}/q/2612150918192001`
    assert.equal(publicDesignUrl('mi-menu', 'crispapas', origin, 'development'), `${origin}/crispapas/mi-menu`)
    assert.equal(designQrUrl(design(), origin, 'development'), url)
    assert.equal(getDesignQrBlocker(design(), origin, 'development'), null)
    assert.equal(isQrCodeUrl(url, 'development'), true)
    for (const environment of ['production', '', 'test', 'Development']) {
      assert.equal(publicDesignUrl('mi-menu', 'crispapas', origin, environment), null)
      assert.equal(designQrUrl(design(), origin, environment), null)
      assert.equal(isQrCodeUrl(url, environment), false)
      assert.match(getDesignQrBlocker(design(), origin, environment), /HTTPS público/)
    }
  }
  for (const origin of ['http://public.example.test', 'http://localhost.evil.test:5173', 'http://0.0.0.0:5173',
    'http://user:password@localhost:5173', 'http://localhost:5173/subpath', 'http://localhost:5173?x=1', 'ftp://localhost:5173']) {
    assert.equal(publicDesignUrl('menu', 'crispapas', origin, 'development'), null)
  }
  for (const value of ['javascript:alert(1)', 'data:text/plain,hello', '{{design.qrCode}}', 'http://user:password@localhost:5173/v/menu', 'https://example.test/with whitespace']) {
    assert.equal(isQrCodeUrl(value, 'development'), false)
  }
})

test('triangular profile preserves mm geometry: 15 + 140 + 65 + 140 = 360', () => {
  const caps = parseTemplateExportConfiguration(capabilities())
  const config = createExportConfiguration(caps, 'PRINT_PDF')
  assert.ok(validateExportConfiguration(config, caps))
  const g = tableTentGeometry(config, caps)
  assert.equal(g.width, 100)
  assert.equal(g.height, 360)
  assert.deepEqual(g.folds, [15, 155, 220])
  assert.equal(g.count, 1)
  assert.equal(g.capacity, 2)
  assert.equal(g.cellWidth, 116) // includes 3 mm bleed + 5 mm exterior marks per side
  assert.equal(g.cellHeight, 376)
  assert.equal(tableTentGeometry({ ...config, tableTent: { ...config.tableTent, fillSheet: true } }, caps).count, 2)
  assert.equal(validateExportConfiguration({ ...config, sheetSizeId: 'A4' }, caps), false)
  assert.equal(validateExportConfiguration({ ...config, tableTent: { ...config.tableTent, glueTabMm: 16 } }, caps), false)
  assert.equal(validateExportConfiguration({ ...config, tableTent: { ...config.tableTent, baseMm: 0 } }, caps), false)
  assert.equal(validateExportConfiguration({ ...config, orientation: 'LANDSCAPE' }, caps), false)
  assert.equal(validateExportConfiguration({ ...config, tableTent: { ...config.tableTent, foldMarks: false } }, caps), false)
})

test('table tent export preserves face size, bleed/glue and complete vector cut/fold guides', () => {
  const caps = capabilities(), config = createExportConfiguration(caps, 'PRINT_PDF')
  const d = { ...design(), publishedTemplateExportConfiguration: caps }
  const before = structuredClone(d.document)
  const pages = buildExportPages(d, [], config, [], undefined, { publicOrigin: 'https://app.example.test' })
  assert.equal(pages.length, 1)
  assert.equal(pages[0].width, 279.4)
  assert.equal(pages[0].height, 431.8)
  assert.equal(pages[0].vectorPrint, true)
  assert.equal((pages[0].html.match(/data-tent-face=/g) ?? []).length, 2)
  assert.equal((pages[0].html.match(/data-qr-code=/g) ?? []).length, 2)
  assert.match(pages[0].html, /rotate\(180\)/)
  assert.match(pages[0].html, /viewBox="-30 -30 1060 1460"/)
  assert.match(pages[0].html, /data-glue-reserve/)
  assert.equal((pages[0].html.match(/data-print-mark="fold"/g) ?? []).length, 9)
  assert.equal((pages[0].html.match(/data-print-mark="cut"/g) ?? []).length, 14)
  assert.equal((pages[0].html.match(/data-print-guide="outline"/g) ?? []).length, 6)
  assert.equal((pages[0].html.match(/data-print-guide="crease"/g) ?? []).length, 3)
  assert.deepEqual(d.document, before)
})

test('solid cut and dashed fold guides extend through bleed into black paper marks, preserving contrast', () => {
  const caps = capabilities(), config = createExportConfiguration(caps, 'PRINT_PDF')
  for (const [background, stroke] of [['#111', '#ffffff'], ['#123456', '#ffffff'], ['#ffffff', '#000000'], ['#bd7b6b', '#000000']]) {
    const d = { ...design(), publishedTemplateExportConfiguration: caps }
    d.document.background = '#ffffff'
    d.document.layers.unshift({ id: 'background', type: 'rect', x: 0, y: 0, width: 1000, height: 1400, fill: background })
    const page = buildExportPages(d, [], config, [], undefined, { publicOrigin: 'https://app.example.test' })[0]
    const outline = [...page.html.matchAll(/<line[^>]*data-print-guide="outline"[^>]*>/g)].map(([line]) => line)
    assert.equal(outline.length, 6)
    assert.equal(outline.filter(line => line.includes(`stroke="${stroke}"`)).length, stroke === '#000000' ? 6 : 3)
    assert.match(outline[0], /x1="-3" y1="0" x2="103" y2="0" stroke="#000000"/)
    assert.match(outline[1], /x1="-3" y1="360" x2="103" y2="360"/)
    assert.ok(outline.every(line => !line.includes('stroke-dasharray')))
    const creases = [...page.html.matchAll(/<line[^>]*data-print-guide="crease"[^>]*>/g)].map(([line]) => line)
    assert.equal(creases.length, 3)
    assert.ok(creases.every(line => line.includes('x1="-3"') && line.includes('x2="103"') && line.includes('stroke-dasharray="1 1"')))
    assert.match(creases[0], /y1="15" x2="103" y2="15" stroke="#000000"/)
    assert.ok(creases.slice(1).every(line => line.includes(`stroke="${stroke}"`)))
    const exterior = [...page.html.matchAll(/<line[^>]*data-print-mark[^>]*>/g)].map(([line]) => line).filter(line => !line.includes('data-print-guide'))
    assert.equal(exterior.length, 14)
    assert.ok(exterior.every(line => line.includes('stroke="#000000"')
      && (line.includes('data-print-mark="fold"') ? line.includes('stroke-dasharray="1 1"') : !line.includes('stroke-dasharray'))))
    assert.ok(exterior.some(line => line.includes('x1="-7" y1="155" x2="-3" y2="155"')))
    assert.ok(exterior.some(line => line.includes('x1="103" y1="155" x2="107" y2="155"')))
    const repeated = buildExportPages(d, [], { ...config, tableTent: { ...config.tableTent, fillSheet: true } }, [], undefined, { publicOrigin: 'https://app.example.test' })[0]
    assert.equal((repeated.html.match(/data-print-guide="outline"/g) ?? []).length, 12)
    assert.equal((repeated.html.match(/data-print-guide="crease"/g) ?? []).length, 6)
  }
})

test('optional cut/fold guides can still be disabled', () => {
  const caps = capabilities()
  caps.print.cropMarks = 'OPTIONAL'
  caps.print.tableTent.foldMarks = 'OPTIONAL'
  const config = createExportConfiguration(caps, 'PRINT_PDF')
  const page = buildExportPages({ ...design(), publishedTemplateExportConfiguration: caps }, [], {
    ...config, cropMarks: false, tableTent: { ...config.tableTent, foldMarks: false },
  }, [], undefined, { publicOrigin: 'https://app.example.test' })[0]
  assert.doesNotMatch(page.html, /data-print-mark|data-print-guide/)
})
test('physical/BOTH table-tent artwork uses reference composition, not mobile menu enlargement', () => {
  assert.ok(usesReferenceArtwork(design()))
  assert.ok(usesReferenceArtwork({ modality: 'BOTH', publishedTemplateExportConfiguration: capabilities() }))
  assert.equal(usesReferenceArtwork({ modality: 'DIGITAL' }), false)
})

test('kit QR rules must reference two distinct templates selected in the same kit', async () => {
  const calls = []
  const kits = new ManageDesignTemplateKits({ save: async (input) => { calls.push(input); return input } })
  const input = { name: 'Kit', description: '', templateIds: [first, second], qrTargets: { [second]: first } }
  await kits.save(input)
  assert.deepEqual(calls[0].qrTargets, input.qrTargets)
  await assert.rejects(kits.save({ ...input, qrTargets: { [first]: first } }), /mismo kit/)
  await assert.rejects(kits.save({ ...input, templateIds: [second, '22222222-2222-7222-b222-222222222222'] }), /mismo kit/)
})

test('QR repository queries only digital business metadata with server search/pagination and atomic writes', async () => {
  const requests = []
  const client = createClient('https://qr.invalid', 'public-test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, options) => {
      requests.push({ url: new URL(url), ...options })
      return new Response(JSON.stringify(options.method === 'POST' ? second : [{ id: first, nombre: 'Menú', codigoPublico: 'menu', modalidad: 'DIGITAL', estado: 'ACTIVE' }]),
        { status: 200, headers: { 'content-type': 'application/json' } })
    } },
  })
  const useCase = new ManageDesignQr(new SupabaseDesignQrRepository(client))
  const targets = await useCase.getTargets('business', second, 'Menú', 1)
  assert.equal(targets[0].publicCode, 'menu')
  assert.equal(requests[0].url.searchParams.get('negocioId'), 'eq.business')
  assert.equal(requests[0].url.searchParams.get('modalidad'), 'in.(DIGITAL,BOTH)')
  assert.equal(requests[0].url.searchParams.get('offset'), '20')
  assert.doesNotMatch(requests[0].url.searchParams.get('select'), /documento|inventario/)
  await useCase.saveTarget('business', second, first)
  assert.equal(requests[1].url.pathname, '/rest/v1/rpc/guardarQRDiseno')
  assert.throws(() => useCase.saveTarget('business', first, first), /otro diseño/)
  assert.throws(() => useCase.getTargets('business', first, '', -1), /no válida/)
})
