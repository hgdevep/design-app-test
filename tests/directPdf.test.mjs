import test from 'node:test'
import assert from 'node:assert/strict'
import { getPdfRasterSize, buildDirectPdf } from '../src/helpers/directPdfExport.ts'

test('PDF raster size uses physical mm and configured DPI, not screen pixels', () => {
  assert.deepEqual(getPdfRasterSize(297, 210, 300), { width: 3508, height: 2481 })
  assert.deepEqual(getPdfRasterSize(210, 297, 300), { width: 2481, height: 3508 })
  assert.deepEqual(getPdfRasterSize(25.4, 25.4, 72), { width: 72, height: 72 })
})

test('Tabloid and A3 at 300 DPI fit in either orientation, including crop-mark space', () => {
  assert.deepEqual(getPdfRasterSize(279.4, 431.8, 300), { width: 3300, height: 5100 })
  assert.deepEqual(getPdfRasterSize(431.8, 279.4, 300), { width: 5100, height: 3300 })
  assert.deepEqual(getPdfRasterSize(289.4, 441.8, 300), { width: 3419, height: 5219 })
  assert.deepEqual(getPdfRasterSize(297, 420, 300), { width: 3508, height: 4961 })
  assert.deepEqual(getPdfRasterSize(420, 297, 300), { width: 4961, height: 3508 })
  assert.deepEqual(getPdfRasterSize(307, 430, 300), { width: 3626, height: 5079 })
})

test('PDF rejects invalid dimensions and canvas allocations without reducing quality silently', () => {
  for (const value of [0, -1, NaN, Infinity]) {
    assert.throws(() => getPdfRasterSize(value, 210, 300), /inválidas/)
    assert.throws(() => getPdfRasterSize(210, value, 300), /inválidas/)
    assert.throws(() => getPdfRasterSize(210, 297, value), /inválidas/)
  }
  assert.throws(() => getPdfRasterSize(1000, 1000, 1200), /resolución/)
  assert.throws(() => getPdfRasterSize(600, 600, 300), /resolución/)
  assert.throws(() => getPdfRasterSize(381, 381, 300), /límite de resolución de la app \(20 megapíxeles/)
  assert.throws(() => getPdfRasterSize(900, 50, 300), /8192 píxeles por lado/)
})

test('PDF preflights every sheet and page count before accessing browser resources', async () => {
  await assert.rejects(buildDirectPdf([], 300, 'Empty'), /1 y 100/)
  const page = { index: 0, width: 210, height: 297, html: '' }
  await assert.rejects(buildDirectPdf(Array(101).fill(page), 300, 'Many'), /1 y 100/)
  await assert.rejects(buildDirectPdf([page, { ...page, width: 1000, height: 1000 }], 1200, 'Large'), /resolución/)
  await assert.rejects(buildDirectPdf(Array(20).fill(page), 300, 'Total pixels'), /límite total/)
  await assert.rejects(buildDirectPdf(Array(8).fill({ ...page, width: 279.4, height: 431.8 }), 300, 'Tabloid total pixels'), /límite total/)
  const aborted = new AbortController()
  aborted.abort()
  await assert.rejects(buildDirectPdf([page], 300, 'Cancelled', { signal: aborted.signal }), { name: 'AbortError' })
})
