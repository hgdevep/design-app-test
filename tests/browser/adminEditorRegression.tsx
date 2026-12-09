import { createRef, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type Konva from 'konva'
import type { TemplateData, TemplateDocument, TemplateLayer } from '../../src/data/entities/DesignTemplate'
import { mapTemplateLayer } from '../../src/helpers/templateDocument'
import { renderTemplateDocument } from '../../src/helpers/templateRenderer'
import { EditorCanvas } from '../../src/ui/pages/AdminEditor/components/EditorCanvas'
import { LayerInspector } from '../../src/ui/pages/AdminEditor/components/LayerInspector'
import { PreviewDataPanel } from '../../src/ui/pages/AdminEditor/components/PreviewDataPanel'
import '../../src/ui/pages/AdminEditor/AdminEditor.css'

const image = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect x="20" y="20" width="60" height="60" fill="#aa8833"/></svg>')}`
const initial: TemplateDocument = {
  version: 1, width: 400, height: 400, background: '#FFFFFF', layers: [
    { id: 'celestial', type: 'image', x: 10, y: 10, width: 100, height: 100, src: image, tint: '{{brand.color1}}', opacity: 0.8 },
    { id: 'tarot', type: 'image', x: 120, y: 10, width: 100, height: 100, src: '{{assets.tarotIllustration}}' },
    { id: 'group', type: 'group', x: 10, y: 130, width: 300, height: 100, children: [
      { id: 'botanical', type: 'image', x: 0, y: 0, width: 100, height: 100, src: '{{ assets.decorations.botanicalLeft }}' },
    ] },
    { id: 'logo', type: 'image', x: 230, y: 10, width: 100, height: 100, src: '{{brand.logoUrl}}' },
  ],
}
const stageRef = createRef<Konva.Stage>()
let state: { document: TemplateDocument; data: TemplateData }
let setDocument: (document: TemplateDocument) => void
export function Fixture() {
  const [document, updateDocument] = useState(initial)
  const [data, setData] = useState<TemplateData>({
    brand: { color1: '#9361E8', titleFont: 'Cinzel Decorative', subtitleFont: 'Inter', bodyFont: 'Inter' },
    assets: { tarotIllustration: '', decorations: { botanicalLeft: image } },
  })
  const [preview, setPreview] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  useLayoutEffect(() => {
    state = { document, data }
    setDocument = updateDocument
  }, [document, data])
  const patch = (id: string, patch: Partial<TemplateLayer>) => updateDocument((current) => ({ ...current, layers: mapTemplateLayer(current.layers, id, patch) }))
  const selected = document.layers.find((layer) => layer.id === selectedId)
  return <main className="admin-editor" style={{ height: 'auto', minHeight: 500 }}>
    <button id="toggle-preview" onClick={() => setPreview(!preview)}>{preview ? 'Editar' : 'Vista previa'}</button>
    <div style={{ display: 'flex', alignItems: 'start' }}>
      <EditorCanvas document={document} sampleData={data} selectedId={selectedId} onSelect={setSelectedId} onPatch={patch} stageRef={stageRef} scale={1} preview={preview} />
      <aside style={{ width: 320 }}>
        {selected && <LayerInspector layer={selected} document={document} sampleData={data} onPatch={(changes) => patch(selected.id, changes)} onDelete={() => {}} onDuplicate={() => {}} onAlign={() => {}} onImageUpload={() => {}} />}
      </aside>
      <aside style={{ width: 320 }}>
        <PreviewDataPanel document={document} data={data} onChange={setData} hasInventory={false}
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
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
const checks: string[] = []
const node = (id: string) => stageRef.current!.findOne<Konva.Group>((entry: Konva.Node) => entry.getAttr('sourceId') === id)!
const uploads = () => [...document.querySelectorAll<HTMLInputElement>('.ae-asset-field input[type=file]')]
const slot = (name: string) => uploads().find((input) => input.closest('.ae-asset-field')!.textContent!.includes(name))!
async function upload(name: string) {
  const transfer = new DataTransfer()
  transfer.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="30"/></svg>'], 'asset.svg', { type: 'image/svg+xml' }))
  const input = slot(name)
  input.files = transfer.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await until(() => input.closest('.ae-asset-field')!.textContent!.includes('Quitar'), `upload ${name}`)
}
function pixel(canvas: HTMLCanvasElement, x: number, y: number) {
  return [...canvas.getContext('2d')!.getImageData(x, y, 1, 1).data]
}
async function run() {
  await until(() => Boolean(stageRef.current && node('celestial')?.findOne('Image')), 'canvas image')
  const placeholders = stageRef.current!.find<Konva.Text>('Text').map((entry) => entry.text())
  check(placeholders.includes('{{assets.tarotIllustration}}'), 'Asset sin datos visible con su tag en edición')
  check(placeholders.includes('{{ assets.decorations.botanicalLeft }}'), 'Asset anidado con imagen cargada conserva el tag')
  check(node('tarot').findOne<Konva.Rect>('Rect')!.stroke() === '#9361E8', 'Placeholder con borde morado')
  check(uploads().length === 3 && !document.querySelector('.ae-asset-field')!.parentElement!.textContent!.includes('headerLeft'), 'Slots dinámicos sin headerLeft/headerRight/footerTexture fijos')
  const painted = node('celestial').findOne<Konva.Image>('Image')!.image() as HTMLCanvasElement
  check(pixel(painted, 50, 50).join() === '147,97,232,255', 'Tint de marca aplicado a los píxeles del SVG')
  check(pixel(painted, 5, 5)[3] === 0, 'Tint conserva la transparencia')
  await upload('tarotIllustration')
  check(String((state.data.assets as TemplateData).tarotIllustration).startsWith('data:image/svg+xml'), 'Subida asociada al asset detectado')
  document.getElementById('toggle-preview')!.click()
  await until(() => Boolean(node('tarot').findOne('Image')), 'preview asset')
  check(node('tarot').draggable(), 'Vista previa permite arrastrar')
  node('celestial').fire('click', {}, true)
  await until(() => stageRef.current!.findOne<Konva.Transformer>('Transformer')!.nodes().length === 1, 'selection')
  check(stageRef.current!.findOne<Konva.Transformer>('Transformer')!.nodes()[0] === node('celestial'), 'Vista previa permite seleccionar y transformar')
  node('celestial').position({ x: 35, y: 45 })
  node('celestial').fire('dragend', {}, true)
  await until(() => state.document.layers[0].x === 35, 'drag commit')
  check(state.document.layers[0].y === 45 && state.document.layers[0].src === image && state.document.layers[0].tint === '{{brand.color1}}', 'Mover persiste geometría sin reemplazar bindings')
  document.getElementById('toggle-preview')!.click()
  await until(() => Boolean(node('tarot').findOne('Text')), 'edit placeholder')
  check(node('tarot').findOne<Konva.Text>('Text')!.text() === '{{assets.tarotIllustration}}', 'Volver a edición restaura el tag después de subir')
  const fields = [...document.querySelectorAll('label.ae-field')]
  const tint = fields.find((label) => label.textContent!.includes('Vincular color de marca'))!.querySelector('select')!
  tint.value = '{{brand.color2}}'
  tint.dispatchEvent(new Event('change', { bubbles: true }))
  await until(() => state.document.layers[0].tint === '{{brand.color2}}', 'tint selector')
  check(true, 'Inspector permite vincular tint a otro color de marca')
  const css = [...document.querySelectorAll<HTMLLinkElement>('link[rel=stylesheet]')].find((link) => link.href.includes('Cinzel'))
  check(css?.href.includes('Cinzel+Decorative:wght@400;700;900'), 'Cinzel Decorative solicita solo pesos válidos')

  // Check the shared renderer's actual pixels, not only its SVG strings.
  const svg = renderTemplateDocument(initial, { brand: { color1: '#9361E8' } })
  const finalImage = new Image()
  finalImage.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  await finalImage.decode()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 400
  canvas.getContext('2d')!.drawImage(finalImage, 0, 0)
  const rgba = pixel(canvas, 60, 60)
  check(Math.abs(rgba[0] - 169) <= 1 && Math.abs(rgba[1] - 129) <= 1 && Math.abs(rgba[2] - 237) <= 1, 'Renderer final aplica tint y opacidad')
  check(pixel(canvas, 15, 15).join() === '255,255,255,255', 'Renderer final conserva huecos transparentes')
  setDocument({ ...initial, layers: [] })
  await until(() => uploads().length === 0, 'remove unused slots')
  check(true, 'Cambiar template elimina slots no usados, incluido brand.logoUrl')
  setDocument(initial)
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  const result = document.getElementById('results')!
  result.textContent = `${checks.length} correctos antes del error:\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  result.dataset.passed = 'false'
})
