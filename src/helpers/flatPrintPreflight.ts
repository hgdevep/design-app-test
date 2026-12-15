import type { ExportShape } from '../data/entities/TemplateExportConfiguration.ts'
import { flatPrintGeometry, pointInFlatShape } from './flatPrintGeometry.ts'
import { qrGeometry } from './designQrCode.ts'
import { printCriticalPoints } from './flatPrintBounds.ts'

/** Actual loaded glyph bounds and nested transforms, not an estimated text box. */
export function preflightFlatPrint(doc: Document) {
  for (const face of doc.querySelectorAll<SVGSVGElement>('svg[data-flat-face]')) {
    const matrix = face.getScreenCTM()
    if (!matrix) throw new Error('No se pudo medir la pieza para imprimir.')
    const inverse = matrix.inverse(), box = face.viewBox.baseVal
    const shape = face.dataset.shape as ExportShape
    const g = flatPrintGeometry(box.width, box.height, shape, 0, Number(face.dataset.safeMm), Number(face.dataset.radiusMm))
    for (const node of face.querySelectorAll<SVGGraphicsElement>('[data-print-critical]')) {
      if (node.dataset.printCritical === 'text' && /\{\{[^{}]+\}\}/.test(node.textContent ?? '')) {
        throw new Error(`Completa el contenido de «${node.dataset.printLabel}» antes de imprimir.`)
      }
      const points = printCriticalPoints(node, inverse)
      if (!points.length) continue // absent optional logo, transparent image or empty text
      if (points.some((p) => !pointInFlatShape(p, g.safe))) {
        throw new Error(`«${node.dataset.printLabel}» invade el corte o la zona segura. Muévelo hacia el centro o usa un tamaño mayor.`)
      }
      // Nested clipping must not hide overflowing glyphs or a logo without warning.
      for (let parent: Element | null = node.parentElement; parent && parent !== face; parent = parent.parentElement) {
        if (parent.hasAttribute('clip-path') && parent.parentNode !== face) {
          throw new Error(`«${node.dataset.printLabel}» está dentro de un grupo con recorte. Retira ese recorte antes de imprimir.`)
        }
      }
    }
    for (const qr of face.querySelectorAll<SVGGraphicsElement>('[data-qr-code]')) {
      const transform = qr.getScreenCTM()!
      const { size } = qrGeometry(qr.getAttribute('data-qr-payload') ?? '')
      // Existing QR contract has no automatic backing or margin. Reserve four modules.
      const points = [[-4, -4], [size + 4, -4], [size + 4, size + 4], [-4, size + 4]]
        .map(([x, y]) => new DOMPoint(x, y).matrixTransform(transform).matrixTransform(inverse))
      if (points.some((p) => !pointInFlatShape(p, g.safe))) throw new Error('El QR necesita cuatro módulos libres alrededor, dentro de la zona segura. Amplía la pieza o muévelo.')
      const moduleMm = Math.hypot(transform.a, transform.b) / Math.hypot(matrix.a, matrix.b)
      if ((size + 8) * moduleMm < 20 - 0.01) throw new Error('El QR con su espacio libre debe medir al menos 20 mm. Amplíalo o usa otra variante sin QR.')
      for (const other of face.querySelectorAll<SVGGraphicsElement>('[data-print-critical]')) {
        if (other.contains(qr)) continue
        const corners = printCriticalPoints(other, transform.inverse())
        if (!corners.length) continue
        if (Math.max(...corners.map((p) => p.x)) > -4 && Math.min(...corners.map((p) => p.x)) < size + 4
          && Math.max(...corners.map((p) => p.y)) > -4 && Math.min(...corners.map((p) => p.y)) < size + 4) {
          throw new Error(`«${other.dataset.printLabel}» se superpone al QR o a su espacio libre. Separa ambos elementos antes de imprimir.`)
        }
      }
    }
  }
}
