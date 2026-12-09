export type ExportLayout = 'SINGLE_PAGE' | 'REPEATED_GRID'
export type ExportOrientation = 'ORIGINAL' | 'PORTRAIT' | 'LANDSCAPE'
export type ExportShape = 'RECTANGLE' | 'SQUARE' | 'CIRCLE' | 'ROUNDED'
export type ImageExportFormat = 'PNG' | 'JPG' | 'WEBP'
export type CropMarksPolicy = 'OFF' | 'OPTIONAL' | 'REQUIRED'

/** Dimensions are mm for print and px for images, never canvas coordinates. */
export interface ExportSize {
  id: string
  name: string
  width: number
  height: number
}

export interface ExportSizeOptions {
  presets: ExportSize[]
  allowCustom: boolean
  min: number
  max: number
}

export interface TemplatePrintConfiguration {
  layouts: ExportLayout[]
  sizes: ExportSizeOptions
  orientations: ExportOrientation[]
  shapes: ExportShape[]
  cropMarks: CropMarksPolicy
  bleedMm: number
  safeZoneMm: number
  rasterDpi: number
  sheet: {
    sizes: ExportSize[]
    marginMm: number
    gapMm: number
  }
}

/** Capabilities/defaults of a template, not the choices of one export job. */
export interface TemplateExportConfiguration {
  version: 1
  print: TemplatePrintConfiguration | null
  image: { formats: ImageExportFormat[]; sizes: ExportSizeOptions } | null
  social: { story: boolean; post: boolean }
}
