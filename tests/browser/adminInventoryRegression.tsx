import { createRef, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type Konva from 'konva'
import type { TemplateData, TemplateDocument } from '../../src/data/entities/DesignTemplate'
import { configureTemplateInventory } from '../../src/helpers/templatePublication'
import { EditorCanvas } from '../../src/ui/pages/AdminEditor/components/EditorCanvas'
import { InventoryLimitsFields } from '../../src/ui/pages/AdminEditor/components/InventoryLimitsFields'
import { PreviewDataPanel } from '../../src/ui/pages/AdminEditor/components/PreviewDataPanel'
import { useEditorHistory } from '../../src/ui/pages/AdminEditor/hooks/useEditorHistory'
import '../../src/ui/pages/AdminEditor/AdminEditor.css'

const config = { hasInventory: true, inventoryType: 'BOTH', uniqueItemType: null } as const
const initial: TemplateDocument = {
  version: 1, width: 800, height: 600, background: '#FFFFFF',
  layers: [
    { id: 'services', type: 'list', source: '{{service.serviceList}}', x: 10, y: 10, width: 380, height: 'auto',
      children: [{ id: 'service-title', type: 'text', x: 0, y: 0, width: 380, text: '{{service.title}}', fontSize: 24 }] },
    { id: 'products', type: 'list', source: '{{product.productList}}', x: 410, y: 10, width: 380, height: 'auto',
      children: [{ id: 'product-title', type: 'text', x: 0, y: 0, width: 380, text: '{{product.title}}', fontSize: 24 }] },
  ],
}
const initialData: TemplateData = configureTemplateInventory({
  service: { serviceLists: Array.from({ length: 5 }, (_, index) => ({ name: `Servicio ${index + 1}`, title: `Servicio ${index + 1}`, price: '$10.00' })) },
  product: { productList: Array.from({ length: 4 }, (_, index) => ({ name: `Producto ${index + 1}`, title: `Producto ${index + 1}`, price: '$5.00' })) },
}, config)
const stageRef = createRef<Konva.Stage>()
let state: { document: TemplateDocument; data: TemplateData }
export function Fixture() {
  const history = useEditorHistory()
  const reset = history.reset
  const [data, setData] = useState(initialData)
  const [preview, setPreview] = useState(true)
  useLayoutEffect(() => { reset(initial) }, [reset])
  const document = history.document
  useLayoutEffect(() => {
    if (document) state = { document, data }
  }, [document, data])
  if (!document) return null
  return <main className="admin-editor" style={{ height: 'auto' }}>
    <div style={{ display: 'flex', alignItems: 'start' }}>
      <section style={{ width: 280 }}>
        <h2>Configuración</h2>
        <InventoryLimitsFields value={document.inventoryLimits} inventoryType="BOTH"
          onChange={(inventoryLimits) => history.commit({ ...document, inventoryLimits })} />
        <button id="undo" disabled={!history.canUndo} onClick={history.undo}>Deshacer</button>
        <button id="redo" disabled={!history.canRedo} onClick={history.redo}>Rehacer</button>
        <button id="preview" onClick={() => setPreview(!preview)}>{preview ? 'Editar' : 'Vista previa'}</button>
      </section>
      <EditorCanvas document={document} sampleData={data} preview={preview} stageRef={stageRef} scale={0.7}
        selectedId={null} onSelect={() => {}} onPatch={() => {}} />
      <aside style={{ width: 320 }}>
        <PreviewDataPanel document={document} data={data} onChange={setData} hasInventory
          inventoryLoading={false} inventoryError="" canLoadInventory={false} onReloadInventory={() => {}} />
      </aside>
    </div>
  </main>
}
createRoot(document.getElementById('fixture')!).render(<Fixture />)

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function until(check: () => boolean, label: string) {
  const deadline = Date.now() + 5000
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Timeout: ${label}`)
    await frame()
  }
  await frame()
}
const checks: string[] = []
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
const texts = (sourceId: string) => stageRef.current?.find<Konva.Text>('Text').filter((node) => node.getAttr('sourceId') === sourceId).map((node) => node.text()) ?? []
const limitField = (name: string) => [...document.querySelectorAll('label')].find((label) => label.textContent!.startsWith(name))!.querySelector('input')!
async function fill(input: HTMLInputElement, value: string) {
  input.focus()
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await frame()
  input.blur()
  // Background Chromium tabs may not emit native focus events.
  input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  await frame()
}
async function run() {
  await until(() => texts('service-title').length === 5, 'initial services')
  check(texts('service-title')[0] === 'Servicio 1', 'El source service.serviceList muestra servicios de service.serviceLists')
  check(texts('product-title').length === 4, 'Sin máximos se muestran todos los añadidos')
  await fill(limitField('Máximo de servicios'), '3')
  await until(() => texts('service-title').length === 3, 'max services')
  check(texts('product-title').length === 4, 'Máximo de servicios no limita productos')
  check(((state.data.service as TemplateData).serviceList as TemplateData[]).length === 5, 'El máximo no elimina datos de prueba')
  check(document.querySelectorAll('.ae-preview-item-label').length === 9, 'El panel conserva elementos fuera del máximo')
  await fill(limitField('Máximo de productos'), '2')
  await until(() => texts('product-title').length === 2, 'max products')
  check(texts('service-title').length === 3, 'Máximos de productos y servicios independientes')
  document.getElementById('undo')!.click()
  await until(() => texts('product-title').length === 4, 'undo')
  check(texts('service-title').length === 3, 'Deshacer restaura el máximo anterior')
  document.getElementById('redo')!.click()
  await until(() => texts('product-title').length === 2, 'redo')
  check(true, 'Rehacer recupera el máximo')
  const item = [...document.querySelectorAll('.ae-preview-item')].find((entry) => entry.textContent!.includes('Servicio 4'))!
  await fill(item.querySelector('input')!, 'Servicio editado')
  await until(() => ((state.data.service as TemplateData).serviceList as TemplateData[])[3].name === 'Servicio editado', 'edit service')
  check(((state.data.service as TemplateData).serviceLists as TemplateData[])[3].title === 'Servicio editado', 'Editar servicios sincroniza ambos alias')
  await fill(limitField('Máximo de servicios'), '')
  await until(() => texts('service-title').length === 5, 'remove services max')
  check(texts('service-title').includes('Servicio editado'), 'Quitar máximo recupera todos los servicios y sus ediciones')
  await fill(limitField('Máximo de productos'), '')
  await until(() => texts('product-title').length === 4, 'remove products max')
  check(true, 'Vacío restaura todos los productos')
  await fill(limitField('Máximo de servicios'), '2.5')
  check(state.document.inventoryLimits?.services == null && limitField('Máximo de servicios').value === '', 'No se aceptan máximos fraccionarios')
  await fill(limitField('Máximo de servicios'), '0')
  check(state.document.inventoryLimits?.services == null, 'No se acepta cero como máximo')
  document.getElementById('preview')!.click()
  await until(() => texts('service-title').every((text) => text === '{{service.title}}'), 'authoring')
  check(texts('service-title').length === 5, 'Edición conserva el listado y los bindings')
  document.getElementById('preview')!.click()
  await until(() => texts('service-title').includes('Servicio editado'), 'preview again')
  check(true, 'Volver a preview mantiene el inventario editado')
  const clear = [...document.querySelectorAll('button')].find((button) => button.textContent === 'Limpiar vista previa')!
  clear.click()
  await until(() => texts('service-title').length === 0, 'clear')
  check(texts('product-title').length === 0, 'Limpiar elimina ambos listados sin datos fantasma')
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  const result = document.getElementById('results')!
  result.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  result.dataset.passed = 'false'
})
