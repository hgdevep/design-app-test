import type { BusinessFont, BusinessTypography } from '../data/entities/BusinessFont.ts'
import type { Design } from '../data/entities/Design.ts'
import type { DesignExportConfiguration } from '../data/entities/DesignExport.ts'
import type { Item } from '../data/entities/Item.ts'
import { buildDesignArtwork, buildDesignDocument, mobileDesignArtworkOptions } from './designDocument.ts'
import { getExportCapabilities, getExportDimensions, getExportGrid, validateExportConfiguration } from './designExport.ts'
import { escapeMarkup } from './templateRenderer.ts'
import type { PublicDesignBranding } from '../data/repositories/DesignRepository.ts'
import { paginateTemplate } from './templatePagination.ts'
import { imposePrintPages } from './printImposition.ts'
import { hasDesignPositionOffsets } from './designPosition.ts'
import { getDesignQrBlocker } from './designQrCode.ts'
import { buildTableTentPage } from './tableTentExport.ts'
import { usesReferenceArtwork } from './designArtworkMode.ts'
import { buildFlatArtworkPages } from './flatArtworkExport.ts'

export interface ExportPage {
  index: number; html: string; width: number; height: number; sourcePageIndices?: number[]; vectorPrint?: boolean
  printBoxes?: { bleed: { x: number; y: number; width: number; height: number }; trim: { x: number; y: number; width: number; height: number } }
}

/** All destinations use the same composition; preview and download never invent separate page breaks. */
export function buildExportPages(design: Design, products: Item[], configuration: DesignExportConfiguration, fonts: BusinessFont[] = [], typography?: BusinessTypography, branding?: PublicDesignBranding): ExportPage[] {
  const capabilities = getExportCapabilities(design)
  if (!capabilities || !validateExportConfiguration(configuration, capabilities)) throw new Error('Configuración de exportación inválida.')
  if (configuration.target === 'PRINT_PDF' && configuration.composition === 'TABLE_TENT') {
    return [buildTableTentPage(design, products, configuration, capabilities, fonts, typography, branding)]
  }
  if (configuration.target === 'PRINT_PDF' && capabilities.print?.flatArtwork) {
    return buildFlatArtworkPages(design, products, configuration, capabilities, fonts, typography, branding)
  }
  const piece = getExportDimensions(configuration)
  if (configuration.composition !== 'PAGINATED') {
    const print = configuration.target === 'PRINT_PDF' ? capabilities.print : null
    const padding = print ? print.bleedMm + (configuration.cropMarks ? 5 : 0) : 0
    const grid = getExportGrid(configuration, capabilities)
    return [{ index: 0, html: buildSingleExportDocument(design, products, configuration, fonts, typography, branding),
      width: configuration.composition === 'REPEATED_GRID' ? grid.width : piece.width + 2 * padding,
      height: configuration.composition === 'REPEATED_GRID' ? grid.height : piece.height + 2 * padding }]
  }
  const settings = capabilities.pagination
  if (!settings) throw new Error('Configura la paginación de esta plantilla.')
  const isPrint = configuration.target === 'PRINT_PDF'
  const unit = isPrint ? 'mm' : 'px'
  const print = isPrint ? capabilities.print! : null
  const padding = print ? print.bleedMm + (configuration.cropMarks ? 5 : 0) : 0
  const margin = Math.max(isPrint ? settings.marginMm : settings.marginPx, print?.safeZoneMm ?? 0)
  const options = { ...branding, products, fonts, typography, useBusinessBranding: true }
  const preservePosition = isPrint && hasDesignPositionOffsets(design.document ?? design.previewDocument?.templateDocument ?? design.previewDocument?.document)
  const artwork = buildDesignArtwork(design, { ...options, svgIdPrefix: 'export-pages',
    alignInventoryToHeader: preservePosition,
    compactInventoryText: isPrint && configuration.printTextLayout === 'COMPACT' ? settings.contentLayerId : undefined,
    pageLayout: (document) => paginateTemplate(document, settings, piece.width, piece.height, margin, { preservePosition }) })
  const svgs = artwork.match(/<svg\b[\s\S]*?<\/svg>/g)
  if (!svgs?.length) throw new Error('No se pudo componer el documento paginado.')
  const shell = buildDesignDocument(design, { ...options, hideScroll: true })
  const width = piece.width + 2 * padding, height = piece.height + 2 * padding
  return svgs.map((svg, index) => {
    const marks = isPrint && configuration.cropMarks ? cropMarks(piece.width, piece.height, padding, print!.bleedMm) : ''
    const styles = `<style>@page{size:${width}${unit} ${height}${unit};margin:0}
      html,body{margin:0;padding:0;width:${width}${unit};min-height:0;background:white}
      *{box-sizing:border-box;print-color-adjust:exact;-webkit-print-color-adjust:exact}
      .export-page{position:relative;width:${width}${unit};height:${height}${unit};overflow:hidden;break-after:page;page-break-after:always}
      .export-page:last-child{break-after:auto;page-break-after:auto}
      .export-piece{position:absolute;left:${padding}${unit};top:${padding}${unit};width:${piece.width}${unit};height:${piece.height}${unit};overflow:hidden}
      .export-piece>svg{display:block;width:100%!important;height:100%!important;max-width:none}
      .export-marks{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}</style>`
    return { index, width, height, html: shell.replace('</head>', `${styles}</head>`).replace(/<body>[\s\S]*<\/body>/, () =>
      `<body><main class="export-page" aria-label="${escapeMarkup(design.name)} · ${index + 1}"><div class="export-piece">${svg}</div>${marks}</main></body>`) }
  })
}

