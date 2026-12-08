import { createRef } from 'react'
import { createRoot } from 'react-dom/client'
import type Konva from 'konva'
import { EditorCanvas } from '../src/ui/pages/AdminEditor/components/EditorCanvas'
import { renderTemplateDocument } from '../src/helpers/templateRenderer'
import type { TemplateDocument } from '../src/data/entities/DesignTemplate'

const result = document.getElementById('result')!
const stageRef = createRef<Konva.Stage>()
const source: TemplateDocument = {
  version: 1, width: 500, height: 500, background: '#FFFFFF',
  layers: [{
    id: 'categories', type: 'list', x: 20, y: 20, width: 460, height: 'auto', source: '{{groups}}',
    layout: 'flow', itemTemplateGap: 20, gap: 30,
    children: [{
      id: 'category-header', type: 'group', x: 0, y: 0, width: 460, height: 58,
      children: [
        { id: 'category-banner', type: 'polygon', x: 120, y: 0, width: 220, height: 58, fill: '#ef6418',
          points: [[12, 0], [208, 0], [220, 29], [208, 58], [12, 58], [0, 29]] },
        { id: 'category-title', type: 'text', x: 140, y: 0, width: 180, height: 58,
          text: '{{category.title}}', textTransform: 'uppercase', align: 'center', verticalAlign: 'middle',
          fontSize: 45, fontFamily: 'BannerCaseFont', fill: '#111111' },
      ],
    }, { id: 'next', type: 'text', x: 0, y: 0, width: 460, height: 30, text: 'Productos siguientes', fontSize: 20 }],
  }],
}
const data = { groups: [
  { title: 'Pollo a la brasa', products: [] },
  { title: 'Pollo asado con papas y ensalada', products: [] },
] }
createRoot(document.getElementById('root')!).render(
  <EditorCanvas document={source} sampleData={data} selectedId={null} onSelect={() => undefined}
    onPatch={() => undefined} stageRef={stageRef} scale={1} preview />,
)
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function run() {
  const css = await (await fetch('https://fonts.googleapis.com/css2?family=Anton&display=swap')).text()
  const url = [...css.matchAll(/url\(([^)]+)\)/g)].at(-1)?.[1]
  if (!url) throw new Error('No se pudo cargar la fuente de prueba.')
  const face = new FontFace('BannerCaseFont', `url(${url})`)
  document.fonts.add(face)
  await document.fonts.load('45px BannerCaseFont')
  await document.fonts.ready
  await frame()
  await frame()
  const labels = stageRef.current!.find<Konva.Text>('Text').filter((node) => node.getAttr('sourceId') === 'category-title')
  if (labels.length !== 2) throw new Error('No se dibujaron los encabezados.')
  for (const label of labels) {
    const parent = label.getParent()!
    const background = parent.findOne((node: Konva.Node) => node.getAttr('sourceId') === 'category-banner')!
    const titleBox = label.getClientRect({ relativeTo: parent })
    const box = background.getClientRect({ relativeTo: parent })
    if (titleBox.y < box.y - 1 || titleBox.y + titleBox.height > box.y + box.height + 1) throw new Error('El texto salió del fondo en el editor.')
  }
  for (const fontScale of [1, 1.5]) {
    document.getElementById('svg')!.innerHTML = renderTemplateDocument(source, data, { fontScale })
    await frame()
    const svg = document.querySelector('#svg svg')!
    const backgrounds = [...svg.querySelectorAll('polygon')]
    const labels = [...svg.querySelectorAll('text')].filter((_, index) => index % 2 === 0)
    for (const [index, label] of labels.entries()) {
      const title = label.getBoundingClientRect()
      const background = backgrounds[index].getBoundingClientRect()
      if (title.top < background.top - 1 || title.bottom > background.bottom + 1 || title.left < background.left - 1 || title.right > background.right + 1) {
        throw new Error(`Título fuera del banner en el diseño del cliente, escala ${fontScale}.`)
      }
    }
  }
  result.textContent = 'Correcto: títulos dentro del banner en Konva y en SVG de cliente, con letra normal y ampliada.'
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  result.textContent = error instanceof Error ? error.message : String(error)
  result.dataset.passed = 'false'
})
