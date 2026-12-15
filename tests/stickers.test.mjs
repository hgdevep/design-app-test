import assert from 'node:assert/strict'
import { test } from 'node:test'
import { jsPDF } from 'jspdf'
import { createStickerPrintConfiguration, createStickerDocument, STICKER_MOLDS } from './fixtures/stickerPresets.ts'
import { readFileSync } from 'node:fs'
import { parseTemplateDocument } from '../src/helpers/templateDocument.ts'
import { flatPrintGeometry, flatPrintGrid, fitPointsToFlatShape, mmToPt, mmToRasterPx, pointInFlatShape } from '../src/helpers/flatPrintGeometry.ts'
import { parseTemplateExportConfiguration } from '../src/helpers/templateExportConfiguration.ts'
import { createExportConfiguration, validateExportConfiguration, flatPrintFileSuffix } from '../src/helpers/designExport.ts'
import { buildExportPages, getExportRenderBlocker } from '../src/helpers/designExportDocument.ts'
import { applyPdfPrintBoxes } from '../src/helpers/directPdfExport.ts'
import { usesReferenceArtwork } from '../src/helpers/designArtworkMode.ts'
import { flatCutPath } from '../src/helpers/flatCutPath.ts'

const caps = (shape = 'CIRCLE', width = 50, height = 50) => ({ version: 1, print: createStickerPrintConfiguration(shape, width, height), image: null, social: { story: false, post: false } })
const design = (capabilities = caps(), w = 50, h = 50) => ({
  id: 'sticker', name: 'Marca', modality: 'PHYSICAL', document: createStickerDocument(w, h),
  previewDocument: null, publishedTemplateExportConfiguration: capabilities,
})

test('physical dimensions and true safe shape match supplied molds', () => {
  const g = flatPrintGeometry(50, 50, 'CIRCLE', 3, 3)
  assert.equal(g.bleed.width, 56)
  assert.equal(g.safe.width, 44)
  assert.equal(mmToRasterPx(56), 662)
  assert.equal(mmToRasterPx(36), 426)
  assert.equal(mmToRasterPx(66), 780)
  assert.equal(mmToRasterPx(46), 544)
  assert.ok(Math.abs(mmToPt(56) - 158.74015748) < 1e-6)
  assert.equal(pointInFlatShape({ x: 4, y: 4 }, g.safe), false)
  assert.equal(pointInFlatShape({ x: 25, y: 25 }, g.safe), true)
  const rounded = flatPrintGeometry(60, 40, 'ROUNDED', 3, 3, 5)
  assert.equal(rounded.bleed.radius, 8)
  assert.equal(rounded.safe.radius, 2)
  for (const args of [[5, 5, 'SQUARE', 3, 3], [50, 40, 'CIRCLE', 3, 3], [60, 40, 'ROUNDED', 3, 3, 21]]) assert.throws(() => flatPrintGeometry(...args))
})

test('JSON mold fixtures parse; sizes preserve source composition ratio', () => {
  for (const m of STICKER_MOLDS) {
    const c = parseTemplateExportConfiguration(caps(m.shape, m.width, m.height))
    const source = createStickerDocument(m.width, m.height)
    for (const s of c.print.sizes.presets) assert.ok(Math.abs(s.width / s.height - source.width / source.height) < 1e-6)
  }
  const c = caps()
  assert.throws(() => parseTemplateExportConfiguration({ ...c, print: { ...c.print, flatArtwork: null } }))
  assert.throws(() => parseTemplateExportConfiguration({ ...c, print: { ...c.print, orientations: ['LANDSCAPE'] } }))
})

test('content fits every safe shape and size uniformly without enlarging or changing a valid layout', () => {
  for (const shape of ['CIRCLE', 'SQUARE', 'RECTANGLE', 'ROUNDED']) {
    for (const size of [30, 50, 100]) {
      const g = flatPrintGeometry(size, size, shape, 3, 3, shape === 'ROUNDED' ? 5 : 0)
      const points = [{ x: -size / 2, y: 0 }, { x: size * 1.5, y: 0 }, { x: size * 1.5, y: size }, { x: -size / 2, y: size }]
      const fit = fitPointsToFlatShape(points, g.safe)
      assert.ok(fit.scale > 0 && fit.scale < 1)
      const fitted = points.map((p) => ({ x: p.x * fit.scale + fit.x, y: p.y * fit.scale + fit.y }))
      assert.ok(fitted.every((p) => pointInFlatShape(p, g.safe, 0)))
      assert.deepEqual(fitPointsToFlatShape(fitted, g.safe), { scale: 1, x: 0, y: 0 })
      assert.equal(g.trim.width, size)
    }
  }
  const safe = flatPrintGeometry(50, 50, 'CIRCLE', 3, 3).safe
  assert.deepEqual(fitPointsToFlatShape([{ x: 25, y: 25 }], safe), { scale: 1, x: 0, y: 0 })
  assert.deepEqual(fitPointsToFlatShape([], safe), { scale: 1, x: 0, y: 0 })
  assert.throws(() => fitPointsToFlatShape([{ x: NaN, y: 0 }], safe), /medir/)
})

