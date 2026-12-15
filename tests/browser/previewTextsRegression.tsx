import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Dispatch, SetStateAction } from 'react'
import type { TemplateData, TemplateDocument } from '../../src/data/entities/DesignTemplate'
import { mapTemplateLayer, parseTemplateDocument } from '../../src/helpers/templateDocument'
import { renderTemplateDocument } from '../../src/helpers/templateRenderer'
import { PreviewDataPanel } from '../../src/ui/pages/AdminEditor/components/PreviewDataPanel'
import '../../src/index.css'
import '../../src/ui/pages/AdminEditor/AdminEditor.css'

const original = parseTemplateDocument({ width: 600, height: 800, layers: [
  { id: 'title', type: 'text', text: '{{ text.title }}', x: 0, y: 0 },
  { id: 'group', type: 'group', x: 0, y: 100, children: [
    { id: 'p10', type: 'text', text: '{{text.paragraph10}}', x: 0, y: 0 },
    { id: 'p0', type: 'text', text: '{{text.paragraph0}}', x: 0, y: 80 },
    { id: 'p2', type: 'text', text: '{{text.paragraph2}} / {{text.paragraph0}}', x: 0, y: 160 },
  ] },
  { id: 'fixed', type: 'text', text: 'Literal sin variable', x: 0, y: 500 },
] })
let latestData: TemplateData = {}
let latestDocument = original
let changeDocument: Dispatch<SetStateAction<TemplateDocument>>
export function Harness() {
  const [data, setData] = useState<TemplateData>({ 'text.title': 'Título guardado', text: { paragraph0: 'Ejemplo cero', paragraph10: 'Ejemplo diez' },
    brand: { name: 'Marca', contactInfo: 'Dato antiguo', subtitle: 'Subtítulo antiguo' }, category: { title: 'Categoría antigua' }, tpl: { mainTitle: 'Título antiguo' } })
  const [document, setDocument] = useState(original)
  useEffect(() => { latestData = data; latestDocument = document; changeDocument = setDocument }, [data, document])
  return <div className="admin-editor"><PreviewDataPanel data={data} document={document} onChange={setData}
    hasInventory={false} inventoryLoading={false} inventoryError="" canLoadInventory={false} onReloadInventory={() => undefined} />
    <div id="artwork" dangerouslySetInnerHTML={{ __html: renderTemplateDocument(document, data) }} /></div>
}
const root = createRoot(document.getElementById('fixture')!)
root.render(<Harness />)
const checks: string[] = []
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function until(predicate: () => boolean) {
  const end = Date.now() + 4000
  while (!predicate()) { if (Date.now() > end) throw new Error('Timeout'); await frame() }
  await frame()
}
const section = (title: string) => [...document.querySelectorAll<HTMLElement>('.ae-preview-section')].find((node) => node.querySelector('strong')?.textContent === title)!
const labels = (title: string) => [...section(title).querySelectorAll('.ae-field > span')].map((node) => node.textContent)
const check = (value: unknown, label: string) => { if (!value) throw new Error(label); checks.push(label) }
async function change(label: string, value: string) {
  const field = [...section('Textos').querySelectorAll('label')].find((node) => node.querySelector('span')?.textContent === label)!.querySelector<HTMLInputElement | HTMLTextAreaElement>('input,textarea')!
  const prototype = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(field, value)
  field.dispatchEvent(new Event('input', { bubbles: true }))
  await frame()
  field.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  await frame()
}
async function run() {
  await until(() => Boolean(section('Textos')))
  check(JSON.stringify(labels('Marca y colores')) === '["Nombre de la marca"]'
    && section('Marca y colores').querySelectorAll('input[type=color]').length === 3, 'Marca y colores solo contiene nombre y tres colores')
  check(JSON.stringify(labels('Textos')) === '["Título","Párrafo 0","Párrafo 2","Párrafo 10"]', 'Textos muestra solo variables presentes, sin duplicados y con orden numérico')
  check(section('Textos').querySelectorAll('textarea').length === 3, 'Los párrafos admiten varias líneas')
  check(section('Textos').textContent!.includes('{{text.paragraph10}}'), 'Cada campo identifica su variable exacta')
  await change('Título', 'Título de ejemplo editado')
  await change('Párrafo 0', 'Primera línea\nSegunda línea')
  check(latestData['text.title'] === 'Título de ejemplo editado' && !Object.hasOwn(latestData.text as object, 'title'), 'Editar un valor plano conserva su formato sin crear un alias contradictorio')
  check((latestData.text as TemplateData).paragraph0 === 'Primera línea\nSegunda línea', 'Editar párrafos actualiza únicamente sus datos de ejemplo')
  check(document.getElementById('artwork')!.textContent!.includes('Título de ejemplo editado'), 'El renderer muestra el título de ejemplo')
  check(latestDocument.layers.find((layer) => layer.id === 'title')!.text === '{{ text.title }}', 'La plantilla conserva su variable tras editar la vista previa')
  check((latestData.brand as TemplateData).contactInfo === 'Dato antiguo', 'Los datos de plantillas antiguas no se borran al quitar sus controles')
  changeDocument((current) => ({ ...current, layers: mapTemplateLayer(current.layers, 'title', { text: 'Título fijo' }) }))
  await until(() => !labels('Textos').includes('Título'))
  check(document.getElementById('artwork')!.textContent!.includes('Título fijo'), 'Convertir a texto fijo elimina el campo de prueba y renderiza el literal')
  changeDocument((current) => ({ ...current, layers: [...current.layers, { id: 'subtitle', type: 'text', text: '{{text.subtitle}}', x: 0, y: 600 }] }))
  await until(() => labels('Textos').includes('Subtítulo'))
  await change('Subtítulo', 'Subtítulo de ejemplo')
  check((latestData.text as TemplateData).subtitle === 'Subtítulo de ejemplo', 'Subtítulo aparece y se puede completar al detectar su variable')
  changeDocument(parseTemplateDocument({ width: 600, height: 800, layers: [{ id: 'only-fixed', type: 'text', text: 'Solo texto fijo', x: 0, y: 0 }] }))
  await until(() => labels('Textos').length === 0)
  check(section('Textos').textContent!.includes('no contiene variables'), 'Sin variables no se muestran campos de texto inexistentes')
  document.getElementById('results')!.textContent = `PASS ${checks.length}\n${checks.join('\n')}`
  document.getElementById('results')!.dataset.passed = 'true'
}
void run().catch((error) => {
  document.getElementById('results')!.textContent = `FAIL\n${checks.join('\n')}\n${error.stack}`
  document.getElementById('results')!.dataset.passed = 'false'
}).finally(() => root.unmount())
