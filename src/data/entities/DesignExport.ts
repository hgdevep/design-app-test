import type { ExportLayout, ExportOrientation, ExportShape, ImageExportFormat, PrintFinish } from './TemplateExportConfiguration.ts'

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
  /** Zero-based source page indices. Omitted = all; never silently clamp stale selections. */
  pages?: number[]
  /** PDF-only N-up placement, applied after logical page selection. Omitted = 1. */
  pagesPerSheet?: 1 | 2 | 4
  /** Paginated PDF only. Compact paragraphs save paper without shrinking fonts. Omitted = COMPACT. */
  printTextLayout?: 'COMPACT' | 'ORIGINAL'
  tableTent?: { baseMm: number; glueTabMm: number; foldMarks: boolean; fillSheet: boolean }
  /** Flat sheet only. Omitted = one full sheet, for backwards compatibility. */
  quantity?: number
  finish?: PrintFinish
}

export interface DesignExportOption {
  id: DesignExportTarget
  target: DesignExportTarget
  title: string
  description: string
}
