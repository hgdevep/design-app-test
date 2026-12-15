import type { Design } from '../data/entities/Design.ts'
import type { DesignExportConfiguration, DesignExportOption, DesignExportTarget, SocialProfile, SocialProfileId } from '../data/entities/DesignExport.ts'
import type { TemplateExportConfiguration } from '../data/entities/TemplateExportConfiguration.ts'
import { parseTemplateExportConfiguration } from './templateExportConfiguration.ts'
import { tableTentGeometry } from './tableTentGeometry.ts'
import { flatPrintGeometry, flatPrintGrid } from './flatPrintGeometry.ts'

/** Platform presets live here, never in individual templates. Sizes are pixels. */
export const SOCIAL_PROFILES: SocialProfile[] = [
  { id: 'WHATSAPP_STATUS', name: 'WhatsApp · Estado', placement: 'story', widthPx: 1080, heightPx: 1920 },
  { id: 'INSTAGRAM_STORY', name: 'Instagram · Historia', placement: 'story', widthPx: 1080, heightPx: 1920 },
  { id: 'INSTAGRAM_POST', name: 'Instagram · Publicación', placement: 'post', widthPx: 1080, heightPx: 1350 },
  { id: 'FACEBOOK_STORY', name: 'Facebook · Historia', placement: 'story', widthPx: 1080, heightPx: 1920 },
  { id: 'FACEBOOK_POST', name: 'Facebook · Publicación', placement: 'post', widthPx: 1200, heightPx: 630 },
  { id: 'TIKTOK_STORY', name: 'TikTok · Historia', placement: 'story', widthPx: 1080, heightPx: 1920 },
]

export function getSocialProfile(id: SocialProfileId): SocialProfile {
  return SOCIAL_PROFILES.find((profile) => profile.id === id) ?? SOCIAL_PROFILES[0]
}

type ExportDesignSource = Pick<Design, 'previewDocument' | 'publishedTemplateExportConfiguration'>

/** Enrich only the export view; never rewrite the design's stored artwork/snapshot. */
export function withTemplateExportConfiguration(design: Design, configuration: TemplateExportConfiguration | null): Design {
  return { ...design, publishedTemplateExportConfiguration: configuration }
}

export function getExportCapabilities(design: ExportDesignSource): TemplateExportConfiguration | null {
  const candidates = [
    design.publishedTemplateExportConfiguration,
    design.previewDocument?.configuration?.exportConfiguration,
  ]
  for (const candidate of candidates) {
    if (!candidate) continue
    try { return parseTemplateExportConfiguration(candidate) } catch { /* try the direct template row */ }
  }
  return null
}

export function getDesignExportOptions(design: ExportDesignSource): DesignExportOption[] {
  const config = getExportCapabilities(design)
  if (!config) return []
  const options: DesignExportOption[] = []
  if (config.print) options.push({ id: 'PRINT_PDF', target: 'PRINT_PDF', title: 'Imprimible', description: 'Prepara las medidas y la composición de impresión.' })
  if (config.image) options.push({ id: 'IMAGE', target: 'IMAGE', title: 'Imagen', description: 'Elige un tipo de imagen y un tamaño permitido.' })
  if (config.social.story || config.social.post) options.push({ id: 'SOCIAL', target: 'SOCIAL', title: 'Historia o publicación', description: 'Utiliza los tamaños predefinidos de cada red social.' })
  return options
}

export function createExportConfiguration(capabilities: TemplateExportConfiguration, target: DesignExportTarget): DesignExportConfiguration {
  const sizes = target === 'PRINT_PDF' ? capabilities.print?.sizes : capabilities.image?.sizes
  const size = sizes?.presets[0]
  const profile = SOCIAL_PROFILES.find((item) => capabilities.social[item.placement]) ?? SOCIAL_PROFILES[0]
  return {
    version: 1, target, composition: target === 'PRINT_PDF' ? capabilities.print?.layouts[0] ?? 'SINGLE_PAGE'
      : capabilities.pagination?.[target === 'IMAGE' ? 'image' : 'social'] ? 'PAGINATED' : 'SINGLE_PAGE',
    sizeId: size?.id ?? 'CUSTOM', width: size?.width ?? sizes?.min ?? 1, height: size?.height ?? sizes?.min ?? 1,
    orientation: target === 'PRINT_PDF' && capabilities.print?.layouts[0] === 'TABLE_TENT' ? 'ORIGINAL' : capabilities.print?.orientations[0] ?? 'ORIGINAL',
    shape: target === 'PRINT_PDF' && !['PAGINATED', 'TABLE_TENT'].includes(capabilities.print?.layouts[0] ?? '') ? capabilities.print?.shapes[0] ?? 'RECTANGLE' : 'RECTANGLE',
    cropMarks: capabilities.print?.cropMarks === 'REQUIRED', sheetSizeId: capabilities.print?.sheet.sizes[0]?.id ?? '',
    imageFormat: capabilities.image?.formats[0] ?? 'PNG', socialProfileId: profile.id,
    ...(target === 'PRINT_PDF' && capabilities.print?.flatArtwork ? { finish: capabilities.print.flatArtwork.finishes[0] } : {}),
    ...(target === 'PRINT_PDF' && capabilities.print?.layouts[0] === 'PAGINATED' ? { printTextLayout: 'ORIGINAL' as const } : {}),
    ...(target === 'PRINT_PDF' && capabilities.print?.tableTent ? {
      tableTent: { baseMm: capabilities.print.tableTent.base.value, glueTabMm: capabilities.print.tableTent.glueTab.value,
        foldMarks: capabilities.print.tableTent.foldMarks !== 'OFF', fillSheet: false },
    } : {}),
  }
}