test('editor has no sticker catalog; a complete external JSON supplies the configuration', () => {
  for (const path of ['../src/ui/pages/AdminEditor/AdminEditor.tsx', '../src/ui/pages/AdminEditor/components/ExportConfigurationPanel.tsx']) {
    const code = readFileSync(new URL(path, import.meta.url), 'utf8')
    assert.doesNotMatch(code, /stickerPresets|STICKER_MOLDS|Crear plantilla desde un molde de sticker|Aplicar catálogo de medidas de stickers/)
  }
  const template = JSON.parse(readFileSync(new URL('../docs/examples/sticker-circular.json', import.meta.url), 'utf8'))
  const document = parseTemplateDocument(template.document)
  const configuration = parseTemplateExportConfiguration(template.exportConfiguration)
  assert.equal(document.width, 1000)
  assert.equal(configuration.print.flatArtwork.cornerRadiusMm, 0)
  assert.equal(configuration.print.sizes.presets[0].width, 50)
  assert.equal(configuration.print.sizes.presets.length, 7)
  const d = { ...design(configuration), document }
  const pages = buildExportPages(d, [], createExportConfiguration(configuration, 'PRINT_PDF'))
  assert.equal(pages[0].width, 56)
})

test('grid matches Carta, Tabloide, A4 and A3 examples; centers bleed inside margins', () => {
  const p = caps().print
  assert.equal(flatPrintGrid(50, 50, p, 'LETTER', false).count, 12)
  const t = flatPrintGrid(50, 50, p, 'TABLOID', false)
  assert.deepEqual([t.columns, t.rows, t.count], [4, 7, 28])
  const a4 = flatPrintGrid(60, 40, p, 'A4', false)
  assert.deepEqual([a4.columns, a4.rows, a4.count, a4.rotated], [4, 4, 16, true])
  const a3 = flatPrintGrid(40, 40, p, 'A3', false)
  assert.deepEqual([a3.columns, a3.rows, a3.count], [5, 8, 40])
  for (const g of [t, a4, a3]) {
    assert.ok(g.startX >= 10 && g.startY >= 10)
    assert.ok(g.startX + g.columns * g.cellWidth + (g.columns - 1) * g.gap <= g.width - 10 + 1e-9)
  }
})

test('100 labels generate exactly 28+28+28+16 without printable cut borders', () => {
  const c = caps(), d = design(c)
  const conf = { ...createExportConfiguration(c, 'PRINT_PDF'), composition: 'REPEATED_GRID', quantity: 100, sheetSizeId: 'TABLOID' }
  assert.equal(validateExportConfiguration(conf, c), true)
  const pages = buildExportPages(d, [], conf)
  assert.equal(pages.length, 4)
  assert.deepEqual(pages.map((p) => (p.html.match(/data-flat-copy=/g) ?? []).length), [28, 28, 28, 16])
  assert.ok(pages.every((p) => p.width === 279.4 && p.height === 431.8 && p.vectorPrint && !p.printBoxes))
  for (const page of pages) assert.doesNotMatch(page.html, /editor-guide|CutContour|data-print-mark|data-print-contour|stroke-dasharray/)
  for (const quantity of [0, -1, 1.5, Infinity, 10001]) assert.equal(validateExportConfiguration({ ...conf, quantity }, c), false)
  assert.equal(validateExportConfiguration({ ...conf, pages: [0] }, c), false)
  assert.equal(validateExportConfiguration({ ...conf, finish: 'OTHER' }, c), false)
  assert.equal(flatPrintFileSuffix(conf, c), '-circular-50x50mm-bleed3mm-TABLOID-100u-medio-corte')
})

