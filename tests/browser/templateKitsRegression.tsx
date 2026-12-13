import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { DesignTemplate } from '../../src/data/entities/DesignTemplate'
import type { DesignTemplateKit } from '../../src/data/entities/DesignTemplateKit'
import { ManageDesignTemplateKits } from '../../src/data/useCases/ManageDesignTemplateKits'
import { TemplateKitsPanel } from '../../src/ui/pages/AdminEditor/components/TemplateKitsPanel'
import '../../src/index.css'
import '../../src/ui/pages/AdminEditor/AdminEditor.css'

const ids = [
  '01a25699-75a0-7592-b78e-970f28857b7f',
  '11111111-1111-7111-b111-111111111111',
  '33333333-3333-7333-b333-333333333333',
]
const templates: DesignTemplate[] = ids.map((id, index) => ({
  id, name: ['Menú', 'Etiqueta', 'Hablador'][index], categoryId: 'category',
  description: '', hasInventory: false, uniqueProductService: false, modality: 'DIGITAL',
  inventoryType: null, uniqueItemType: null, sampleData: {}, exportConfiguration: null,
  document: { version: 1, width: 100, height: 100, background: '#FFFFFF', layers: [] },
  revision: 1, createdAt: '', updatedAt: '', published: index === 0, previewDocument: null,
}))
let stored: DesignTemplateKit[] = []
let saveCount = 0
let failNext = true
let removeThird = false
const kits = new ManageDesignTemplateKits({
  getAll: async () => structuredClone(stored),
  save: async (input, id) => {
    saveCount++
    if (failNext) { failNext = false; throw new Error('Error simulado. Reintenta sin perder tu selección.') }
    const result = { ...structuredClone(input), id: id ?? '22222222-2222-7222-b222-222222222222', createdAt: '', updatedAt: '' }
    stored = [result]
    return result
  },
})
export function Fixture() {
  const [catalog, setCatalog] = useState(templates)
  return <main className="admin-editor" style={{ height: 'auto', maxWidth: 420 }}>
    <TemplateKitsPanel kits={kits} catalog={catalog} categories={[{ id: 'category', name: 'Impresos', slug: 'impresos' }]}
      catalogLoading={false} catalogError="" onReloadCatalog={() => setCatalog(removeThird ? templates.slice(0, 2) : templates)} />
  </main>
}
createRoot(document.getElementById('fixture')!).render(<Fixture />)

const checks: string[] = []
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function until(check: () => boolean, label: string) {
  const deadline = Date.now() + 5000
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`Timeout: ${label}`)
    await frame()
  }
  await frame()
}
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.trim() === text)!
const field = (text: string) => [...document.querySelectorAll('label.ae-field')].find((node) => node.textContent?.includes(text))!.querySelector('input')!
const checkbox = (text: string) => [...document.querySelectorAll('label.ae-kit-option')].find((node) => node.textContent?.includes(text))!.querySelector('input')!
async function fill(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await frame()
}
async function run() {
  await until(() => document.body.textContent!.includes('Aún no hay kits guardados.'), 'empty catalog')
  check(button('Guardar kit').disabled, 'Un kit vacío no puede guardarse')
  await fill(field('Nombre del kit'), 'Kit gastronómico')
  checkbox('Menú').click()
  await frame()
  check(button('Guardar kit').disabled, 'Una sola plantilla no forma un kit')
  checkbox('Etiqueta').click()
  await frame()
  check(!button('Guardar kit').disabled, 'Dos plantillas habilitan Guardar kit')
  await fill(field('Buscar plantilla'), 'Hablador')
  check(document.querySelectorAll('.ae-kit-option').length === 1, 'La búsqueda filtra las opciones')
  checkbox('Hablador').click()
  await frame()
  await fill(field('Buscar plantilla'), '')
  check(checkbox('Menú').checked && checkbox('Etiqueta').checked && checkbox('Hablador').checked, 'Buscar no descarta la selección')
  button('Guardar kit').click()
  await until(() => document.body.textContent!.includes('Error simulado.'), 'save error')
  check(checkbox('Menú').checked && field('Nombre del kit').value === 'Kit gastronómico', 'Un error conserva nombre y selección')
  button('Guardar kit').click()
  await until(() => stored.length === 1 && Boolean(document.querySelector('[role=status]')), 'save success')
  check(saveCount === 2 && stored[0].templateIds.join() === ids.join(), 'Reintento guarda un único kit con orden y sin duplicados')
  check(button('Guardar kit').disabled, 'El guardado limpia los cambios pendientes')
  checkbox('Etiqueta').click()
  await frame()
  button('Guardar kit').click()
  await until(() => stored[0].templateIds.length === 2 && button('Guardar kit').disabled, 'update')
  check(stored[0].templateIds.join() === [ids[0], ids[2]].join(), 'Editar reemplaza la selección del kit, sin crear otro')
  button('Crear plantilla de kit').click()
  await frame()
  check(field('Nombre del kit').value === '' && !checkbox('Menú').checked, 'Crear inicia un formulario independiente')
  const savedButton = document.querySelector<HTMLButtonElement>('.ae-catalog-open')!
  savedButton.click()
  await frame()
  check(field('Nombre del kit').value === 'Kit gastronómico' && checkbox('Hablador').checked && !checkbox('Etiqueta').checked, 'Reabrir recupera el kit guardado')
  removeThird = true
  button('Actualizar').click()
  await frame()
  check(document.body.textContent!.includes('ya no están disponibles') && button('Guardar kit').disabled, 'Las plantillas eliminadas no desaparecen silenciosamente')
  const remove = [...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.startsWith('Retirar plantilla'))!
  remove.click()
  await frame()
  checkbox('Etiqueta').click()
  await frame()
  button('Guardar kit').click()
  await until(() => stored[0].templateIds.join() === [ids[0], ids[1]].join(), 'replace unavailable')
  check(true, 'Se puede retirar una referencia no disponible y reemplazarla')
  button('Actualizar kits').click()
  await until(() => !button('Actualizar kits').disabled, 'reload kits')
  check(document.querySelectorAll('.ae-catalog-row').length === 1, 'Actualizar mantiene un único kit guardado')
  document.getElementById('results')!.textContent = `PASS ${checks.length}\n${checks.join('\n')}`
}
void run().catch((error) => {
  document.getElementById('results')!.textContent = `FAIL\n${checks.join('\n')}\n${error.stack}`
  console.error(error)
})