export function getExportDimensions(configuration: DesignExportConfiguration): { width: number; height: number } {
  if (configuration.target === 'SOCIAL') {
    const profile = getSocialProfile(configuration.socialProfileId)
    return { width: profile.widthPx, height: profile.heightPx }
  }
  if (configuration.target !== 'PRINT_PDF' || configuration.orientation === 'ORIGINAL') return { width: configuration.width, height: configuration.height }
  // A fixed orientation is a constraint too; the UI only shows a selector for multiple choices.
  const short = Math.min(configuration.width, configuration.height)
  const long = Math.max(configuration.width, configuration.height)
  return configuration.orientation === 'LANDSCAPE' ? { width: long, height: short } : { width: short, height: long }
}

export function getExportGrid(configuration: DesignExportConfiguration, capabilities: TemplateExportConfiguration) {
  const print = capabilities.print
  const sheet = print?.sheet.sizes.find((size) => size.id === configuration.sheetSizeId)
  const piece = getExportDimensions(configuration)
  if (!print || !sheet) return { columns: 0, rows: 0, count: 0, width: 0, height: 0, margin: 0, gap: 0 }
  if (print.flatArtwork) return flatPrintGrid(piece.width, piece.height, print, configuration.sheetSizeId, configuration.cropMarks)
  // Every cell reserves its own bleed and marks outside the finished piece.
  const padding = print.bleedMm + (configuration.cropMarks ? 5 : 0)
  const cellWidth = piece.width + 2 * padding
  const cellHeight = piece.height + 2 * padding
  const availableWidth = sheet.width - 2 * print.sheet.marginMm
  const availableHeight = sheet.height - 2 * print.sheet.marginMm
  const columns = Math.max(0, Math.floor((availableWidth + print.sheet.gapMm) / (cellWidth + print.sheet.gapMm)))
  const rows = Math.max(0, Math.floor((availableHeight + print.sheet.gapMm) / (cellHeight + print.sheet.gapMm)))
  return { columns, rows, count: columns * rows, width: sheet.width, height: sheet.height, margin: print.sheet.marginMm, gap: print.sheet.gapMm }
}

