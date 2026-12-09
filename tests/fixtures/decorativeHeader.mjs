import { paginatedDocument } from './paginatedExport.mjs'

// Geometry reproduced from the public template, with local, synthetic media only.
const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="320"><rect width="600" height="320" fill="#ffcc00"/><path d="M0 0L600 320M0 160L300 320M300 0L600 160" stroke="#111" stroke-width="18"/></svg>')
const doc = structuredClone(paginatedDocument)
doc.width = 1080
doc.height = 1528
doc.layers[0] = { ...doc.layers[0], width: 1080, height: 1528 }
doc.layers = [
  doc.layers[0],
  { id: 'left-art', type: 'image', x: 35, y: 0, width: 550, height: 320, src: image, fit: 'cover', clipPath: { type: 'ellipse', cx: 300, cy: 40, rx: 300, ry: 280 } },
  { id: 'right-art', type: 'image', x: 571, y: -2, width: 585, height: 300, scaleX: 0.8746, scaleY: 1.0445, src: image, fit: 'cover' },
  { id: 'logo', type: 'image', isLogo: true, x: 399, y: -26, width: 350, height: 265, src: image },
  { ...doc.layers[2], x: 120, y: 285, width: 840 },
]
export const decorativeHeaderDocument = doc
export const decorativeHeaderSettings = {
  contentLayerId: 'categories', headerLayerIds: ['left-art', 'right-art', 'logo'], footerLayerIds: [],
  repeatHeader: false, repeatFooter: false, marginMm: 10, marginPx: 48, image: true, social: true,
}
