import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import Konva from 'konva'
import type { DesignTemplate, DesignTemplateInput, TemplateInventoryItem } from '../../src/data/entities/DesignTemplate'
import { ManageDesignTemplates } from '../../src/data/useCases/ManageDesignTemplates'
import { applyCategoryInventory } from '../../src/helpers/templatePublication'
import { createTemplateExportConfiguration } from '../../src/helpers/templateExportConfiguration'
import { AdminEditor } from '../../src/ui/pages/AdminEditor/AdminEditor'
import { ExchangeRateContext } from '../../src/ui/hooks/useExchangeRate'
import '../../src/index.css'

const items: TemplateInventoryItem[] = [{ id: 'product', designCategoryId: 'menus', type: 'PRODUCTO', category: 'Combos',
  name: 'Hamburguesa', price: 5, currency: 'USD', characteristics: [], images: [], order: 0 }]
const config = { hasInventory: true, inventoryType: 'PRODUCTS', uniqueItemType: null } as const
const template: DesignTemplate = {
  ...config, id: 'menu', name: 'Menú de prueba local', description: '', categoryId: 'menus',
  uniqueProductService: false, modality: 'BOTH', published: false, revision: 1, createdAt: '', updatedAt: '',
  previewDocument: null, exportConfiguration: createTemplateExportConfiguration(), sampleData: applyCategoryInventory({}, items, config),
  document: { version: 1, width: 600, height: 800, background: '#111111', layers: [{
    id: 'products', type: 'list', source: '{{product.productWithCategories}}', x: 20, y: 20, width: 560, height: 'auto',
    children: [{ id: 'category-products', type: 'list', source: '{{category.products}}', x: 0, y: 0, width: 560, height: 'auto',
      children: [{ id: 'prices', type: 'group', x: 0, y: 0, width: 300, height: 'auto', layout: 'flow', direction: 'vertical', gap: 4,
        children: [
          { id: 'product-price', type: 'text', x: 0, y: 0, width: 300, text: '{{product.price}}', fontSize: 32, fill: '#ffcc00' },
          { id: 'product-price-local', type: 'text', x: 0, y: 0, width: 300, text: '{{product.priceLocal}}', fontSize: 20, fill: '#ffcc00', hideIfEmpty: true },
        ] }] }],
  }] },
}
const saves: DesignTemplateInput[] = []
let inventoryRequests = 0
const templates = new ManageDesignTemplates({
  getCategories: async () => [{ id: 'menus', name: 'Menús', slug: 'menus' }],
  getAll: async () => [template],
  getPublished: async () => [],
  getInventory: async () => { inventoryRequests++; return items },
  save: async (input) => { saves.push(structuredClone(input)); return { ...template, ...input, revision: 2 } },
  delete: async () => { throw new Error('No deletion allowed') },
  uploadImage: async () => { throw new Error('No uploads allowed') },
  publish: async () => { throw new Error('No publication allowed') },
})
export function Fixture() {
  const [rate, setRate] = useState<number | null>(939.55)
  return <>
    <button id="no-rate" onClick={() => setRate(null)}>Sin tasa de prueba</button>
    <button id="new-rate" onClick={() => setRate(100)}>Cambiar tasa de prueba</button>
    <ExchangeRateContext.Provider value={rate === null ? null : { currency: 'usd', amount: rate }}>
      <AdminEditor templates={templates} />
    </ExchangeRateContext.Provider>
  </>
}
const recoveryKey = 'design-app:admin-editor:recovery:v1'
const originalGet = Storage.prototype.getItem, originalSet = Storage.prototype.setItem, originalRemove = Storage.prototype.removeItem
let reads = 0, writes = 0
Storage.prototype.getItem = function (key) {
  if (key === recoveryKey) { reads++; return null }
  return originalGet.call(this, key)
}
Storage.prototype.setItem = function (key, value) {
  if (key === recoveryKey) { writes++; return }
  originalSet.call(this, key, value)
}
Storage.prototype.removeItem = function (key) {
  if (key !== recoveryKey) originalRemove.call(this, key)
}
const root = createRoot(document.getElementById('fixture')!)
root.render(<Fixture />)
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
const texts = () => Konva.stages.flatMap((stage) => stage.find<Konva.Text>('Text').map((node) => node.text()))
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent === label)!
const checks: string[] = []
async function until(predicate: () => boolean, label: string) {
  const deadline = Date.now() + 5000
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error(`Timeout: ${label}`)
    await frame()
  }
  await frame()
}
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
async function run() {
  await until(() => !!document.querySelector('.ae-catalog-open'), 'catalog')
  ;(document.querySelector('.ae-catalog-open') as HTMLButtonElement).click()
  await until(() => texts().includes('{{product.priceLocal}}'), 'authoring binding')
  check(true, 'Autoría conserva product.priceLocal editable')
  button('Vista previa').click()
  await until(() => texts().includes('Bs. 4.697,75'), 'local price in real AdminEditor preview')
  check(texts().includes('$5.00'), 'Vista previa conserva USD y añade el equivalente en Bs.')
  button('Volver a editar').click()
  await until(() => texts().includes('{{product.priceLocal}}'), 'back to authoring')
  button('Vista previa').click()
  await until(() => texts().includes('Bs. 4.697,75'), 'preview again')
  check(true, 'Alternar autoría y vista previa conserva la conversión')
  const count = saves.length
  document.getElementById('new-rate')!.click()
  await until(() => texts().includes('Bs. 500,00'), 'rate change')
  check(inventoryRequests === 1, 'Actualizar la tasa no vuelve a pedir inventario')
  document.getElementById('no-rate')!.click()
  await until(() => !texts().some((text) => text.startsWith('Bs.')), 'missing rate')
  check(texts().includes('$5.00') && !texts().includes('{{product.priceLocal}}'), 'Sin tasa no aparece una referencia vacía ni un metatag literal')
  await new Promise((resolve) => setTimeout(resolve, 1200))
  check(saves.length === count, 'Cambiar tasa o modo de vista previa no autoguarda importes calculados')
  check(reads === 0 && writes === 0, 'El editor no lee ni guarda JSON de recuperación local')
  check(saves.every((input) => !JSON.stringify(input.sampleData).includes('Bs.')), 'Los datos persistidos no incluyen equivalentes calculados')
}
run().then(() => {
  document.getElementById('results')!.textContent = `PASS (${checks.length})\n${checks.join('\n')}`
  document.documentElement.dataset.testStatus = 'passed'
}).catch((error: unknown) => {
  document.getElementById('results')!.textContent = `FAIL: ${error instanceof Error ? error.stack : String(error)}\n${checks.join('\n')}`
  document.documentElement.dataset.testStatus = 'failed'
}).finally(() => {
  root.unmount()
  Storage.prototype.getItem = originalGet
  Storage.prototype.setItem = originalSet
  Storage.prototype.removeItem = originalRemove
})
