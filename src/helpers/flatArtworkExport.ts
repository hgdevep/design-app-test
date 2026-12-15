import type { BusinessFont, BusinessTypography } from '../data/entities/BusinessFont.ts'
import type { Design } from '../data/entities/Design.ts'
import type { DesignExportConfiguration } from '../data/entities/DesignExport.ts'
import type { Item } from '../data/entities/Item.ts'
import type { TemplateExportConfiguration } from '../data/entities/TemplateExportConfiguration.ts'
import type { PublicDesignBranding } from '../data/repositories/DesignRepository.ts'
import type { ExportPage } from './designExportDocument.ts'
import { buildDesignArtwork, buildDesignDocument } from './designDocument.ts'
import { flatPrintGeometry, flatPrintGrid, flatShapeSvg } from './flatPrintGeometry.ts'

export function buildFlatArtworkPages(design: Design, products: Item[], config: DesignExportConfiguration, capabilities: TemplateExportConfiguration,
  fonts: BusinessFont[], typography?: BusinessTypography, branding?: PublicDesignBranding): ExportPage[] {
  const print = capabilities.print!, flat = print.flatArtwork!
  const source = design.document ?? design.previewDocument?.templateDocument
  if (!source) throw new Error('La pieza necesita un documento JSON.')
  // Different aspect ratios need another composition, not stretching or letterboxing.
  if (Math.abs(source.width / source.height - config.width / config.height) > 0.001) {
    throw new Error('El corte no tiene la proporción de la plantilla. Usa una medida compatible o crea otra variante de composición.')
  }
  const w = config.width, h = config.height, b = print.bleedMm
  const geometry = flatPrintGeometry(w, h, config.shape, b, print.safeZoneMm, flat.cornerRadiusMm)
  const padding = b + (config.cropMarks ? 5 : 0), cellW = w + 2 * padding, cellH = h + 2 * padding
  const repeated = config.composition === 'REPEATED_GRID'
  const grid = repeated ? flatPrintGrid(w, h, print, config.sheetSizeId, config.cropMarks) : null
  const capacity = grid?.count ?? 1, quantity = repeated ? config.quantity ?? capacity : 1
  if (!capacity || capacity > 1000 || Math.ceil(quantity / capacity) > 100) throw new Error('La pieza no cabe en el papel o supera el límite de 100 hojas.')
  const width = grid?.width ?? cellW, height = grid?.height ?? cellH
  const options = { ...branding, products, fonts, typography, useBusinessBranding: true }
  const art = buildDesignArtwork(design, { ...options, svgIdPrefix: 'flat-art', fixedCanvas: true, printBleed: b * source.width / w, includePrintMetadata: true })
  if (!art.startsWith('<svg')) throw new Error('No se pudo componer el arte de impresión.')
  const shell = buildDesignDocument(design, { ...options, hideScroll: true })
  const style = `<style>@page{size:${width}mm ${height}mm;margin:0}
    html,body{margin:0;padding:0;width:${width}mm;height:${height}mm;min-height:0;background:white}
    .export-page,.export-piece{position:absolute;left:0;top:0;width:${width}mm;height:${height}mm;overflow:hidden}
    .export-piece>svg{display:block;width:100%!important;height:100%!important;max-width:none}</style>`
  return Array.from({ length: Math.ceil(quantity / capacity) }, (_, page) => {
    const count = Math.min(capacity, quantity - page * capacity)
    const copies = Array.from({ length: count }, (_, slot) => {
      const id = `flat-${page}-${slot}`
      const x = grid ? grid.startX + slot % grid.columns * (grid.cellWidth + grid.gap) + padding : padding
      const y = grid ? grid.startY + Math.floor(slot / grid.columns) * (grid.cellHeight + grid.gap) + padding : padding
      const rotation = grid?.rotated ? `translate(${h} 0) rotate(90)` : ''
      const artwork = art.replaceAll('clip-flat-art', `clip-${id}`)
        .replace(/^<svg\b[^>]*>/, (root) => root.replace(/\s(?:width|height|style)="[^"]*"/g, '')
          .replace('>', ` x="${-b}" y="${-b}" width="${w + 2 * b}" height="${h + 2 * b}" style="overflow:hidden;font-synthesis:none;text-rendering:optimizeLegibility">`))
      // Boundary belongs to the bleed, never to trim. QR vector preflight measures trim separately.
      return `<g data-flat-copy="${page * capacity + slot}" transform="translate(${x} ${y})"><g transform="${rotation}">
        <defs><clipPath id="${id}-bleed">${flatShapeSvg(config.shape, geometry.bleed)}</clipPath></defs>
        <svg data-flat-face="" data-shape="${config.shape}" data-radius-mm="${flat.cornerRadiusMm}" data-safe-mm="${print.safeZoneMm}"
          width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="overflow:visible">
          <g clip-path="url(#${id}-bleed)">${artwork}</g>
        </svg><g data-print-contour="" data-width-mm="${w}" data-height-mm="${h}" data-radius-mm="${geometry.trim.radius}"
          fill="none" stroke="#000000" stroke-width="0.0882" stroke-dasharray="1 1">${flatShapeSvg(config.shape, geometry.trim)}</g>
        ${config.cropMarks ? flatCropMarks(w, h, b) : ''}</g></g>`
    }).join('')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${copies}</svg>`
    return { index: page, width, height, vectorPrint: true,
      ...(!repeated ? { printBoxes: { bleed: { x: padding - b, y: padding - b, width: w + 2 * b, height: h + 2 * b }, trim: { x: padding, y: padding, width: w, height: h } } } : {}),
      html: shell.replace('</head>', `${style}</head>`).replace(/<body>[\s\S]*<\/body>/, () => `<body><main class="export-page"><div class="export-piece">${svg}</div></main></body>`) }
  })
}

function flatCropMarks(w: number, h: number, b: number) {
  const line = (x: number, y: number, xx: number, yy: number) =>
    `<line data-print-mark="cut" x1="${x}" y1="${y}" x2="${xx}" y2="${yy}" stroke="#000000" stroke-width="0.0882"/>`
  return [0, h].flatMap((y) => [line(-b - 4, y, -b - 1, y), line(w + b + 1, y, w + b + 4, y)])
    .concat([0, w].flatMap((x) => [line(x, -b - 4, x, -b - 1), line(x, h + b + 1, x, h + b + 4)])).join('')
}
