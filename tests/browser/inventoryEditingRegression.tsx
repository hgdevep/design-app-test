import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Item } from '../../src/data/entities/Item'
import type { UpdateItemInput } from '../../src/data/repositories/ItemRepository'
import { EditInventoryPage } from '../../src/ui/pages/InventoryPage/EditInventoryPage'
import '../../src/index.css'

type Patch = Omit<UpdateItemInput, 'negocioId' | 'id'>
const calls: Patch[] = []
const checks: string[] = []
const initial: Item = {
  id: 'item', negocioId: 'business', categoriaId: 'category', tipo: 'PRODUCT',
  categoria: 'Original', name: 'Producto', price: 10, currency: 'USD',
  status: 'ACTIVE', createdAt: '2026-12-10', deletedAt: null,
  characteristics: [{ id: 'feature', productoServicioId: 'item', text: 'Detalle intacto', order: 0, status: 'ACTIVE', createdAt: '2026-12-10', deletedAt: null }],
  images: [{ id: 'image', productoServicioId: 'item', url: 'https://example.com/image.jpg', order: 0, isPrimary: true, status: 'ACTIVE', createdAt: '2026-12-10', deletedAt: null }],
}
let persisted = initial
let finishSave: (() => void) | undefined
let delaySave = false
export function Fixture() {
  const [item, setItem] = useState(initial)
  return <EditInventoryPage item={item} categories={[]} section="general" onBack={() => {}} onAddImages={async () => item} onSave={async (patch) => {
    calls.push(patch)
    if (delaySave) await new Promise<void>((resolve) => { finishSave = resolve })
    persisted = { ...persisted, ...patch, categoria: patch.categoria ?? persisted.categoria } as Item
    setItem(persisted)
    return persisted
  }} />
}
createRoot(document.getElementById('fixture')!).render(<Fixture />)

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))
async function until(predicate: () => boolean) {
  const deadline = Date.now() + 5000
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('Timeout')
    await wait(20)
  }
}
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
function edit(index: number, value: string) {
  const input = document.querySelectorAll<HTMLInputElement>('#fixture input')[index]!
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}
async function run() {
  await until(() => document.querySelectorAll('#fixture input').length === 3)
  await wait(900)
  check(calls.length === 0, 'Abrir el editor no guarda ni modifica datos')
  edit(2, '25')
  await until(() => calls.length === 1)
  check(JSON.stringify(calls[0]) === '{"price":25}', 'Editar precio envía solo el precio')
  await wait(1700)
  check(calls.length === 1, 'La respuesta y los rerenders no repiten el autoguardado')
  check(persisted.characteristics === initial.characteristics && persisted.images === initial.images, 'Características e imágenes se conservan')
  edit(1, 'Nuevo nombre')
  await until(() => calls.length === 2)
  check(JSON.stringify(calls[1]) === '{"name":"Nuevo nombre"}', 'Editar nombre no reenvía precio, categoría o moneda')
  edit(0, 'Nueva categoría')
  await until(() => calls.length === 3)
  check(JSON.stringify(calls[2]) === '{"categoria":"Nueva categoría"}', 'Editar categoría envía solo la categoría')

  delaySave = true
  edit(2, '30')
  await until(() => calls.length === 4 && Boolean(finishSave))
  edit(1, 'Nombre posterior')
  await wait(900)
  check(calls.length === 4, 'Los guardados lentos no se solapan')
  delaySave = false
  finishSave!()
  await until(() => calls.length === 5)
  check(JSON.stringify(calls[4]) === '{"name":"Nombre posterior"}', 'La edición en espera no reescribe campos ya guardados')
  await wait(900)
  check(calls.length === 5 && persisted.price === 30 && persisted.name === 'Nombre posterior', 'El resultado conserva ambas ediciones sin peticiones extra')
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  const result = document.getElementById('results')!
  result.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  result.dataset.passed = 'false'
})
