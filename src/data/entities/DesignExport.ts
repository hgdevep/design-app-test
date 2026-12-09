import type { ExportLayout, ExportOrientation, ExportShape, ImageExportFormat } from './TemplateExportConfiguration.ts'

export type { ImageExportFormat } from './TemplateExportConfiguration.ts'
export type DesignExportTarget = 'PRINT_PDF' | 'IMAGE' | 'SOCIAL'
export type SocialProfileId = 'WHATSAPP_STATUS' | 'INSTAGRAM_STORY' | 'INSTAGRAM_POST' | 'FACEBOOK_STORY' | 'FACEBOOK_POST' | 'TIKTOK_STORY'

export interface SocialProfile {
  id: SocialProfileId
  name: string
  placement: 'story' | 'post'
  widthPx: number
  heightPx: number
}

/** Ephemeral choice. The template capability snapshot remains in PostgreSQL. */
export interface DesignExportConfiguration {
  version: 1
  target: DesignExportTarget
  composition: ExportLayout
  sizeId: string
  width: number
  height: number
  orientation: ExportOrientation
  shape: ExportShape
  cropMarks: boolean
  sheetSizeId: string
  imageFormat: ImageExportFormat
  socialProfileId: SocialProfileId
}

export interface DesignExportOption {
  id: DesignExportTarget
  target: DesignExportTarget
  title: string
  description: string
}
