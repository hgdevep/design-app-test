export type FlatCutPathOp = { op: 'm' | 'l' | 'c' | 'h'; c: number[] }

/** Closed Bézier outline in local mm, shared by all flat shapes. */
export function flatCutPath(width: number, height: number, radius: number): FlatCutPathOp[] {
  if (![width, height, radius].every(Number.isFinite) || Math.min(width, height) <= 0
    || radius < 0 || radius > Math.min(width, height) / 2) throw new Error('Contorno de corte inválido.')
  if (!radius) return [
    { op: 'm', c: [0, 0] }, { op: 'l', c: [width, 0] }, { op: 'l', c: [width, height] }, { op: 'l', c: [0, height] }, { op: 'h', c: [] },
  ]
  const r = radius, k = r * 0.5522847498307936
  return [
    { op: 'm', c: [r, 0] }, { op: 'l', c: [width - r, 0] },
    { op: 'c', c: [width - r + k, 0, width, r - k, width, r] },
    { op: 'l', c: [width, height - r] },
    { op: 'c', c: [width, height - r + k, width - r + k, height, width - r, height] },
    { op: 'l', c: [r, height] },
    { op: 'c', c: [r - k, height, 0, height - r + k, 0, height - r] },
    { op: 'l', c: [0, r] }, { op: 'c', c: [0, r - k, r - k, 0, r, 0] }, { op: 'h', c: [] },
  ]
}
