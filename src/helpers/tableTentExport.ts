import type { BusinessFont, BusinessTypography } from '../data/entities/BusinessFont.ts'
import type { Design } from '../data/entities/Design.ts'
import type { DesignExportConfiguration } from '../data/entities/DesignExport.ts'
import type { Item } from '../data/entities/Item.ts'
import type { PublicDesignBranding } from '../data/repositories/DesignRepository.ts'
import type { TemplateExportConfiguration } from '../data/entities/TemplateExportConfiguration.ts'
import { buildDesignArtwork, buildDesignDocument } from './designDocument.ts'
import { tableTentGeometry } from './tableTentGeometry.ts'
import type { ExportPage } from './designExportDocument.ts'
import { designBackgroundColor } from './designBackground.ts'
import { contrastTextColor } from './imageTone.ts'

export function buildTableTentPage(design: Design, products: Item[], config: DesignExportConfiguration, capabilities: TemplateExportConfiguration,
  fonts: BusinessFont[], typography?: BusinessTypography, branding?: PublicDesignBranding): ExportPage {
  const g = tableTentGeometry(config, capabilities), print = capabilities.print!, bleed = print.bleedMm
  if (!g.count || g.count > 100) throw new Error('El hablador no cabe en este papel a escala 1:1. Cambia el papel o las medidas de la pieza.')
  const source = design.document ?? design.previewDocument?.templateDocument
  if (!source) throw new Error('El hablador necesita el documento de una cara.')
  const scale = Math.min(g.width / source.width, g.faceHeight / source.height)
  const options = { ...branding, products, fonts, typography, useBusinessBranding: true }
  const art = buildDesignArtwork(design, { ...options, svgIdPrefix: 'table-tent-face', canvasSize: { width: g.width, height: g.faceHeight },
    fixedCanvas: true, printBleed: bleed / scale })
  if (!art.startsWith('<svg')) throw new Error('No se pudo componer la cara del hablador.')
  const background = designBackgroundColor(design, branding?.colors)
  const guideColor = contrastTextColor(background) === '#FFFFFF' ? '#ffffff' : '#000000'
  const face = (id: string) => {
    const image = art.replaceAll('clip-table-tent-face', `clip-table-tent-${id}`)
      .replace(/^<svg\b[^>]*>/, (root) => root.replace(/\s(?:width|height|style)="[^"]*"/g, '')
        .replace('>', ` x="${-bleed}" y="${-bleed}" width="${g.width + 2 * bleed}" height="${g.faceHeight + 2 * bleed}" style="overflow:hidden;font-synthesis:none;text-rendering:optimizeLegibility">`))
    return `<svg data-tent-face="" data-safe-mm="${print.safeZoneMm}" width="${g.width}" height="${g.faceHeight}" viewBox="0 0 ${g.width} ${g.faceHeight}" style="overflow:visible">${image}</svg>`
  }
  const line = (x1: number, y1: number, x2: number, y2: number, fold = false, color = '#000000', guide?: 'outline' | 'crease') =>
    `<line data-print-mark="${fold ? 'fold' : 'cut'}"${guide ? ` data-print-guide="${guide}"` : ''} x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="0.0882"${fold ? ' stroke-dasharray="1 1"' : ''}/>`
  const copies = Array.from({ length: g.count }, (_, i) => {
    const x = config.tableTent!.fillSheet ? g.margin + i % g.columns * (g.cellWidth + g.gap) + g.padding : (g.sheet.width - g.width) / 2
    const y = config.tableTent!.fillSheet ? g.margin + Math.floor(i / g.columns) * (g.cellHeight + g.gap) + g.padding : (g.sheet.height - g.height) / 2
    const offset = bleed + 1
    const cuts = config.cropMarks ? [
      ...[0, g.height].flatMap((yy) => [line(-offset - 3, yy, -bleed, yy), line(g.width + bleed, yy, g.width + offset + 3, yy)]),
      ...[0, g.width].flatMap((xx) => [line(xx, -offset - 3, xx, -bleed), line(xx, g.height + bleed, xx, g.height + offset + 3)]),
    ].join('') : ''
    const folds = config.tableTent!.foldMarks ? g.folds.flatMap((yy) =>
      [line(-offset - 3, yy, -bleed, yy, true), line(g.width + bleed, yy, g.width + offset + 3, yy, true)]).join('') : ''
    // Solid cut/dashed fold guides meet black exterior segments at the bleed boundary.
    // Cut positions stay fixed; only the guide extensions reach the white paper.
    const outline = config.cropMarks ? [
      line(-bleed, 0, g.width + bleed, 0, false, '#000000', 'outline'),
      line(-bleed, g.height, g.width + bleed, g.height, false, guideColor, 'outline'),
      ...[0, g.width].flatMap((xx) => [
        line(xx, -bleed, xx, g.tab, false, '#000000', 'outline'),
        line(xx, g.tab, xx, g.height + bleed, false, guideColor, 'outline'),
      ]),
    ].join('') : ''
    const creases = config.tableTent!.foldMarks ? g.folds.map((yy) =>
      line(-bleed, yy, g.width + bleed, yy, true, yy === g.tab ? '#000000' : guideColor, 'crease')).join('') : ''
    return `<g data-tent-copy="${i}" transform="translate(${x} ${y})">
      <defs><clipPath id="tent-dieline-${i}"><rect x="${-bleed}" y="${-bleed}" width="${g.width + 2 * bleed}" height="${g.height + 2 * bleed}"/></clipPath></defs>
      <g clip-path="url(#tent-dieline-${i})">
        <rect x="${-bleed}" y="${g.tab}" width="${g.width + 2 * bleed}" height="${g.height - g.tab + bleed}" fill="${background}"/>
        <g transform="translate(${g.width} ${g.tab + g.faceHeight}) rotate(180)">${face(`back-${i}`)}</g>
        <g transform="translate(0 ${g.tab + g.faceHeight + g.base})">${face(`front-${i}`)}</g>
        <rect data-glue-reserve="" x="${-bleed}" y="${-bleed}" width="${g.width + 2 * bleed}" height="${g.tab + bleed}" fill="#ffffff"/>
      </g>${cuts}${folds}${outline}${creases}</g>`
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${g.sheet.width}" height="${g.sheet.height}" viewBox="0 0 ${g.sheet.width} ${g.sheet.height}">${copies}</svg>`
  const shell = buildDesignDocument(design, { ...options, hideScroll: true })
  const style = `<style>@page{size:${g.sheet.width}mm ${g.sheet.height}mm;margin:0}
    html,body{margin:0;padding:0;width:${g.sheet.width}mm;height:${g.sheet.height}mm;min-height:0;background:white}
    .export-page,.export-piece{position:absolute;left:0;top:0;width:${g.sheet.width}mm;height:${g.sheet.height}mm;overflow:hidden}
    .export-piece>svg{display:block;width:100%!important;height:100%!important;max-width:none}</style>`
  return { index: 0, width: g.sheet.width, height: g.sheet.height, vectorPrint: true,
    html: shell.replace('</head>', `${style}</head>`).replace(/<body>[\s\S]*<\/body>/, () => `<body><main class="export-page"><div class="export-piece">${svg}</div></main></body>`) }
}
