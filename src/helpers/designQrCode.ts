import QRCode from 'qrcode'
import type { TemplateDocument, TemplateLayer } from '../data/entities/DesignTemplate.ts'
import type { Design } from '../data/entities/Design.ts'

export const qrBinding = '{{design.qrCode}}'
export const minimumQrModuleMm = 0.35

export function isQrLayer(layer: TemplateLayer): boolean {
  return layer.type === 'qrCode' || (layer.type === 'image' && /^\{\{\s*design\.qrCode\s*\}\}$/.test(layer.src ?? ''))
}

export function hasDesignQrCode(document: TemplateDocument | null | undefined): boolean {
  return Boolean(document?.layers.some(function visit(layer): boolean { return isQrLayer(layer) || Boolean(layer.children?.some(visit)) }))
}

const runtimeEnvironment = () => import.meta.env?.VITE_ENVIRONMENT ?? 'production'
const isLoopback = (hostname: string) => hostname === 'localhost' || hostname.endsWith('.localhost')
  || /^127(?:\.\d{1,3}){3}$/.test(hostname) || hostname === '[::1]'

function configuredPublicOrigin(): string {
  const configured = import.meta.env?.VITE_PUBLIC_APP_URL
  if (configured) return configured
  return typeof window !== 'undefined' ? window.location.origin : ''
}

export function publicDesignUrl(code: string, origin = configuredPublicOrigin(), environment = runtimeEnvironment()): string | null {
  try {
    const base = new URL(origin)
    const local = isLoopback(base.hostname)
    const development = environment === 'development'
    if ((base.protocol !== 'https:' && !(development && local && base.protocol === 'http:'))
      || base.username || base.password || base.pathname !== '/' || base.search || base.hash
      || (local && !development) || base.hostname === '0.0.0.0' || !code.trim()) return null
    return `${base.origin}/v/${encodeURIComponent(code)}`
  } catch { return null }
}

/** The renderer and Konva must use the same environment policy as URL generation. */
export function isQrCodeUrl(value: string, environment = runtimeEnvironment()): boolean {
  if (!value || /[\s{}]/.test(value)) return false
  try {
    const url = new URL(value)
    return !url.username && !url.password && publicDesignUrl('qr', url.origin, environment) !== null
  } catch { return false }
}

export function designQrUrl(design: Pick<Design, 'qrCode'>, origin?: string, environment = runtimeEnvironment()): string | null {
  const target = design.qrCode?.target
  return target && target.status === 'ACTIVE' && ['DIGITAL', 'BOTH'].includes(target.modality)
    ? publicDesignUrl(target.publicCode, origin, environment) : null
}

/** Bare matrix, with no background or added margin, shared by all renderers. */
export function qrGeometry(url: string) {
  const matrix = QRCode.create(url, { errorCorrectionLevel: 'M' }).modules
  const runs: { x: number; y: number; width: number }[] = []
  for (let y = 0; y < matrix.size; y++) {
    for (let x = 0; x < matrix.size; x++) {
      if (!matrix.get(y, x)) continue
      const start = x
      while (x + 1 < matrix.size && matrix.get(y, x + 1)) x++
      runs.push({ x: start, y, width: x - start + 1 })
    }
  }
  return { size: matrix.size, runs }
}

export function resolveQrBackgroundColor(value: unknown): string | undefined {
  return typeof value === 'string' && /^#[\da-f]{6}$/i.test(value) ? value : undefined
}

export function qrSvgContent(url: string, background?: string): { size: number; content: string } {
  const { size, runs } = qrGeometry(url)
  const color = resolveQrBackgroundColor(background)
  const backing = color ? `<rect data-qr-background="" width="${size}" height="${size}" fill="${color}"/>` : ''
  return { size, content: `${backing}<path fill="#000000" d="${runs.map(({ x, y, width }) => `M${x} ${y}h${width}v1h-${width}z`).join('')}"/>` }
}

export function getDesignQrBlocker(design: Pick<Design, 'document' | 'previewDocument' | 'qrCode'>, origin?: string, environment = runtimeEnvironment()): string | null {
  if (!hasDesignQrCode(design.document ?? design.previewDocument?.templateDocument)) return null
  if (!design.qrCode?.target) return 'Selecciona un diseño digital público para el QR del hablador.'
  if (design.qrCode.target.status !== 'ACTIVE' || !['DIGITAL', 'BOTH'].includes(design.qrCode.target.modality)) {
    return 'El destino del QR ya no está público. Activa el diseño digital antes de exportar.'
  }
  if (!designQrUrl(design, origin, environment)) return environment === 'development'
    ? 'Configura VITE_PUBLIC_APP_URL con un dominio HTTPS o localhost HTTP para las pruebas locales.'
    : 'Configura VITE_PUBLIC_APP_URL con el dominio HTTPS público antes de imprimir un QR.'
  return null
}