test('single PDF extends background, not foreground; boxes are physical and source stays unchanged', () => {
  const c = caps(), d = design(c), before = structuredClone(d.document), conf = createExportConfiguration(c, 'PRINT_PDF')
  const page = buildExportPages(d, [], conf)[0]
  assert.equal(page.width, 56); assert.equal(page.height, 56)
  assert.match(page.html, /viewBox="-60 -60 1120 1120"/)
  assert.match(page.html, /translate\(200 530\)/)
  assert.match(page.html, /data-print-content=/)
  assert.deepEqual(page.printBoxes.trim, { x: 3, y: 3, width: 50, height: 50 })
  assert.deepEqual(d.document, before)
  assert.equal(getExportRenderBlocker(d, conf), null)
  assert.equal(usesReferenceArtwork({ ...d, modality: 'BOTH' }), true)
  const pdf = new jsPDF({ unit: 'mm', format: [56, 56] })
  applyPdfPrintBoxes(pdf, page)
  const raw = pdf.output()
  assert.match(raw, /\/TrimBox \[8\.5039/)
  assert.match(raw, /\/BleedBox \[0\. 0\. 158\.7401/)
  assert.match(raw, /\/CropBox/)
  assert.throws(() => buildExportPages({ ...d, document: createStickerDocument(60, 40) }, [], conf), /proporción/)
})

test('print artwork stays clean in every shape and finish; crop marks stay outside the bleed', () => {
  for (const shape of ['CIRCLE', 'SQUARE', 'ROUNDED', 'RECTANGLE']) {
    const c = caps(shape, 30, 30), conf = { ...createExportConfiguration(c, 'PRINT_PDF'),
      width: 30, height: 30, sizeId: c.print.sizes.presets.find((s) => s.width === 30 && s.height === 30).id }
    for (const finish of c.print.flatArtwork.finishes) {
      const page = buildExportPages(design(c, 30, 30), [], { ...conf, finish })[0]
      assert.equal(page.width, 36); assert.equal(page.height, 36)
      assert.doesNotMatch(page.html, /data-print-contour|stroke-dasharray|#ff00ff|data-cut-preview|data-print-mark/)
      assert.deepEqual(page.printBoxes.trim, { x: 3, y: 3, width: 30, height: 30 })
    }
    const radius = shape === 'CIRCLE' ? 15 : shape === 'ROUNDED' ? c.print.flatArtwork.cornerRadiusMm : 0
    const path = flatCutPath(30, 30, radius)
    assert.equal(path.at(-1).op, 'h')
    assert.equal(path.filter((s) => s.op === 'c').length, radius ? 4 : 0)
    const offCaps = { ...c, print: { ...c.print, cropMarks: 'OFF' } }
    const offPage = buildExportPages(design(offCaps, 30, 30), [], { ...conf, cropMarks: false })[0]
    assert.doesNotMatch(offPage.html, /data-print-contour|data-print-mark|stroke-dasharray/)
    const markCaps = { ...c, print: { ...c.print, cropMarks: 'OPTIONAL' } }
    const markedPage = buildExportPages(design(markCaps, 30, 30), [], { ...conf, cropMarks: true })[0]
    assert.equal((markedPage.html.match(/data-print-mark="cut"/g) ?? []).length, 8)
    assert.match(markedPage.html, /x1="-7" y1="0" x2="-4" y2="0"/)
    assert.doesNotMatch(markedPage.html, /data-print-contour|stroke-dasharray/)
    assert.deepEqual(markedPage.printBoxes.trim, { x: 8, y: 8, width: 30, height: 30 })
  }
  const c = caps('CIRCLE'), conf = { ...createExportConfiguration(c, 'PRINT_PDF'), composition: 'REPEATED_GRID', quantity: 100, sheetSizeId: 'TABLOID' }
  const pages = buildExportPages(design(c), [], conf)
  for (const page of pages) assert.doesNotMatch(page.html, /data-print-contour|stroke-dasharray/)
  const rotated = caps('ROUNDED', 60, 40), rotatedConf = { ...createExportConfiguration(rotated, 'PRINT_PDF'), composition: 'REPEATED_GRID', sheetSizeId: 'A4' }
  const rotatedPage = buildExportPages(design(rotated, 60, 40), [], rotatedConf)[0]
  assert.match(rotatedPage.html, /translate\(40 0\) rotate\(90\)/)
  assert.match(rotatedPage.html, /width="60" height="40" viewBox="0 0 60 40"/)
  assert.doesNotMatch(rotatedPage.html, /data-print-contour|stroke-dasharray/)
  for (const args of [[0, 30, 0], [30, 30, -1], [30, 30, 16], [NaN, 30, 0]]) assert.throws(() => flatCutPath(...args))
})
