import type { TemplateData, TemplateDocument, TemplateLayer, TemplateLayerType } from '@/data/entities/DesignTemplate'

const placeholder = (label: string, color: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" rx="48" fill="${color}"/><text x="300" y="310" font-family="sans-serif" font-size="40" text-anchor="middle" fill="#111111">${label}</text></svg>`)}`

const products = [
  { name: 'Clásica doble', title: 'Clásica doble', price: '$8.50', description: 'Doble carne, cheddar y salsa especial.', image: placeholder('TU PRODUCTO', '#A3F52B'), category: 'Burgers', type: 'PRODUCTO' },
  { name: 'BBQ bacon', title: 'BBQ bacon', price: '$10.00', description: 'Tocineta crocante y salsa BBQ.', image: placeholder('BBQ BACON', '#EDE3FF'), category: 'Burgers', type: 'PRODUCTO' },
  { name: 'Margarita', title: 'Margarita', price: '$11.00', description: 'Mozzarella y albahaca fresca.', image: placeholder('MARGARITA', '#A3F52B'), category: 'Pizzas', type: 'PRODUCTO' },
]
const services = [{ name: 'Asesoría personalizada', price: '$25.00', description: 'Una sesión para tu negocio.', type: 'SERVICIO' }]

export const sampleData: TemplateData = {
  brand: {
    name: 'Tu negocio', color0: '#F5F5F3', color1: '#A3F52B', color2: '#111111',
    primaryColor: '#F5F5F3', secondaryColor: '#A3F52B', textColor: '#111111',
    logo: placeholder('TU LOGO', '#EDE3FF'), logoUrl: placeholder('TU LOGO', '#EDE3FF'),
    contactInfo: '+58 412-0000000 · @tumarca', subtitle: 'HECHO PARA DISFRUTAR',
    titleFont: 'Space Grotesk', subtitleFont: 'Inter', bodyFont: 'Inter',
  },
  product: {
    ...products[0], imageUrl: products[0].image, imageUrl2: products[1].image,
    subtitle: 'Calidad que se nota', productLists: products,
    productWithCategories: [{ name: 'Burgers', products: products.slice(0, 2) }, { name: 'Pizzas', products: products.slice(2) }],
  },
  service: { ...services[0], serviceList: services, serviceLists: services },
  inventory: { inventoryLists: [...products, ...services] },
  tpl: { mainTitle: 'Nuestro menú', footerTitle: 'TAKE AWAY & DELIVERY' },
}

export const exampleDocument: TemplateDocument = {
  version: 1, width: 1080, height: 1350, background: '{{brand.color0}}',
  layers: [
    { id: 'eyebrow', type: 'text', x: 70, y: 65, width: 940, text: '{{brand.name}} / MENÚ', fontSize: 24, fontFamily: 'Inter', fill: '{{brand.color2}}' },
    { id: 'title', type: 'text', x: 65, y: 135, width: 950, text: '{{tpl.mainTitle}}', fontSize: 106, fontRole: 'title', fontFamily: 'Space Grotesk', fontStyle: 'bold', fill: '{{brand.color2}}' },
    { id: 'accent', type: 'rect', x: 70, y: 290, width: 940, height: 6, fill: '{{brand.color1}}' },
    { id: 'photo', type: 'image', x: 70, y: 340, width: 370, height: 450, src: '{{product.image}}', fit: 'cover', cornerRadius: 24 },
    {
      id: 'products', name: 'Lista de productos', type: 'repeat', x: 490, y: 350, width: 520, height: 740,
      source: '{{product.productLists}}', columns: 1, gap: 30, rowHeight: 200, limit: 3,
      children: [
        { id: 'item-name', type: 'text', x: 0, y: 0, width: 350, text: '{{item.name}}', fontSize: 32, fontFamily: 'Inter', fontStyle: 'bold', fill: '{{brand.color2}}' },
        { id: 'item-price', type: 'text', x: 350, y: 5, width: 170, text: '{{item.price}}', fontSize: 28, align: 'right', fill: '{{brand.color2}}' },
        { id: 'item-description', type: 'text', x: 0, y: 65, width: 520, text: '{{item.description}}', fontSize: 24, lineHeight: 1.4, fill: '{{brand.color2}}' },
        { id: 'item-line', type: 'rect', x: 0, y: 170, width: 520, height: 2, fill: '{{brand.color1}}' },
      ],
    },
    { id: 'footer-bg', type: 'rect', x: 70, y: 1130, width: 940, height: 140, fill: '{{brand.color2}}', cornerRadius: 20 },
    { id: 'contact', type: 'text', x: 110, y: 1180, width: 860, text: '{{brand.contactInfo}}', fontSize: 30, align: 'center', fill: '{{brand.color0}}' },
  ],
}

export const tagCatalog = [
  'design.qrCode',
  'text.title', 'text.subtitle', 'text.paragraph0', 'text.paragraph1',
  'brand.name', 'brand.color0', 'brand.color1', 'brand.color2', 'brand.logo', 'brand.contactInfo',
  'brand.titleFont', 'brand.subtitleFont', 'brand.bodyFont',
  'product.name', 'product.title', 'product.price', 'product.priceLocal', 'product.image', 'product.description',
  'service.name', 'service.title', 'service.price', 'service.priceLocal', 'service.description',
  'product.productList', 'product.productLists', 'product.productWithCategories', 'service.serviceList', 'service.serviceLists', 'inventory.inventoryLists',
  'item.name', 'item.price', 'item.priceLocal', 'item.image', 'item.description', 'item.products', 'category.name',
]

export function createEditorLayer(type: TemplateLayerType): TemplateLayer {
  const id = `${type}-${crypto.randomUUID()}`
  const base = { id, type, x: 80, y: 80, width: 320, height: 160 }
  switch (type) {
    case 'qrCode': return { ...base, width: 240, height: 240, src: '{{design.qrCode}}' }
    case 'text': return { ...base, height: undefined, text: 'Nuevo texto', fontSize: 42, fontFamily: 'Inter', fill: '#111111' }
    case 'circle': return { id, type, x: 240, y: 240, radius: 100, fill: '{{brand.color1}}' }
    case 'image': return { ...base, height: 320, src: '{{product.image}}', fit: 'contain' }
    case 'repeat': return {
      ...base, width: 800, height: 600, source: '{{inventory.inventoryLists}}',
      columns: 1, gap: 20, rowHeight: 100,
      children: [
        { id: `name-${crypto.randomUUID()}`, type: 'text', x: 0, y: 0, width: 550, text: '{{item.name}}', fontSize: 32, fill: '{{brand.color2}}' },
        { id: `price-${crypto.randomUUID()}`, type: 'text', x: 570, y: 0, width: 230, text: '{{item.price}}', fontSize: 32, align: 'right', fill: '{{brand.color2}}' },
      ],
    }
    default: return { ...base, fill: '{{brand.color1}}', cornerRadius: 16 }
  }
}
