import { createRef, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type Konva from 'konva'
import type { TemplateDocument, TemplateLayer } from '../../src/data/entities/DesignTemplate'
import { mapTemplateLayer } from '../../src/helpers/templateDocument'
import { EditorCanvas } from '../../src/ui/pages/AdminEditor/components/EditorCanvas'
import { useEditorHistory } from '../../src/ui/pages/AdminEditor/hooks/useEditorHistory'

const initial: TemplateDocument = {
  version: 1, width: 640, height: 480, background: '#FFFFFF', layers: [
    { id: 'background', type: 'rect', x: 0, y: 0, width: 640, height: 480, fill: '#FFFFFF' },
    { id: 'service-list', type: 'list', source: '{{service.serviceList}}', x: 20, y: 20, width: 300, height: 200, rowHeight: 60,
      children: [{ id: 'service-title', type: 'text', x: 10, y: 10, width: 280, height: 30, fontSize: 24, text: '{{service.title}}' }] },
    { id: 'decoration-group', type: 'group', x: 360, y: 20, width: 200, height: 100,
      children: [{ id: 'group-title', type: 'text', x: 10, y: 10, width: 180, height: 30, fontSize: 24, text: 'Grupo' }] },
    { id: 'service-repeat', type: 'repeat', source: '{{service.serviceLists}}', x: 360, y: 180, width: 200, height: 140, rowHeight: 50,
      children: [{ id: 'repeat-title', type: 'text', x: 10, y: 10, width: 180, height: 30, fontSize: 24, text: '{{service.title}}' }] },
    { id: 'product-prices', type: 'group', x: 20, y: 300, width: 300, height: 'auto', layout: 'flow', direction: 'vertical', gap: 4,
      children: [
        { id: 'product-price', type: 'text', x: 0, y: 0, width: 300, fontSize: 24, text: '{{product.price}}' },
        { id: 'product-price-local', type: 'text', x: 0, y: 0, width: 300, fontSize: 18, text: '{{product.priceLocal}}', hideIfEmpty: true },
      ] },
  ],
}
const sampleData = { service: { serviceLists: [{ title: 'Consulta' }, { title: 'Lectura' }] }, product: { price: '$1.00', priceLocal: 'Bs. 939,55' } }
const stageRef = createRef<Konva.Stage>()
let state: { document: TemplateDocument; selectedId: string | null }
export function Fixture() {
  const history = useEditorHistory()
  const reset = history.reset
  const [preview, setPreview] = useState(false)
  const [selectedId, onSelect] = useState<string | null>(null)
  useLayoutEffect(() => { reset(initial) }, [reset])
  const document = history.document
  useLayoutEffect(() => {
    if (document) state = { document, selectedId }
  }, [document, selectedId])
  if (!document) return null
  const patch = (id: string, changes: Partial<TemplateLayer>) => history.commit((current) => ({ ...current, layers: mapTemplateLayer(current.layers, id, changes) }))
  return <>
    <nav>{['service-list', 'service-title', 'decoration-group', 'group-title', 'service-repeat', 'product-price-local', 'background'].map((id) => <button key={id} id={`select-${id}`} onClick={() => onSelect(id)}>{id}</button>)}</nav>
    <button id="mode" onClick={() => setPreview(!preview)}>{preview ? 'Volver a editar' : 'Vista previa'}</button>
    <button id="undo" onClick={history.undo}>Deshacer</button>
    <button id="redo" onClick={history.redo}>Rehacer</button>
    <button id="lock-list" onClick={() => patch('service-list', { locked: !document.layers[1].locked })}>Bloquear/desbloquear</button>
    <EditorCanvas document={document} sampleData={sampleData} preview={preview} stageRef={stageRef} scale={0.8}
      selectedId={selectedId} onSelect={onSelect} onPatch={patch} />
  </>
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
const node = (id: string) => stageRef.current!.findOne((candidate: Konva.Node) => candidate.getAttr('sourceId') === id)!
const source = (id: string): TemplateLayer => {
  const find = (layers: TemplateLayer[]): TemplateLayer | undefined => {
    for (const layer of layers) {
      if (layer.id === id) return layer
      const nested = layer.children && find(layer.children)
      if (nested) return nested
    }
  }
  return find(state.document.layers)!
}
async function select(id: string) {
  document.getElementById(`select-${id}`)!.click()
  await until(() => state.selectedId === id, `select ${id}`)
}
async function dragOverText(textId: string, dx: number, dy: number) {
  const stage = stageRef.current!
  stage.draw()
  const text = node(textId)
  const start = text.getAbsoluteTransform().point({ x: 20, y: 15 })
  const bounds = stage.content.getBoundingClientRect()
  const point = { clientX: bounds.left + start.x, clientY: bounds.top + start.y }
  stage.content.dispatchEvent(new MouseEvent('mousedown', { ...point, bubbles: true, button: 0, buttons: 1 }))
  window.dispatchEvent(new MouseEvent('mousemove', { clientX: point.clientX + dx * 0.8, clientY: point.clientY + dy * 0.8, bubbles: true, buttons: 1 }))
  await frame()
  window.dispatchEvent(new MouseEvent('mouseup', { clientX: point.clientX + dx * 0.8, clientY: point.clientY + dy * 0.8, bubbles: true, button: 0, buttons: 0 }))
  await frame()
}
async function run() {
  await until(() => Boolean(stageRef.current?.findOne('#service-list')), 'canvas')
  for (const mode of ['edición', 'vista previa']) {
    await select('service-list')
    const before = structuredClone(source('service-list'))
    check(node('service-list').draggable(), `Listado seleccionado arrastrable en ${mode}`)
    check(!node('service-title').draggable(), `Los textos no capturan el arrastre del listado en ${mode}`)
    await dragOverText('service-title', 40, 30)
    await until(() => source('service-list').x === before.x + 40, `drag list ${mode}`)
    check(source('service-list').y === before.y + 30, `Puntero sobre texto mueve todo el listado en ${mode}`)
    check(JSON.stringify(source('service-list').children) === JSON.stringify(before.children), `No modifica las posiciones internas en ${mode}`)
    check(source('service-list').source === before.source, `Conserva el binding del listado en ${mode}`)
    document.getElementById('undo')!.click()
    await until(() => source('service-list').x === before.x, 'undo drag')
    document.getElementById('redo')!.click()
    await until(() => source('service-list').x === before.x + 40, 'redo drag')
    check(true, `Arrastre compatible con deshacer/rehacer en ${mode}`)
    if (mode === 'edición') { document.getElementById('mode')!.click(); await frame() }
  }
  const rows = node('service-list').find<Konva.Group>('Group').filter((group) => group.id().includes(':row:'))
  check(rows.length > 0 && rows.every((group) => !group.draggable()), 'Los wrappers de filas generadas no son arrastrables')
  await select('service-title')
  check(node('service-title').draggable() && !node('service-list').draggable(), 'Seleccionar una hija vuelve a habilitar su edición individual')
  for (const [id, textId] of [['decoration-group', 'group-title'], ['service-repeat', 'repeat-title']]) {
    await select(id)
    const before = structuredClone(source(id))
    await dragOverText(textId, 20, 15)
    await until(() => source(id).x === before.x + 20, `drag ${id}`)
    check(source(id).y === before.y + 15 && JSON.stringify(source(id).children) === JSON.stringify(before.children), `También mueve ${id} como bloque`)
  }
  await select('product-price-local')
  const pricePosition = { x: node('product-price-local').x(), y: node('product-price-local').y() }
  await dragOverText('product-price-local', 25, 15)
  await until(() => source('product-price-local').positionOffsetX === 25, 'drag local price inside flow')
  check(source('product-price-local').positionOffsetY === 15, 'Precio local guarda desplazamiento sin perderlo en el flujo')
  check(node('product-price-local').x() === pricePosition.x + 25 && node('product-price-local').y() === pricePosition.y + 15, 'Precio local se puede mover independientemente debajo del precio original')
  check(source('product-price-local').text === '{{product.priceLocal}}' && !source('product-price').positionOffsetX, 'Mover el precio local no congela su variable ni mueve el precio original')
  document.getElementById('mode')!.click()
  await frame()
  check(node('product-price-local').x() === pricePosition.x + 25, 'El desplazamiento local sobrevive al cambiar de preview a autoría')
  await select('service-list')
  document.getElementById('lock-list')!.click()
  await until(() => Boolean(source('service-list').locked), 'lock')
  check(!node('service-list').draggable() && !node('service-title').draggable(), 'El bloqueo del listado impide arrastrarlo y arrastrar sus hijas')
  check(stageRef.current!.findOne<Konva.Transformer>('Transformer')!.nodes().length === 0, 'Listado bloqueado sin transformación activa')
  await select('service-title')
  check(stageRef.current!.findOne<Konva.Transformer>('Transformer')!.nodes().length === 0, 'Una hija seleccionada tampoco puede transformar un listado bloqueado')
  await select('service-list')
  document.getElementById('lock-list')!.click()
  await until(() => node('service-list').draggable(), 'unlock')
  check(true, 'Desbloquear restaura el arrastre')
  await select('background')
  check(!node('background').draggable(), 'El fondo permanece fijo')
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  const result = document.getElementById('results')!
  result.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  result.dataset.passed = 'false'
})
