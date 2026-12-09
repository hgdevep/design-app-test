import type { BusinessFont, BusinessTypography } from '../data/entities/BusinessFont.ts'
import type { Design } from '../data/entities/Design.ts'
import type { DesignExportConfiguration } from '../data/entities/DesignExport.ts'
import type { Item } from '../data/entities/Item.ts'
import { buildDesignArtwork, buildDesignDocument } from './designDocument.ts'
import { getExportCapabilities, getExportDimensions, getExportGrid, validateExportConfiguration } from './designExport.ts'
import { escapeMarkup } from './templateRenderer.ts'
import type { PublicDesignBranding } from '../data/repositories/DesignRepository.ts'

export function getExportRenderBlocker(design: Design, configuration: DesignExportConfiguration): string | null {
  const capabilities = getExportCapabilities(design)
  if (!capabilities || !validateExportConfiguration(configuration, capabilities)) return 'La configuración no está permitida por la plantilla publicada.'
  if (!design.document && !design.previewDocument?.templateDocument) return 'Este diseño no tiene un documento JSON renderizable.'
  if (configuration.target === 'PRINT_PDF' && capabilities.print!.bleedMm > 0) {
    return 'Esta plantilla requiere sangrado real. Puedes revisar la composición, pero su descarga necesita un motor de imprenta que extienda el arte fuera del corte; el navegador todavía no lo implementa.'
  }
  return null
}

/** Shared geometry for preview and browser export. No decisions by category. */
export function buildExportDocument(design: Design, products: Item[], configuration: DesignExportConfiguration, fonts: BusinessFont[] = [], typography?: BusinessTypography, branding?: PublicDesignBranding): string {
  const capabilities = getExportCapabilities(design)
  if (!capabilities || !validateExportConfiguration(configuration, capabilities)) throw new Error('Configuración de exportación inválida.')
  const isPrint = configuration.target === 'PRINT_PDF'
  const print = isPrint ? capabilities.print! : null
  const unit = isPrint ? 'mm' : 'px'
  const piece = getExportDimensions(configuration)
  const padding = print ? print.bleedMm + (configuration.cropMarks ? 5 : 0) : 0
  const cellWidth = piece.width + 2 * padding
  const cellHeight = piece.height + 2 * padding
  const repeated = isPrint && configuration.composition === 'REPEATED_GRID'
  const grid = getExportGrid(configuration, capabilities)
  const pageWidth = repeated ? grid.width : cellWidth
  const pageHeight = repeated ? grid.height : cellHeight
  const options = { ...branding, products, fonts, typography, useBusinessBranding: true }
  const artwork = buildDesignArtwork(design, { ...options, svgIdPrefix: 'export-cell' })
  if (!artwork.startsWith('<svg')) throw new Error('No se pudo renderizar el documento JSON del diseño.')
  const radius = isPrint ? configuration.shape === 'CIRCLE' ? '50%' : configuration.shape === 'ROUNDED' ? '12%' : '0' : '0'
  const cells = Array.from({ length: repeated ? grid.count : 1 }, (_, index) => {
    const x = repeated ? grid.margin + (index % grid.columns) * (cellWidth + grid.gap) : 0
    const y = repeated ? grid.margin + Math.floor(index / grid.columns) * (cellHeight + grid.gap) : 0
    const mark = configuration.cropMarks && isPrint ? cropMarks(piece.width, piece.height, padding, print!.bleedMm) : ''
    return `<div class="export-cell" style="left:${x}${unit};top:${y}${unit};width:${cellWidth}${unit};height:${cellHeight}${unit}">
      <div class="export-piece" style="left:${padding}${unit};top:${padding}${unit};width:${piece.width}${unit};height:${piece.height}${unit};border-radius:${radius}">${artwork.replaceAll('clip-export-cell', `clip-export-${index}`)}</div>${mark}</div>`
  }).join('')
  const document = buildDesignDocument(design, { ...options, hideScroll: true })
  const styles = `<style>
    @page{size:${pageWidth}${unit} ${pageHeight}${unit};margin:0}
    html,body{margin:0;padding:0;width:${pageWidth}${unit};height:${pageHeight}${unit};min-height:0;background:white}
    *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
    .export-page{position:relative;width:${pageWidth}${unit};height:${pageHeight}${unit};overflow:hidden}
    .export-cell,.export-piece{position:absolute}
    .export-piece{overflow:hidden}
    .export-piece>svg{display:block;width:100%!important;height:100%!important;max-width:none}
    .export-marks{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
  </style>`
  return document.replace('</head>', `${styles}</head>`).replace(/<body>[\s\S]*<\/body>/, () => `<body><main class="export-page" aria-label="${escapeMarkup(design.name)}">${cells}</main></body>`)
}

function cropMarks(width: number, height: number, padding: number, bleed: number): string {
  const left = padding, top = padding, right = padding + width, bottom = padding + height
  const offset = bleed + 1, length = 3
  const paths = [
    ...[top, bottom].flatMap((y) => [`M${left - offset - length} ${y}h${length}`, `M${right + offset} ${y}h${length}`]),
    ...[left, right].flatMap((x) => [`M${x} ${top - offset - length}v${length}`, `M${x} ${bottom + offset}v${length}`]),
  ]
  return `<svg class="export-marks" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width + padding * 2} ${height + padding * 2}"><path d="${paths.join(' ')}" fill="none" stroke="black" stroke-width="0.0882"/></svg>`
}
