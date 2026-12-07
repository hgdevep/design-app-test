export type DesignExportTarget = 'PRINT_PDF' | 'IMAGE' | 'SOCIAL'
export type ImageExportFormat = 'PNG' | 'JPG' | 'WEBP'
export type DesignExportComposition = 'SINGLE_PAGE' | 'REPEATED_GRID' | 'COLLECTION_GRID' | 'PAGINATED'
export type DesignExportShape = 'RECTANGLE' | 'SQUARE' | 'CIRCLE' | 'ROUNDED'
export type MenuPaperFormatId = 'A4' | 'A5' | 'A3' | 'LETTER' | 'DL' | 'CUSTOM'
export type MenuOrientation = 'PORTRAIT' | 'LANDSCAPE'
export type LabelSheetTemplateId = 'AUTO_A4' | 'AUTO_LETTER' | 'AVERY_L7160' | 'AVERY_L7163'
export type SocialProfileId = 'WHATSAPP_STATUS' | 'INSTAGRAM_STORY' | 'INSTAGRAM_POST' | 'FACEBOOK_STORY' | 'FACEBOOK_POST' | 'TIKTOK_STORY'

export interface DesignExportOption {
  id: string
  target: DesignExportTarget
  composition: DesignExportComposition
  title: string
  description: string
  available: boolean
}

export interface MenuPaperFormat {
  id: MenuPaperFormatId
  name: string
  widthMm: number
  heightMm: number
  description: string
}

export interface LabelSheetTemplate {
  id: LabelSheetTemplateId
  name: string
  paperFormat: MenuPaperFormatId
  description: string
  fixedGeometry: boolean
  columns?: number
  rows?: number
  labelWidthMm?: number
  labelHeightMm?: number
  marginXmm?: number
  marginYmm?: number
  pitchXmm?: number
  pitchYmm?: number
  gapXmm?: number
  gapYmm?: number
}

export interface SocialProfile {
  id: SocialProfileId
  name: string
  description: string
  widthPx: number
  heightPx: number
  safeTopPx: number
  safeBottomPx: number
  fileTypes: string[]
}

export interface MenuExportConfiguration {
  target: 'PRINT_PDF' | 'IMAGE' | 'SOCIAL'
  composition: 'SINGLE_PAGE' | 'PAGINATED'
  paperFormat: MenuPaperFormatId
  orientation: MenuOrientation
  bleedMm: number
  safeZoneMm: number
  socialProfileId?: SocialProfileId
  imageWidthPx?: number
  imageFormat?: ImageExportFormat
  customWidthMm?: number
  customHeightMm?: number
}

export interface LabelExportConfiguration {
  target: 'PRINT_PDF' | 'IMAGE'
  composition: 'SINGLE_PAGE' | 'REPEATED_GRID' | 'COLLECTION_GRID'
  templateId: LabelSheetTemplateId
  labelWidthMm: number
  labelHeightMm: number
  shape: DesignExportShape
  quantity: number
  bleedMm: number
  safeZoneMm: number
  imageWidthPx?: number
  imageFormat?: ImageExportFormat
}

export interface SocialExportConfiguration {
  target: 'SOCIAL'
  composition: 'SINGLE_PAGE'
  socialProfileId: SocialProfileId
  imageFormat?: ImageExportFormat
}

export type DesignExportConfiguration = MenuExportConfiguration | LabelExportConfiguration | SocialExportConfiguration
