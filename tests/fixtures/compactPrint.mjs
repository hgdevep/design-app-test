// Regression of the six-item Letter menu that originally occupied four pages.
// Preserve the relevant typography/flow/scales, without account IDs or remote assets.
const image = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMCIgaGVpZ2h0PSIxMCI+PHJlY3Qgd2lkdGg9IjEwIiBoZWlnaHQ9IjEwIiBmaWxsPSIjYmE2ZDY1Ii8+PC9zdmc+'
export const compactPrintPagination = {
  contentLayerId: 'product-categories', headerLayerIds: ['header-left-image', 'header-right-image', 'brand-logo'],
  footerLayerIds: [], repeatHeader: false, repeatFooter: false, marginMm: 10, marginPx: 48, image: true, social: true,
}
export const compactPrintDocument = {
  version: 1, width: 1080, height: 1528, background: '#fffcfc',
  brandOverrides: {
    logoScale: 1.2, textScales: { body: 1, subtitle: 1.4 },
    imageOverrides: { 'header-left-image': { scale: 1.1 }, 'header-right-image': { scale: 1.1 } },
  },
  layers: [
    { id: 'background', type: 'rect', x: 0, y: 0, width: 1080, height: 1528, fill: '#fffcfc' },
    { id: 'header-left-image', type: 'image', x: -11, y: -6, width: 550, height: 320, src: image },
    { id: 'header-right-image', type: 'image', x: 571, y: -2, width: 585, height: 300, scaleX: 0.8746, scaleY: 1.0445, src: image },
    { id: 'brand-logo', type: 'image', x: 416, y: 19, width: 350, height: 265, isLogo: true, src: image },
    {
      id: 'product-categories', type: 'list', source: '{{product.productWithCategories}}',
      x: 54, y: 266, width: 840, height: 1175, scaleX: 1.1516, scaleY: 1.1516,
      layout: 'flow', direction: 'vertical', gap: 50, itemTemplateGap: 32, children: [
        { id: 'category-header', type: 'group', x: 37, y: -12, width: 840, height: 58, children: [
          { id: 'category-banner', type: 'rect', x: 230, y: 0, width: 380, height: 58, fill: '#ba6d65' },
          { id: 'category-title', type: 'text', x: 246, y: 0, width: 350, height: 58,
            text: '{{category.title}}', textTransform: 'uppercase', fontSize: 30, letterSpacing: 1, align: 'center', fontFamily: '{{brand.titleFont}}' },
        ] },
        {
          id: 'category-products', type: 'list', source: '{{category.products}}', x: 0, y: 0, width: 840, height: 'auto',
          layout: 'flow', direction: 'vertical', gap: 38, itemTemplateGap: 18, children: [
            { id: 'product-row', type: 'group', x: 0, y: 0, width: 840, height: 'auto', layout: 'flow', direction: 'horizontal', gap: 30, children: [
              { id: 'product-content-group', type: 'group', x: 0, y: 0, width: 620, height: 'auto', layout: 'flow', direction: 'vertical', gap: 8, children: [
                { id: 'product-title', type: 'text', x: 0, y: 0, width: 620, height: 'auto', text: '{{product.title}}',
                  fontSize: 31, lineHeight: 1.25, fontFamily: '{{brand.subtitleFont}}', fontStyle: '700' },
                { id: 'product-features', type: 'text', x: 0, y: 0, width: 620, height: 'auto', text: '{{product.features}}',
                  fontSize: 25, lineHeight: 2, fontFamily: '{{brand.bodyFont}}', fontRole: 'body', whiteSpace: 'pre-wrap' },
              ] },
              { id: 'product-price', type: 'text', x: 0, y: 0, width: 190, height: 'auto', text: '{{product.price}}',
                fontSize: 42, lineHeight: 1.1, fontFamily: '{{brand.titleFont}}', whiteSpace: 'nowrap' },
            ] },
            { id: 'product-divider-line', type: 'line', x: 0, y: 0, width: 840, height: 1.5, points: [[0, 0], [840, 0]], stroke: '#ba6d65', strokeWidth: 1.5 },
          ],
        },
      ],
    },
  ],
}
const details = [
  [
    'Pan grande artesanal redondo', 'Lechuga, tomate, cebolla y papitas', 'Carne (res o pollo) y queso amarillo',
    'Huevo', 'Salsas tradicionales de ajo, tártara y BBQ', 'Salsas de la mesa (opcional)', 'Maíz y cheddar',
  ],
  [
    'Pan grande artesanal redondo', 'Lechuga, tomate, cebolla morada y papitas',
    'Carne (res o pollo), queso amarillo y jamón ahumado', 'Huevo y cebolla caramelizada', 'Tocineta, aguacate y queso de año',
    'Maíz y salsas tradicionales de ajo, tártara y BBQ', 'Salsas de la mesa (opcional)', 'Maíz y cheddar',
  ],
  [
    'Pan grande artesanal redondo', 'Lechuga, tomate, cebolla morada y papitas',
    'Carne doble o mixta (res o pollo), doble queso amarillo y jamón ahumado',
    'Huevo y cebolla caramelizada', 'Tocineta, aguacate y queso de año', 'Maíz y salsas tradicionales de ajo, tártara y BBQ',
    'Salsas de la mesa (opcional)', 'Maíz y cheddar',
  ],
  ['Pan de perro', 'Salchicha', 'Cebolla y papitas', 'Salsas tradicionales de ajo y tártara', 'Salsas de la mesa (opcional)', 'Maíz y cheddar'],
  ['Pan de perro', 'Queso amarillo', 'Salsas de la mesa (opcional)'],
  ['Papitas', 'Tres proteínas', 'Salsas tradicionales de ajo, tártara y BBQ', 'Salsas de la mesa (opcional)'],
]
export const compactPrintProducts = ['Clase 1', 'Clase 2', 'Mixta o doble carne (+ doble queso)', 'Perro caliente', 'Pepi perro', 'Pepito mixto'].map((name, index) => ({
  id: `compact-${index}`, tipo: 'PRODUCT', name, categoria: index < 3 ? 'Hamburguesas' : 'Perros y pepitos',
  price: index === 3 ? 1.6 : index === 4 ? 2.9 : 0, currency: 'USD', images: [],
  characteristics: details[index].map((text, order) => ({ id: `compact-${index}-${order}`, text, order })),
}))
