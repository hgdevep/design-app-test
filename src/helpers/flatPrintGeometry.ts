import type { ExportShape, TemplatePrintConfiguration } from '../data/entities/TemplateExportConfiguration.ts'

export const mmToPt = (mm: number) => mm * 72 / 25.4
export const mmToRasterPx = (mm: number, dpi = 300) => Math.ceil(mm * dpi / 25.4)

/** Coordinates are relative to trim top-left, in mm. */
export function flatPrintGeometry(width: number, height: number, shape: ExportShape, bleed: number, safe: number, radius = 0) {
  if (![width, height, bleed, safe, radius].every(Number.isFinite) || Math.min(width, height) <= 0
    || Math.min(bleed, safe, radius) < 0 || 2 * safe >= Math.min(width, height)
    || !['RECTANGLE', 'SQUARE', 'CIRCLE', 'ROUNDED'].includes(shape)
    || (['CIRCLE', 'SQUARE'].includes(shape) && width !== height)
    || (shape === 'ROUNDED' && radius > Math.min(width, height) / 2)) throw new Error('Geometría de corte inválida.')
  const region = (inset: number) => ({
    x: inset, y: inset, width: width - 2 * inset, height: height - 2 * inset,
    radius: shape === 'CIRCLE' ? width / 2 - inset : shape === 'ROUNDED' ? Math.max(0, radius - inset) : 0,
  })
  return { shape, trim: region(0), bleed: region(-bleed), safe: region(safe) }
}

export function pointInFlatShape(point: { x: number; y: number }, region: { x: number; y: number; width: number; height: number; radius: number }, tolerance = 0.01) {
  const x = point.x - region.x, y = point.y - region.y, { width, height, radius } = region
  if (x < -tolerance || y < -tolerance || x > width + tolerance || y > height + tolerance) return false
  const dx = Math.max(radius - x, 0, x - (width - radius))
  const dy = Math.max(radius - y, 0, y - (height - radius))
  return dx * dx + dy * dy <= (radius + tolerance) ** 2
}

/** Fit the complete composition uniformly; never enlarge or change the physical cut. */
export function fitPointsToFlatShape(points: { x: number; y: number }[], region: ReturnType<typeof flatPrintGeometry>['safe']) {
  if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error('No se pudo medir el contenido de impresión.')
  if (!points.length || points.every((p) => pointInFlatShape(p, region, 0))) return { scale: 1, x: 0, y: 0 }
  const cx = (Math.min(...points.map((p) => p.x)) + Math.max(...points.map((p) => p.x))) / 2
  const cy = (Math.min(...points.map((p) => p.y)) + Math.max(...points.map((p) => p.y))) / 2
  const tx = region.x + region.width / 2, ty = region.y + region.height / 2
  const fits = (scale: number) => points.every((p) => pointInFlatShape({ x: tx + (p.x - cx) * scale, y: ty + (p.y - cy) * scale }, region, 0))
  let low = 0, high = 1
  if (fits(1)) low = 1
  else for (let i = 0; i < 48; i++) {
    const mid = (low + high) / 2
    if (fits(mid)) low = mid
    else high = mid
  }
  const scale = low === 1 ? 1 : low * (1 - 1e-8)
  return { scale, x: tx - cx * scale, y: ty - cy * scale }
}

/** Uniform grid, centered inside margins. Gap is measured between bleed boxes, not cuts. */
export function flatPrintGrid(width: number, height: number, print: TemplatePrintConfiguration, sheetId: string, marks: boolean) {
  const sheet = print.sheet.sizes.find((size) => size.id === sheetId)
  if (!sheet) throw new Error('Selecciona un papel permitido.')
  if (![width, height, sheet.width, sheet.height].every((v) => Number.isFinite(v) && v > 0)
    || ![print.bleedMm, print.sheet.gapMm, print.sheet.marginMm].every((v) => Number.isFinite(v) && v >= 0)) {
    throw new Error('Medidas de imposición inválidas.')
  }
  const padding = print.bleedMm + (marks ? 5 : 0), gap = print.sheet.gapMm, margin = print.sheet.marginMm
  const availableWidth = sheet.width - 2 * margin, availableHeight = sheet.height - 2 * margin
  const grid = (rotated: boolean) => {
    const cellWidth = (rotated ? height : width) + 2 * padding, cellHeight = (rotated ? width : height) + 2 * padding
    const columns = Math.max(0, Math.floor((availableWidth + gap) / (cellWidth + gap) + 1e-9))
    const rows = Math.max(0, Math.floor((availableHeight + gap) / (cellHeight + gap) + 1e-9))
    return { columns, rows, count: columns * rows, rotated, cellWidth, cellHeight,
      startX: margin + (availableWidth - (columns * cellWidth + Math.max(0, columns - 1) * gap)) / 2,
      startY: margin + (availableHeight - (rows * cellHeight + Math.max(0, rows - 1) * gap)) / 2,
      width: sheet.width, height: sheet.height, margin, gap, padding }
  }
  const original = grid(false), rotated = grid(true)
  return print.flatArtwork?.allowRotation90 && rotated.count > original.count ? rotated : original
}

export function flatShapeSvg(shape: ExportShape, region: { x: number; y: number; width: number; height: number; radius: number }) {
  const { x, y, width, height, radius } = region
  return shape === 'CIRCLE'
    ? `<circle cx="${x + width / 2}" cy="${y + height / 2}" r="${width / 2}"/>`
    : `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}"/>`
}
