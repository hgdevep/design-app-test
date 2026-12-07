import type { Design } from '@/data/entities/Design'
import type { DesignExportConfiguration, DesignExportOption, LabelExportConfiguration, LabelSheetTemplate, LabelSheetTemplateId, MenuExportConfiguration, MenuOrientation, MenuPaperFormat, MenuPaperFormatId, SocialProfile, SocialProfileId } from '@/data/entities/DesignExport'

export const MENU_PAPER_FORMATS: MenuPaperFormat[] = [
  { id: 'A4', name: 'A4', widthMm: 210, heightMm: 297, description: 'Estándar para imprenta' },
  { id: 'A5', name: 'A5', widthMm: 148, heightMm: 210, description: 'Formato compacto' },
  { id: 'A3', name: 'A3', widthMm: 297, heightMm: 420, description: 'Gran formato' },
  { id: 'LETTER', name: 'Carta', widthMm: 216, heightMm: 279, description: 'Formato carta estándar' },
  { id: 'DL', name: 'DL', widthMm: 99, heightMm: 210, description: 'Menú estrecho y alargado' },
]

export const LABEL_SHEET_TEMPLATES: LabelSheetTemplate[] = [
  { id: 'AUTO_A4', name: 'A4 genérica', paperFormat: 'A4', description: 'La grilla se calcula según el tamaño de tu etiqueta.', fixedGeometry: false, marginXmm: 5, marginYmm: 5, gapXmm: 3, gapYmm: 3 },
  { id: 'AUTO_LETTER', name: 'Carta genérica', paperFormat: 'LETTER', description: 'La grilla se calcula según el tamaño de tu etiqueta.', fixedGeometry: false, marginXmm: 5, marginYmm: 5, gapXmm: 3, gapYmm: 3 },
]

export const SOCIAL_PROFILES: SocialProfile[] = [
  { id: 'WHATSAPP_STATUS', name: 'WhatsApp · Historia', description: 'Estado vertical 9:16.', widthPx: 1080, heightPx: 1920, safeTopPx: 250, safeBottomPx: 400, fileTypes: ['JPG', 'PNG'] },
  { id: 'INSTAGRAM_STORY', name: 'Instagram · Historia', description: 'Historia vertical 9:16.', widthPx: 1080, heightPx: 1920, safeTopPx: 250, safeBottomPx: 300, fileTypes: ['JPG', 'PNG'] },
  { id: 'INSTAGRAM_POST', name: 'Instagram · Publicación', description: 'Publicación vertical 4:5.', widthPx: 1080, heightPx: 1350, safeTopPx: 80, safeBottomPx: 80, fileTypes: ['JPG', 'PNG'] },
  { id: 'FACEBOOK_STORY', name: 'Facebook · Historia', description: 'Historia vertical 9:16.', widthPx: 1080, heightPx: 1920, safeTopPx: 250, safeBottomPx: 300, fileTypes: ['JPG', 'PNG'] },
  { id: 'FACEBOOK_POST', name: 'Facebook · Publicación', description: 'Publicación horizontal 1.91:1.', widthPx: 1200, heightPx: 630, safeTopPx: 60, safeBottomPx: 60, fileTypes: ['JPG', 'PNG'] },
  { id: 'TIKTOK_STORY', name: 'TikTok · Historia', description: 'Formato vertical 9:16.', widthPx: 1080, heightPx: 1920, safeTopPx: 250, safeBottomPx: 300, fileTypes: ['JPG', 'PNG'] },
]

export function getDesignExportOptions(design: Design): DesignExportOption[] {
  if (design.categorySlug === 'menus') {
    return [
      { id: 'MENU_PRINT_PAGINATED', target: 'PRINT_PDF', composition: 'PAGINATED', title: 'Imprimible', description: 'Renderiza una o varias páginas según el contenido del menú.', available: true },
      { id: 'MENU_SOCIAL', target: 'SOCIAL', composition: 'SINGLE_PAGE', title: 'Historia o publicación', description: 'Adapta el diseño a un formato de redes sociales.', available: true },
    ]
  }

  if (design.categorySlug === 'etiquetas') {
    return [
      { id: 'LABEL_PRINTABLE', target: 'PRINT_PDF', composition: 'SINGLE_PAGE', title: 'Imprimible', description: 'Prepara la etiqueta para impresión a tamaño real.', available: true },
      { id: 'LABEL_IMAGE', target: 'IMAGE', composition: 'SINGLE_PAGE', title: 'Imagen', description: 'Prepara una imagen de la etiqueta para compartir.', available: true },
    ]
  }

  return [
    { id: 'DESIGN_PRINT_SINGLE', target: 'PRINT_PDF', composition: 'SINGLE_PAGE', title: 'PDF de una página', description: 'Prepara este diseño para una salida de impresión.', available: true },
    { id: 'DESIGN_IMAGE', target: 'IMAGE', composition: 'SINGLE_PAGE', title: 'Imagen para compartir', description: 'Exporta una imagen optimizada para pantalla.', available: true },
    { id: 'DESIGN_SOCIAL', target: 'SOCIAL', composition: 'SINGLE_PAGE', title: 'Historia o publicación', description: 'Adapta el diseño a un formato de redes sociales.', available: true },
  ]
}

