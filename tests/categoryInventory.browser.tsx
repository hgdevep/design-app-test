// Real editor + in-memory repository. No Supabase writes or real draft writes.
import { createRoot } from 'react-dom/client'
import { AdminEditor } from '../src/ui/pages/AdminEditor/AdminEditor'
import { ManageDesignTemplates } from '../src/data/useCases/ManageDesignTemplates'
import type { DesignTemplateInput, TemplateInventoryItem } from '../src/data/entities/DesignTemplate'

const result = document.getElementById('result')!
const draft: DesignTemplateInput = {
  name: 'Prueba de categorías', description: '', categoryId: 'A', modality: 'DIGITAL',
  hasInventory: true, uniqueProductService: false, inventoryType: 'BOTH', uniqueItemType: null,
  document: { version: 1, width: 500, height: 500, background: '#FFFFFF', layers: [] },
  sampleData: { brand: { name: 'Prueba', color0: '#000000' }, assets: { headerLeft: 'data:image/png;base64,abc' } },
  exportConfiguration: null,
}
draft.document.layers = [{ id: 'preview', type: 'image', src: '{{assets.headerLeft}}', x: 0, y: 0, width: 100, height: 100 }]
const originalRemove = Storage.prototype.removeItem
Storage.prototype.removeItem = function (key) {
  if (key !== 'design-app:admin-editor:recovery:v1') originalRemove.call(this, key)
}
const requests: Array<{ category: string; resolve: (items: TemplateInventoryItem[]) => void }> = []
const saves: DesignTemplateInput[] = []
const repository = new ManageDesignTemplates({
  getCategories: async () => [{ id: 'A', name: 'Categoría A', slug: 'a' }, { id: 'B', name: 'Categoría B', slug: 'b' }],
  getAll: async () => [{ ...draft, id: 'draft-id', revision: 1, published: false, previewDocument: null, createdAt: '', updatedAt: '' }],
  getPublished: async () => [],
  delete: async () => { throw new Error('No deletion allowed') },
  uploadImage: async () => { throw new Error('No uploads allowed') },
  publish: async () => { throw new Error('No publication allowed') },
  getInventory: (category: string) => new Promise<TemplateInventoryItem[]>((resolve) => requests.push({ category, resolve })),
  save: async (input: DesignTemplateInput) => {
    saves.push(input)
    return { ...input, id: 'draft-id', revision: saves.length, published: false, previewDocument: null, createdAt: '', updatedAt: '' }
  },
})
createRoot(document.getElementById('root')!).render(<AdminEditor templates={repository} />)
const waitUntil = async (condition: () => boolean) => {
  for (let i = 0; i < 500; i++) {
    if (condition()) return
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('Timeout esperando el resultado de la prueba.')
}
const item = (category: string): TemplateInventoryItem => ({
  id: category, designCategoryId: category, type: 'PRODUCTO', category: 'Productos',
  name: `Producto ${category}`, price: 10, currency: 'USD', characteristics: ['Característica'],
  images: [], order: 0,
})
async function run() {
  await waitUntil(() => Boolean(document.querySelector('.ae-catalog-open')))
  document.querySelector<HTMLButtonElement>('.ae-catalog-open')!.click()
  await waitUntil(() => requests.length === 1)
  const category = [...document.querySelectorAll<HTMLSelectElement>('.ae-field select')]
    .find((select) => select.parentElement?.textContent?.includes('Categoría de diseño'))!
  category.value = 'B'
  category.dispatchEvent(new Event('change', { bubbles: true }))
  await waitUntil(() => requests.length === 2)
  requests[1].resolve([item('B')])
  requests[0].resolve([item('A')])
  await waitUntil(() => saves.length > 0)
  if ((saves.at(-1)?.sampleData.product as { productList?: Array<{ title: string }> })?.productList?.[0]?.title !== 'Producto B') {
    throw new Error('Una respuesta obsoleta reemplazó el inventario de la categoría actual.')
  }
  ;[...document.querySelectorAll('button')].find((button) => button.textContent === 'Vista previa')!.click()
  await waitUntil(() => Boolean(document.querySelector('input[type="color"]')))
  const color = document.querySelector<HTMLInputElement>('input[type="color"]')!
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(color, '#123456')
  color.dispatchEvent(new Event('input', { bubbles: true }))
  color.dispatchEvent(new Event('change', { bubbles: true }))
  await waitUntil(() => (saves.at(-1)?.sampleData.brand as { color0?: string })?.color0 === '#123456')
  if (requests.length !== 2) throw new Error('Cambiar un color volvió a consultar el catálogo.')
  if ((saves.at(-1)!.sampleData.assets as { headerLeft: string }).headerLeft !== ''
    || !document.querySelector<HTMLInputElement>('.ae-asset-field input[value="Imagen cargada"]')) {
    throw new Error('La imagen de preview debe permanecer en memoria y no incluirse en el autoguardado.')
  }
  result.textContent = 'Correcto: respuesta antigua ignorada, inventario de B, imagen local conservada y ningún refetch al cambiar color.'
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  result.textContent = error instanceof Error ? error.message : String(error)
  result.dataset.passed = 'false'
}).finally(() => { Storage.prototype.removeItem = originalRemove })