export function validateExportConfiguration(value: unknown, capabilities: TemplateExportConfiguration): value is DesignExportConfiguration {
  if (!value || typeof value !== 'object') return false
  const config = value as DesignExportConfiguration
  if (config.version !== 1 || !['PRINT_PDF', 'IMAGE', 'SOCIAL'].includes(config.target)) return false
  if (config.quantity !== undefined && (config.target !== 'PRINT_PDF' || config.composition !== 'REPEATED_GRID'
    || !capabilities.print?.flatArtwork || !Number.isSafeInteger(config.quantity) || config.quantity < 1 || config.quantity > 10000)) return false
  if (config.finish !== undefined && (config.target !== 'PRINT_PDF' || !capabilities.print?.flatArtwork?.finishes.includes(config.finish))) return false
  if (config.printTextLayout !== undefined && (!['COMPACT', 'ORIGINAL'].includes(config.printTextLayout)
    || config.target !== 'PRINT_PDF' || config.composition !== 'PAGINATED')) return false
  if (config.pagesPerSheet !== undefined && (![1, 2, 4].includes(config.pagesPerSheet)
    || (config.pagesPerSheet !== 1 && (config.target !== 'PRINT_PDF' || config.composition !== 'PAGINATED')))) return false
  if (config.pages !== undefined && (!Array.isArray(config.pages) || config.pages.length < 1 || config.pages.length > 100
    || new Set(config.pages).size !== config.pages.length || !config.pages.every((page) => Number.isInteger(page) && page >= 0 && page < 100))) return false
  const digitalLayout = config.composition === 'SINGLE_PAGE'
    || (config.composition === 'PAGINATED' && Boolean(capabilities.pagination?.[config.target === 'IMAGE' ? 'image' : 'social']))
  if (config.target === 'SOCIAL') {
    const profile = SOCIAL_PROFILES.find((item) => item.id === config.socialProfileId)
    return digitalLayout && ['PNG', 'JPG', 'WEBP'].includes(config.imageFormat) && Boolean(profile && capabilities.social[profile.placement])
  }
  const sizes = config.target === 'PRINT_PDF' ? capabilities.print?.sizes : capabilities.image?.sizes
  if (!sizes || ![config.width, config.height].every((number) => Number.isFinite(number) && number >= sizes.min && number <= sizes.max)) return false
  if (config.sizeId === 'CUSTOM') { if (!sizes.allowCustom) return false }
  else if (!sizes.presets.some((size) => size.id === config.sizeId && size.width === config.width && size.height === config.height)) return false
  if (config.target === 'IMAGE') return digitalLayout && Number.isInteger(config.width) && Number.isInteger(config.height) && Boolean(capabilities.image?.formats.includes(config.imageFormat))
  const print = capabilities.print!
  if (!print.layouts.includes(config.composition) || !print.orientations.includes(config.orientation) || !print.shapes.includes(config.shape) || typeof config.cropMarks !== 'boolean') return false
  if ((print.cropMarks === 'OFF' && config.cropMarks) || (print.cropMarks === 'REQUIRED' && !config.cropMarks)) return false
  if (['CIRCLE', 'SQUARE'].includes(config.shape) && config.width !== config.height) return false
  if (print.safeZoneMm * 2 >= Math.min(config.width, config.height)) return false
  if (print.flatArtwork) {
    if (config.pages !== undefined) return false // exact quantities cannot discard production sheets
    try { flatPrintGeometry(config.width, config.height, config.shape, print.bleedMm, print.safeZoneMm, print.flatArtwork.cornerRadiusMm) }
    catch { return false }
  }
  if (config.composition === 'TABLE_TENT') {
    const settings = print.tableTent, tent = config.tableTent
    if (!settings || !tent || config.orientation !== 'ORIGINAL' || config.shape !== 'RECTANGLE') return false
    for (const [field, choice] of [[settings.base, tent.baseMm], [settings.glueTab, tent.glueTabMm]] as const) {
      if (!Number.isFinite(choice) || choice < field.min || choice > field.max || (!field.allowCustom && choice !== field.value)) return false
    }
    if (typeof tent.fillSheet !== 'boolean' || typeof tent.foldMarks !== 'boolean'
      || (settings.foldMarks === 'REQUIRED' && !tent.foldMarks) || (settings.foldMarks === 'OFF' && tent.foldMarks)
      || tent.baseMm >= 2 * config.height) return false
    try { const g = tableTentGeometry(config, capabilities); return g.count > 0 && g.count <= 100 } catch { return false }
  }
  if (config.composition === 'PAGINATED') {
    const page = getExportDimensions(config)
    return Boolean(capabilities.pagination && config.shape === 'RECTANGLE'
      && Math.min(page.width, page.height) > 2 * capabilities.pagination.marginMm)
  }
  if (config.composition === 'REPEATED_GRID') {
    const grid = getExportGrid(config, capabilities)
    return grid.count > 0 && grid.count <= 1000 && Math.ceil((config.quantity ?? grid.count) / grid.count) <= 100
  }
  return true
}

export function formatMillimeters(value: number): string { return `${Number(value.toFixed(2))} mm` }
export function formatPixels(value: number): string { return `${value.toLocaleString('es-ES')} px` }

/** Manufacturing details travel in the filename, never as ink over the artwork. */
export function flatPrintFileSuffix(config: DesignExportConfiguration, capabilities: TemplateExportConfiguration): string {
  const print = capabilities.print
  if (config.target !== 'PRINT_PDF' || !print?.flatArtwork) return ''
  const shapes = { CIRCLE: 'circular', SQUARE: 'cuadrado', RECTANGLE: 'rectangular', ROUNDED: 'redondeado' }
  const quantity = config.composition === 'REPEATED_GRID' ? config.quantity ?? getExportGrid(config, capabilities).count : 1
  const finish = (config.finish ?? print.flatArtwork.finishes[0]) === 'KISS_CUT' ? 'medio-corte' : 'corte-completo'
  const paper = config.composition === 'REPEATED_GRID' ? `-${config.sheetSizeId}` : '-individual'
  const radius = config.shape === 'ROUNDED' ? `-radio${print.flatArtwork.cornerRadiusMm}mm` : ''
  return `-${shapes[config.shape]}-${config.width}x${config.height}mm${radius}-bleed${print.bleedMm}mm${paper}-${quantity}u-${finish}`
}

/** Navigation convenience only, not persistent business configuration. */
export function saveDesignExportConfiguration(designId: string, configuration: DesignExportConfiguration): void {
  try { sessionStorage.setItem(`design-export:v1:${designId}`, JSON.stringify(configuration)) } catch { /* storage can be disabled */ }
}
export function loadDesignExportConfiguration(designId: string): DesignExportConfiguration | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(`design-export:v1:${designId}`) ?? 'null')
    return value && typeof value === 'object' && 'version' in value && value.version === 1 ? value as DesignExportConfiguration : null
  } catch { return null }
}