export function selectExportPages(pages: ExportPage[], configuration: DesignExportConfiguration): ExportPage[] {
  // All by default; subsets keep original page order for PDF and image downloads alike.
  if (configuration.pages === undefined) return pages
  if (!configuration.pages.length || configuration.pages.some((index) => !pages.some((page) => page.index === index))) {
    throw new Error('La selección de páginas cambió. Vuelve a seleccionar las páginas que quieres descargar.')
  }
  return pages.filter((page) => configuration.pages!.includes(page.index))
}

/** Selection precedes sheet placement. Shared by the full preview and the actual PDF. */
export function getExportOutputPages(pages: ExportPage[], configuration: DesignExportConfiguration): ExportPage[] {
  return imposePrintPages(selectExportPages(pages, configuration), configuration)
}

/** Advisory only: a long poster/label must never silently turn into a paginated document. */
export function getExportFitWarning(pages: ExportPage[], configuration: DesignExportConfiguration): string | null {
  if (configuration.composition !== 'SINGLE_PAGE' || !pages[0]) return null
  const match = pages[0].html.match(/data-artwork-width="([\d.]+)" data-artwork-height="([\d.]+)"/)
    ?? pages[0].html.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)
  if (!match) return null
  const sourceAspect = Number(match[1]) / Number(match[2])
  const targetAspect = configuration.width / configuration.height
  const pageAspect = configuration.target === 'PRINT_PDF' || configuration.target === 'SOCIAL'
    ? getExportDimensions(configuration).width / getExportDimensions(configuration).height : targetAspect
  const utilization = Math.min(sourceAspect / pageAspect, pageAspect / sourceAspect)
  return utilization < 0.5
    ? 'El diseño completo quedará muy reducido en este formato. Si contiene inventario, considera habilitar «Documento paginado» en su plantilla.'
    : null
}

export function getExportRenderBlocker(design: Design, configuration: DesignExportConfiguration): string | null {
  const capabilities = getExportCapabilities(design)
  if (!capabilities || !validateExportConfiguration(configuration, capabilities)) return 'La configuración no está permitida por la plantilla publicada.'
  if (!design.document && !design.previewDocument?.templateDocument) return 'Este diseño no tiene un documento JSON renderizable.'
  const qrBlocker = getDesignQrBlocker(design)
  if (qrBlocker) return qrBlocker
  if (configuration.target === 'PRINT_PDF' && capabilities.print!.bleedMm > 0 && configuration.composition !== 'TABLE_TENT' && !capabilities.print!.flatArtwork) {
    return 'Esta plantilla requiere sangrado real. Puedes revisar la composición, pero su descarga necesita un motor de imprenta que extienda el arte fuera del corte; el navegador todavía no lo implementa.'
  }
  return null
}

/** Shared geometry for preview and browser export. No decisions by category. */
export function buildExportDocument(design: Design, products: Item[], configuration: DesignExportConfiguration, fonts: BusinessFont[] = [], typography?: BusinessTypography, branding?: PublicDesignBranding): string {
  const pages = getExportOutputPages(buildExportPages(design, products, configuration, fonts, typography, branding), configuration)
  return pages[0].html.replace(/<body>[\s\S]*<\/body>/, () => `<body>${pages.map((page) => page.html.match(/<body>([\s\S]*)<\/body>/)?.[1] ?? '').join('')}</body>`)
}

function buildSingleExportDocument(design: Design, products: Item[], configuration: DesignExportConfiguration, fonts: BusinessFont[] = [], typography?: BusinessTypography, branding?: PublicDesignBranding): string {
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
  const artwork = buildDesignArtwork(design, { ...options, ...(!isPrint && !usesReferenceArtwork(design) ? mobileDesignArtworkOptions : {}), svgIdPrefix: 'export-cell',
    canvasSize: isPrint ? undefined : piece })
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
