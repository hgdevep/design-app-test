// Open /tests/fontAlignment.browser.html through Vite. This uses the real
// canvas renderer and a delayed Poppins webfont, never any business/database data.
import { createRef } from 'react'
import { createRoot } from 'react-dom/client'
import type Konva from 'konva'
import { EditorCanvas } from '../src/ui/pages/AdminEditor/components/EditorCanvas'
import type { TemplateDocument } from '../src/data/entities/DesignTemplate'

const labels = ['HAMBURGUESAS', 'PERROS CALIENTES', 'POLLO ASADO']
const family = 'CenterRegressionFont'
const stageRef = createRef<Konva.Stage>()
const document: TemplateDocument = {
  version: 1, width: 420, height: 260, background: '#FFFFFF',
  layers: labels.map((text, index) => ({
    id: `parent-${index}`, type: 'group', x: 20, y: index * 80 + 10, width: 380, height: 58,
    children: [
      { id: `banner-${index}`, type: 'rect', x: 0, y: 0, width: 380, height: 58, fill: '#C0776D' },
      { id: `label-${index}`, type: 'text', x: 15, y: 0, width: 350, height: 58,
        text, fontFamily: family, fontStyle: '700', fontSize: 30,
        align: 'center', verticalAlign: 'middle', letterSpacing: 1, fill: '#FFFFFF' },
    ],
  })),
}
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
const texts = () => stageRef.current?.find<Konva.Text>('Text') ?? []
const result = window.document.getElementById('result')!
createRoot(window.document.getElementById('root')!).render(
  <EditorCanvas document={document} sampleData={{}} selectedId={null}
    onSelect={() => undefined} onPatch={() => undefined} stageRef={stageRef} scale={1} preview />,
)

async function run() {
  for (let i = 0; i < 120 && texts().length !== 3; i++) await frame()
  await frame()
  await frame()
  const before = texts()
  if (before.length !== 3) throw new Error('No se crearon los textos de prueba.')
  const oldWidths = before.map((text) => text.getTextWidth())
  const css = await (await fetch('https://fonts.googleapis.com/css2?family=Poppins:wght@700&display=swap')).text()
  const fontUrl = [...css.matchAll(/url\(([^)]+)\)/g)].at(-1)?.[1]
  if (!fontUrl) throw new Error('No se pudo obtener Poppins para la prueba.')
  const face = new FontFace(family, `url(${fontUrl})`, { weight: '700' })
  window.document.fonts.add(face)
  await window.document.fonts.load(`700 30px ${family}`)
  await window.document.fonts.ready
  for (let i = 0; i < 120 && texts()[0] === before[0]; i++) await frame()
  const after = texts()
  if (after[0] === before[0]) throw new Error('No se invalidaron las métricas de la fuente de respaldo.')
  const context = window.document.createElement('canvas').getContext('2d')!
  context.font = `700 30px ${family}`
  context.fontKerning = 'none'
  const checks = after.map((node, index) => {
    const actualWidth = context.measureText(labels[index]).width + labels[index].length
    const cachedWidth = node.getTextWidth()
    const centerError = (actualWidth - cachedWidth) / 2
    if (Math.abs(centerError) > 0.1) throw new Error(`${labels[index]}: desfase de ${centerError}px`)
    if (node.x() !== 15 || node.width() !== 350) throw new Error('Se alteró la geometría para corregir el centrado.')
    return { text: labels[index], errorBefore: (actualWidth - oldWidths[index]) / 2, errorAfter: centerError }
  })
  result.textContent = `3/3 correctos: ${JSON.stringify(checks)}`
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  result.textContent = error instanceof Error ? error.message : String(error)
  result.dataset.passed = 'false'
})
