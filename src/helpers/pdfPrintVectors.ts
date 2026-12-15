import { minimumQrModuleMm, qrGeometry, resolveQrBackgroundColor } from './designQrCode.ts'
import { flatCutPath, type FlatCutPathOp } from './flatCutPath.ts'

export type PdfPoint = { x: number; y: number }
export type PdfPrintVector = { kind: 'polygon'; points: PdfPoint[]; fill: string }
  | { kind: 'line'; points: PdfPoint[]; dashed: boolean; stroke: string; width: number }
  | { kind: 'contour'; path: FlatCutPathOp[]; dashed: boolean; stroke: string; width: number }

/** Measure the exact nested SVG transforms used by preview; PDF uses mm. */
export function collectPdfPrintVectors(doc: Document): PdfPrintVector[] {
  const sheet = doc.querySelector('.export-sheet, .export-page')!
  const origin = sheet.getBoundingClientRect()
  const mm = 25.4 / 96
  const result: PdfPrintVector[] = []
  if (doc.querySelector('[data-qr-placeholder]')) throw new Error('El diseño tiene un QR sin destino público.')
  for (const node of doc.querySelectorAll<SVGGraphicsElement>('[data-qr-code]')) {
    const matrix = node.getScreenCTM()
    if (!matrix) throw new Error('No se pudo medir el QR para impresión.')
    const { size, runs } = qrGeometry(node.getAttribute('data-qr-payload') ?? '')
    const point = (x: number, y: number): PdfPoint => {
      const p = new DOMPoint(x, y).matrixTransform(matrix)
      return { x: (p.x - origin.left) * mm, y: (p.y - origin.top) * mm }
    }
    const rectangle = (x: number, y: number, width: number, height: number) =>
      [point(x, y), point(x + width, y), point(x + width, y + height), point(x, y + height)]
    const mx = Math.hypot(matrix.a, matrix.b) * mm, my = Math.hypot(matrix.c, matrix.d) * mm
    if (Math.min(mx, my) < minimumQrModuleMm - 0.0001) throw new Error('El QR es demasiado pequeño para imprimir. Amplíalo: cada módulo necesita al menos 0,35 mm.')
    if (Math.abs(mx - my) > 0.001 || Math.abs(matrix.a * matrix.c + matrix.b * matrix.d) > 0.001) {
      throw new Error('El QR está deformado. Usa escalas uniformes, también en sus grupos.')
    }
    const face = node.closest<SVGSVGElement>('svg[data-tent-face],svg[data-flat-face]')
    if (face?.hasAttribute('data-tent-face')) {
      // Nested SVG bounding boxes include overflowing bleed artwork. Measure
      // the CUT viewport, not that painted bounding box, for safe-zone checks.
      const faceMatrix = face.getScreenCTM()!
      const box = face.viewBox.baseVal
      const corners = [[box.x, box.y], [box.x + box.width, box.y], [box.x + box.width, box.y + box.height], [box.x, box.y + box.height]]
        .map(([x, y]) => new DOMPoint(x, y).matrixTransform(faceMatrix))
      const bounds = { left: Math.min(...corners.map((p) => p.x)), right: Math.max(...corners.map((p) => p.x)),
        top: Math.min(...corners.map((p) => p.y)), bottom: Math.max(...corners.map((p) => p.y)) }
      const safe = Number(face.dataset.safeMm ?? 0)
      for (const p of rectangle(0, 0, size, size)) {
        if (p.x < (bounds.left - origin.left) * mm + safe - 0.01 || p.x > (bounds.right - origin.left) * mm - safe + 0.01
          || p.y < (bounds.top - origin.top) * mm + safe - 0.01 || p.y > (bounds.bottom - origin.top) * mm - safe + 0.01) {
          throw new Error('El QR invade la zona de corte o doblez. Muévelo dentro de la zona segura de la cara.')
        }
      }
    }
    for (let parent: Element | null = node; parent && parent !== face && parent !== sheet; parent = parent.parentElement) {
      const bleedMask = face?.hasAttribute('data-flat-face') && parent.parentNode === face
      if (Number(parent.getAttribute('opacity') ?? 1) !== 1 || (parent.hasAttribute('clip-path') && !bleedMask)) {
        throw new Error('El QR debe imprimirse sin transparencia ni grupos que lo recorten.')
      }
    }
    const background = resolveQrBackgroundColor(node.querySelector('[data-qr-background]')?.getAttribute('fill'))
    if (background) result.push({ kind: 'polygon', points: rectangle(0, 0, size, size), fill: background })
    for (const run of runs) result.push({ kind: 'polygon', points: rectangle(run.x, run.y, run.width, 1), fill: '#000000' })
  }
  for (const node of doc.querySelectorAll<SVGLineElement>('line[data-print-mark]')) {
    const matrix = node.getScreenCTM()
    if (!matrix) throw new Error('No se pudieron medir las marcas de imprenta.')
    const point = (x: number, y: number) => {
      const p = new DOMPoint(x, y).matrixTransform(matrix)
      return { x: (p.x - origin.left) * mm, y: (p.y - origin.top) * mm }
    }
    const stroke = node.getAttribute('stroke') ?? '#000000'
    const width = Number(node.getAttribute('stroke-width') ?? '0.0882') * Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c)) * mm
    result.push({ kind: 'line', dashed: Boolean(node.getAttribute('stroke-dasharray') && node.getAttribute('stroke-dasharray') !== 'none'),
      stroke: /^#[\da-f]{6}$/i.test(stroke) ? stroke : '#000000', width: Number.isFinite(width) && width > 0 ? width : 0.0882,
      points: [point(node.x1.baseVal.value, node.y1.baseVal.value), point(node.x2.baseVal.value, node.y2.baseVal.value)] })
  }
  for (const node of doc.querySelectorAll<SVGGraphicsElement>('[data-print-contour]')) {
    const matrix = node.getScreenCTM()
    if (!matrix) throw new Error('No se pudo medir el borde de corte.')
    const path = flatCutPath(Number(node.dataset.widthMm), Number(node.dataset.heightMm), Number(node.dataset.radiusMm))
      .map((step) => {
        const c: number[] = []
        for (let i = 0; i < step.c.length; i += 2) {
          const p = new DOMPoint(step.c[i], step.c[i + 1]).matrixTransform(matrix)
          c.push((p.x - origin.left) * mm, (p.y - origin.top) * mm)
        }
        return { op: step.op, c }
      })
    result.push({ kind: 'contour', path, dashed: true, stroke: '#000000', width: 0.0882 })
  }
  return result
}