export function getMenuPaperFormat(id: MenuPaperFormatId): MenuPaperFormat {
  return MENU_PAPER_FORMATS.find((format) => format.id === id) ?? MENU_PAPER_FORMATS[0]
}

export function getOrientedMenuSize(format: Pick<MenuPaperFormat, 'widthMm' | 'heightMm'>, orientation: MenuOrientation): { widthMm: number; heightMm: number } {
  return orientation === 'PORTRAIT' ? { widthMm: format.widthMm, heightMm: format.heightMm } : { widthMm: format.heightMm, heightMm: format.widthMm }
}

export function getMenuPdfSize(configuration: MenuExportConfiguration): { trimWidthMm: number; trimHeightMm: number; pdfWidthMm: number; pdfHeightMm: number } {
  const baseSize = configuration.paperFormat === 'CUSTOM'
    ? { widthMm: configuration.customWidthMm ?? 210, heightMm: configuration.customHeightMm ?? 297 }
    : getMenuPaperFormat(configuration.paperFormat)
  const orientedSize = getOrientedMenuSize(baseSize, configuration.orientation)
  return {
    trimWidthMm: orientedSize.widthMm,
    trimHeightMm: orientedSize.heightMm,
    pdfWidthMm: orientedSize.widthMm + configuration.bleedMm * 2,
    pdfHeightMm: orientedSize.heightMm + configuration.bleedMm * 2,
  }
}

export function getLabelSheetTemplate(id: LabelSheetTemplateId): LabelSheetTemplate {
  return LABEL_SHEET_TEMPLATES.find((template) => template.id === id) ?? LABEL_SHEET_TEMPLATES[0]
}

export function getLabelGrid(configuration: LabelExportConfiguration): { paperWidthMm: number; paperHeightMm: number; columns: number; rows: number; labelsPerPage: number; pages: number; labelWidthMm: number; labelHeightMm: number; gapXmm: number; gapYmm: number } {
  const template = getLabelSheetTemplate(configuration.templateId)
  const paper = getMenuPaperFormat(template.paperFormat)
  const labelWidthMm = template.fixedGeometry ? template.labelWidthMm ?? configuration.labelWidthMm : configuration.labelWidthMm
  const labelHeightMm = template.fixedGeometry ? template.labelHeightMm ?? configuration.labelHeightMm : configuration.labelHeightMm
  const gapXmm = template.gapXmm ?? 0
  const gapYmm = template.gapYmm ?? 0
  const columns = template.fixedGeometry
    ? template.columns ?? 1
    : Math.max(1, Math.floor((paper.widthMm - (template.marginXmm ?? 0) * 2 + gapXmm) / (labelWidthMm + gapXmm)))
  const rows = template.fixedGeometry
    ? template.rows ?? 1
    : Math.max(1, Math.floor((paper.heightMm - (template.marginYmm ?? 0) * 2 + gapYmm) / (labelHeightMm + gapYmm)))
  const labelsPerPage = columns * rows

  return { paperWidthMm: paper.widthMm, paperHeightMm: paper.heightMm, columns, rows, labelsPerPage, pages: 1, labelWidthMm, labelHeightMm, gapXmm, gapYmm }
}

export function getSocialProfile(id: SocialProfileId): SocialProfile {
  return SOCIAL_PROFILES.find((profile) => profile.id === id) ?? SOCIAL_PROFILES[0]
}

export function formatMillimeters(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)} mm`
}

export function formatPixels(value: number): string {
  return `${value.toLocaleString('es-ES')} px`
}

export function saveDesignExportConfiguration(designId: string, configuration: DesignExportConfiguration): void {
  sessionStorage.setItem(`design-export:${designId}`, JSON.stringify(configuration))
}

export function loadDesignExportConfiguration(designId: string): DesignExportConfiguration | null {
  const value = sessionStorage.getItem(`design-export:${designId}`)
  if (!value) return null
  try {
    return JSON.parse(value) as DesignExportConfiguration
  } catch {
    return null
  }
}
