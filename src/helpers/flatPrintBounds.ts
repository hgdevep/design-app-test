import { withExportTimeout } from './browserExportResources.ts'

type Point = { x: number; y: number }
type LogoOutline = { width: number; height: number; points: Point[] }
const rectangle = (x: number, y: number, width: number, height: number): Point[] =>
  [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }]

/** A convex safe region only needs the convex hull of the painted pixel cells. */
function hull(points: Point[]): Point[] {
  const sorted = points.sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const half = (input: Point[]) => {
    const result: Point[] = []
    for (const p of input) {
      while (result.length > 1 && cross(result.at(-2)!, result.at(-1)!, p) <= 0) result.pop()
      result.push(p)
    }
    return result.slice(0, -1)
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}

async function logoOutline(source: string, signal?: AbortSignal): Promise<LogoOutline> {
  const image = new Image()
  const canvas = document.createElement('canvas')
  try {
    // Export resources already froze this image to a local data URL.
    image.src = source
    await withExportTimeout(image.decode(), signal)
    const width = image.naturalWidth, height = image.naturalHeight
    if (!width || !height) throw new Error('No se pudo medir el logo de impresión.')
    // Bound memory; large images fall back conservatively to their painted viewport.
    if (width * height > 4_000_000) return { width, height, points: rectangle(0, 0, width, height) }
    canvas.width = width; canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('No se pudo medir el logo de impresión.')
    context.drawImage(image, 0, 0)
    const pixels = context.getImageData(0, 0, width, height).data, edges: Point[] = []
    for (let y = 0; y < height; y++) {
      signal?.throwIfAborted()
      let left = width, right = -1
      for (let x = 0; x < width; x++) if (pixels[(y * width + x) * 4 + 3] > 0) {
        left = Math.min(left, x); right = x
      }
      if (right >= left) edges.push(...rectangle(left, y, right - left + 1, 1))
    }
    return { width, height, points: hull(edges) }
  } finally { image.src = ''; canvas.width = 0; canvas.height = 0 }
}

/** Ignore transparent padding and SVG contain-letterboxing, not real white ink. */
export async function preparePrintLogoBounds(doc: Document, signal?: AbortSignal) {
  const cache = new Map<string, Promise<LogoOutline>>()
  for (const node of doc.querySelectorAll<SVGImageElement>('[data-print-critical="image"] image')) {
    signal?.throwIfAborted()
    const source = node.getAttribute('href') ?? ''
    if (!source.startsWith('data:image/')) continue
    let pending = cache.get(source)
    if (!pending) { pending = logoOutline(source, signal); cache.set(source, pending) }
    const outline = await pending
    const width = node.width.baseVal.value, height = node.height.baseVal.value
    const aspect = node.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet'
    // Custom clipping and cover/stretched images keep conservative viewport bounds.
    if (aspect !== 'xMidYMid meet') continue
    const scale = Math.min(width / outline.width, height / outline.height)
    const x = node.x.baseVal.value + (width - outline.width * scale) / 2
    const y = node.y.baseVal.value + (height - outline.height * scale) / 2
    node.setAttribute('data-print-visible-points', JSON.stringify(outline.points.map((p) => ({ x: x + p.x * scale, y: y + p.y * scale }))))
  }
}

/** Shared by fitting and preflight so invisible padding cannot force a shrink. */
export function printCriticalPoints(node: SVGGraphicsElement, inverse: DOMMatrix): DOMPoint[] {
  const image = node.dataset.printCritical === 'image'
    ? node.querySelector<SVGImageElement>('image[data-print-visible-points]') : null
  const measured = image ?? node
  const bounds = measured.getBBox()
  if (!bounds.width || !bounds.height) return []
  const points: Point[] = image ? JSON.parse(image.getAttribute('data-print-visible-points')!) : rectangle(bounds.x, bounds.y, bounds.width, bounds.height)
  const transform = measured.getScreenCTM()
  if (!transform) throw new Error('No se pudo medir un elemento de impresión.')
  return points.map((p) => new DOMPoint(p.x, p.y).matrixTransform(transform).matrixTransform(inverse))
}
