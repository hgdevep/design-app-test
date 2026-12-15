import type { ExportShape } from '../data/entities/TemplateExportConfiguration.ts'
import { flatPrintGeometry, fitPointsToFlatShape, pointInFlatShape } from './flatPrintGeometry.ts'
import { qrGeometry } from './designQrCode.ts'
import { withExportTimeout } from './browserExportResources.ts'
import { preparePrintLogoBounds, printCriticalPoints } from './flatPrintBounds.ts'

/** Run after fonts load, using real glyph bounds in trim-space millimetres. */
export function fitFlatPrintContent(doc: Document) {
  for (const face of doc.querySelectorAll<SVGSVGElement>('svg[data-flat-face]')) {
    const groups = [...face.querySelectorAll<SVGGElement>('[data-print-content]')]
    if (!groups.length) continue
    // Only our outer wrappers are reset; saved layer transforms remain untouched.
    groups.forEach((group) => group.removeAttribute('transform'))
    const matrix = face.getScreenCTM()
    if (!matrix) throw new Error('No se pudo medir la pieza para imprimir.')
    // Some embedded browsers expose the legacy SVGMatrix from getScreenCTM.
    const inverse = new DOMMatrix([matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f]).inverse()
    const box = face.viewBox.baseVal
    const safe = flatPrintGeometry(box.width, box.height, face.dataset.shape as ExportShape, 0,
      Number(face.dataset.safeMm), Number(face.dataset.radiusMm)).safe
    const measure = () => {
      const points: DOMPoint[] = []
      const corners = (node: SVGGraphicsElement, x: number, y: number, width: number, height: number) => {
        const transform = node.getScreenCTM()
        if (!transform) throw new Error('No se pudo medir un elemento de impresión.')
        for (const [px, py] of [[x, y], [x + width, y], [x + width, y + height], [x, y + height]]) {
          points.push(new DOMPoint(px, py).matrixTransform(transform).matrixTransform(inverse))
        }
      }
      for (const node of face.querySelectorAll<SVGGraphicsElement>('[data-print-critical]')) {
        points.push(...printCriticalPoints(node, inverse))
      }
      // Quiet zones participate in the fit, not only the visible QR modules.
      for (const qr of face.querySelectorAll<SVGGraphicsElement>('[data-qr-code]')) {
        const { size } = qrGeometry(qr.getAttribute('data-qr-payload') ?? '')
        corners(qr, -4, -4, size + 8, size + 8)
      }
      return points
    }
    let adjustment = new DOMMatrix()
    for (let pass = 0; pass < 8; pass++) {
      const points = measure()
      if (points.every((p) => pointInFlatShape(p, safe, 0))) break
      // Hinting can slightly change glyph bounds after scaling. Remeasure the
      // actual result and leave 0.05 mm of numerical clearance inside safety.
      const clearance = Math.min(0.05, safe.width / 10, safe.height / 10)
      const target = { x: safe.x + clearance, y: safe.y + clearance, width: safe.width - 2 * clearance,
        height: safe.height - 2 * clearance, radius: Math.max(0, safe.radius - clearance) }
      const fit = fitPointsToFlatShape(points, target)
      adjustment = new DOMMatrix([fit.scale, 0, 0, fit.scale, fit.x, fit.y]).multiply(adjustment)
      for (const group of groups) {
        const parent = group.parentNode as SVGGraphicsElement
        const parentMatrix = parent.getScreenCTM()
        if (!parentMatrix) throw new Error('No se pudo adaptar el contenido de impresión.')
        const toFace = inverse.multiply(parentMatrix)
        const m = toFace.inverse().multiply(adjustment).multiply(toFace)
        group.setAttribute('transform', `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`)
      }
    }
    face.dataset.contentScale = String(adjustment.a)
  }
}

/** Identical frozen-font geometry for PDF and its script-free preview. */
export async function prepareFlatPrintLayout(doc: Document, css: string, signal?: AbortSignal) {
  if (!doc.querySelector('[data-flat-face]')) return
  const embedded = doc.createElement('style')
  embedded.textContent = css
  doc.head.append(embedded)
  await withExportTimeout(Promise.all([...doc.querySelectorAll<SVGTextElement>('svg text')].map((text) => {
    const style = doc.defaultView!.getComputedStyle(text)
    return doc.fonts.load(`${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`, text.textContent ?? '')
  })), signal)
  await preparePrintLogoBounds(doc, signal)
  fitFlatPrintContent(doc)
}
