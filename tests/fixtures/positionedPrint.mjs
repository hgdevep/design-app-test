import { compactPrintDocument, compactPrintPagination, compactPrintProducts } from './compactPrint.mjs'

// Reproduce a manually raised menu and lowered logo with synthetic/local media.
export const positionedPrintDocument = structuredClone(compactPrintDocument)
positionedPrintDocument.layers[1].x = 35
positionedPrintDocument.layers[1].y = 0
positionedPrintDocument.layers[3] = {
  ...positionedPrintDocument.layers[3], x: 399, y: -26, positionOffsetX: 0, positionOffsetY: 37.44,
}
const content = positionedPrintDocument.layers[4]
content.positionOffsetX = -2.8347
content.positionOffsetY = -74.8801
content.children[1].children[0].children[0].children[1].width = 820
content.children[1].children[0].children[0].children[1].lineHeight = 1.4
export const positionedPrintPagination = compactPrintPagination
export const positionedPrintProducts = compactPrintProducts
