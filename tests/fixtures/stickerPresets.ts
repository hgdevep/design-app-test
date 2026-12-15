import type { ExportShape, TemplatePrintConfiguration } from '../../src/data/entities/TemplateExportConfiguration.ts'
import type { TemplateDocument } from '../../src/data/entities/DesignTemplate.ts'
import { PAPER_SIZES } from '../../src/helpers/templateExportConfiguration.ts'

/** Test fixtures only. The application receives these values through template JSON. */
export const STICKER_MOLDS = [
  { shape: 'CIRCLE', name: 'Circular', width: 50, height: 50 },
  { shape: 'SQUARE', name: 'Cuadrado', width: 50, height: 50 },
  ...(['RECTANGLE', 'ROUNDED'] as const).flatMap((shape) => [[40, 20], [50, 30], [60, 40], [70, 50], [80, 40], [100, 50]]
    .map(([width, height]) => ({ shape, name: shape === 'ROUNDED' ? 'Redondeado' : 'Rectangular', width, height }))),
] as const

export function createStickerPrintConfiguration(shape: ExportShape, width = 50, height = 50): TemplatePrintConfiguration {
  const pairs = ['CIRCLE', 'SQUARE'].includes(shape)
    ? [50, 30, 40, 60, 70, 80, 100].map((n) => [n, n])
    : [[width, height], ...[[40, 20], [50, 30], [60, 40], [70, 50], [80, 40], [100, 50]]
      .filter(([w, h]) => (w !== width || h !== height) && Math.abs(w / h - width / height) < 1e-6)]
  return {
    flatArtwork: { cornerRadiusMm: shape === 'ROUNDED' ? 5 : 0, finishes: ['KISS_CUT', 'DIE_CUT'], allowRotation90: true },
    layouts: ['SINGLE_PAGE', 'REPEATED_GRID'], orientations: ['ORIGINAL'], shapes: [shape],
    sizes: { presets: pairs.map(([w, h]) => ({ id: `CUT_${w}_${h}`, name: shape === 'CIRCLE' ? `Ø ${w / 10} cm` : `${w / 10} × ${h / 10} cm`, width: w, height: h })),
      allowCustom: false, min: 10, max: 200 },
    bleedMm: 3, safeZoneMm: 3, rasterDpi: 300, cropMarks: 'OFF',
    sheet: { sizes: ['LETTER', 'TABLOID', 'A4', 'A3'].map((id) => structuredClone(PAPER_SIZES.find((size) => size.id === id)!)), marginMm: 10, gapMm: 2 },
  }
}

/** A blank brand template, not a new product-specific document schema. */
export function createStickerDocument(width: number, height: number): TemplateDocument {
  const h = 1000 * height / width
  return {
    version: 1, width: 1000, height: h, background: '{{brand.color0}}',
    layers: [
      { id: 'logo', type: 'image', src: '{{brand.logo}}', x: 350, y: h * 0.25, width: 300, height: h * 0.22, fit: 'contain' },
      { id: 'name', type: 'text', text: '{{brand.name}}', x: 200, y: h * 0.53, width: 600, height: h * 0.18,
        fontFamily: '{{brand.titleFont}}', fontSize: h * 0.065, align: 'center', fill: '{{brand.color2}}' },
    ],
  }
}
