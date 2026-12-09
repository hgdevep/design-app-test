// Real account-shaped inventory, grouped blueprint, and a deliberately long document.
export const pagination = {
  contentLayerId: 'categories', headerLayerIds: ['title'], footerLayerIds: ['footer'],
  repeatHeader: true, repeatFooter: true, marginMm: 10, marginPx: 48, image: true, social: true,
}
export const paginatedDocument = {
  version: 1, width: 800, height: 1200, background: '#111111', layers: [
    { id: 'background', type: 'rect', x: 0, y: 0, width: 800, height: 1200, fill: '{{brand.color0}}' },
    { id: 'title', type: 'text', x: 20, y: 0, width: 760, height: 70, text: '{{brand.name}}', fontSize: 32, fill: '#ffffff' },
    { id: 'categories', type: 'list', source: '{{product.productWithCategories}}', x: 20, y: 90, width: 760, height: 'auto', layout: 'flow', gap: 20, children: [
      { id: 'category-heading', type: 'group', x: 0, y: 0, width: 760, height: 50, children: [
        { id: 'category-name', type: 'text', x: 0, y: 0, width: 760, height: 50, text: '{{category.title}}', fontSize: 26, fill: '#ffffff' },
      ] },
      { id: 'items', type: 'list', source: '{{category.products}}', x: 0, y: 70, width: 760, height: 'auto', gap: 18, rowHeight: 170, children: [
        { id: 'product-name', type: 'text', x: 0, y: 0, width: 600, text: '{{product.title}}', fontSize: 24, fill: '#ffffff' },
        { id: 'product-price', type: 'text', x: 620, y: 0, width: 130, text: '{{product.price}}', fontSize: 24, fill: '#ffffff' },
        { id: 'product-description', type: 'text', x: 0, y: 42, width: 760, text: '{{product.description}}', fontSize: 20, fill: '#ffffff' },
      ] },
    ] },
    { id: 'footer', type: 'text', x: 20, y: 1150, width: 760, height: 40, text: 'Pie de página', fontSize: 20, fill: '#ffffff' },
  ],
}
export const paginatedProducts = Array.from({ length: 35 }, (_, index) => ({
  id: `product-${index}`, tipo: 'PRODUCT', name: `Producto único ${String(index + 1).padStart(2, '0')}`,
  categoria: index < 17 ? 'Comidas' : 'Bebidas', price: index + 1, currency: 'USD',
  characteristics: [{ text: `Descripción completa del producto ${index + 1}`, id: `feature-${index}` }], images: [],
}))
