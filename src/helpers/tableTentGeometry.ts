import type { DesignExportConfiguration } from '../data/entities/DesignExport.ts'
import type { TemplateExportConfiguration } from '../data/entities/TemplateExportConfiguration.ts'

/** Physical mm throughout; face size, dieline and paper are different dimensions. */
export function tableTentGeometry(config: DesignExportConfiguration, capabilities: TemplateExportConfiguration) {
  const print = capabilities.print!
  const tent = config.tableTent
  const settings = print.tableTent
  if (!settings || !tent) throw new Error('Configura la base y la pestaña del hablador.')
  const width = config.width, faceHeight = config.height, base = tent.baseMm, tab = tent.glueTabMm
  const height = tab + faceHeight * 2 + base
  const padding = print.bleedMm + (config.cropMarks || tent.foldMarks ? 5 : 0)
  const cellWidth = width + 2 * padding, cellHeight = height + 2 * padding
  const sheet = print.sheet.sizes.find((size) => size.id === config.sheetSizeId)
  if (!sheet) throw new Error('Selecciona el papel de salida del hablador.')
  const margin = print.sheet.marginMm, gap = print.sheet.gapMm
  const columns = Math.max(0, Math.floor((sheet.width - margin * 2 + gap) / (cellWidth + gap)))
  const rows = Math.max(0, Math.floor((sheet.height - margin * 2 + gap) / (cellHeight + gap)))
  return { width, height, faceHeight, base, tab, padding, cellWidth, cellHeight, sheet, margin, gap,
    columns, rows, capacity: columns * rows, count: tent.fillSheet ? columns * rows : columns * rows > 0 ? 1 : 0,
    folds: [tab, tab + faceHeight, tab + faceHeight + base] }
}
