import type { DesignExportConfiguration } from '../data/entities/DesignExport.ts'
import type { ExportPage } from './designExportDocument.ts'

/** Simple N-up, not booklet/duplex or industrial imposition. Dimensions remain physical mm. */
export function getPrintSheetLayout(pageWidth: number, pageHeight: number, count: 1 | 2 | 4) {
  if (![pageWidth, pageHeight].every((value) => Number.isFinite(value) && value > 0) || ![1, 2, 4].includes(count)) {
    throw new Error('Distribución de hoja inválida.')
  }
  const grids = count === 4 ? [[2, 2]] : count === 2 ? [[2, 1], [1, 2]] : [[1, 1]]
  const orientations = count === 1 ? [[pageWidth, pageHeight]] : [[pageWidth, pageHeight], [pageHeight, pageWidth]]
  let best = { width: pageWidth, height: pageHeight, columns: 1, rows: count as number, scale: 0 }
  for (const [width, height] of orientations) {
    for (const [columns, rows] of grids) {
      const scale = Math.min(width / columns / pageWidth, height / rows / pageHeight)
      if (scale > best.scale + 1e-9) best = { width, height, columns, rows, scale }
    }
  }
  return { ...best, cellWidth: best.width / best.columns, cellHeight: best.height / best.rows }
}

/** Receives the selected logical pages, so missing slots stay blank and no page gets duplicated. */
export function imposePrintPages(pages: ExportPage[], configuration: DesignExportConfiguration): ExportPage[] {
  const count = configuration.pagesPerSheet ?? 1
  if (count === 1) return pages
  if (configuration.target !== 'PRINT_PDF' || configuration.composition !== 'PAGINATED' || !pages.length) {
    throw new Error('Páginas por hoja solo está disponible para documentos PDF paginados.')
  }
  const reference = pages[0]
  if (pages.some((page) => page.width !== reference.width || page.height !== reference.height)) {
    throw new Error('Todas las páginas deben tener el mismo tamaño para distribuirlas en una hoja.')
  }
  const layout = getPrintSheetLayout(reference.width, reference.height, count)
  const styles = `<style>
    @page{size:${layout.width}mm ${layout.height}mm;margin:0}
    html,body{margin:0!important;padding:0!important;width:${layout.width}mm!important;height:auto!important;min-height:0!important;background:white}
    .export-sheet{position:relative;display:block;width:${layout.width}mm;height:${layout.height}mm;overflow:hidden;break-after:page;page-break-after:always}
    .export-sheet:last-child{break-after:auto;page-break-after:auto}
    .export-sheet .export-page{break-before:auto!important;break-after:auto!important;page-break-before:auto!important;page-break-after:auto!important}
    .export-sheet-slot{position:absolute;overflow:hidden}
    .export-sheet-art{position:absolute;left:0;top:0;transform-origin:top left}
  </style>`
  const shell = reference.html.replace('</head>', `${styles}</head>`)
  const sheets: ExportPage[] = []
  for (let offset = 0; offset < pages.length; offset += count) {
    const selected = pages.slice(offset, offset + count)
    const cells = selected.map((page, position) => {
      const x = (position % layout.columns) * layout.cellWidth + (layout.cellWidth - reference.width * layout.scale) / 2
      const y = Math.floor(position / layout.columns) * layout.cellHeight + (layout.cellHeight - reference.height * layout.scale) / 2
      const body = page.html.match(/<body>([\s\S]*)<\/body>/)?.[1]
      if (!body) throw new Error('No se pudo preparar una página para la hoja.')
      return `<div class="export-sheet-slot" data-source-page="${page.index + 1}" style="left:${x}mm;top:${y}mm;width:${reference.width * layout.scale}mm;height:${reference.height * layout.scale}mm"><div class="export-sheet-art" style="width:${reference.width}mm;height:${reference.height}mm;transform:scale(${layout.scale})">${body}</div></div>`
    }).join('')
    const index = sheets.length
    sheets.push({ index, width: layout.width, height: layout.height, sourcePageIndices: selected.map((page) => page.index),
      html: shell.replace(/<body>[\s\S]*<\/body>/, () => `<body><main class="export-sheet" aria-label="Hoja ${index + 1}">${cells}</main></body>`) })
  }
  return sheets
}
