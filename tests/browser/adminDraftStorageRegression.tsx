import { createRoot } from 'react-dom/client'
import Konva from 'konva'
import type { DesignTemplate, DesignTemplateInput } from '../../src/data/entities/DesignTemplate'
import { ManageDesignTemplates } from '../../src/data/useCases/ManageDesignTemplates'
import { createImageConfiguration } from '../../src/helpers/templateExportConfiguration'
import { AdminEditor } from '../../src/ui/pages/AdminEditor/AdminEditor'
import '../../src/index.css'

const legacyKey = 'design-app:admin-editor:recovery:v1'
const original = { get: Storage.prototype.getItem, set: Storage.prototype.setItem, remove: Storage.prototype.removeItem, clear: Storage.prototype.clear }
let reads = 0, writes = 0, blockCleanup = false
const removed: string[] = []
// Intercept this window only. Never remove, restore or overwrite the user's draft.
Storage.prototype.getItem = function (key) {
  if (key === legacyKey) { reads++; throw new Error('Recovery reads are forbidden') }
  return original.get.call(this, key)
}
Storage.prototype.setItem = function () { writes++; throw new DOMException('Storage quota exhausted', 'QuotaExceededError') }
Storage.prototype.removeItem = function (key) {
  removed.push(key)
  if (blockCleanup) throw new DOMException('Storage disabled', 'SecurityError')
}
Storage.prototype.clear = function () { throw new Error('Broad storage cleanup is forbidden') }

const previousImageUrl = new URL('./adminDraftPreview.svg', window.location.href).href
const imageUrl = `${previousImageUrl}?published=1`
let stored: DesignTemplate = {
  id: 'template', name: 'Plantilla remota', description: '', categoryId: 'category', modality: 'PHYSICAL',
  hasInventory: false, uniqueProductService: false, inventoryType: null, uniqueItemType: null,
  document: { version: 1, width: 400, height: 400, background: '#ffffff',
    layers: [
      { id: 'headerLeft', type: 'image', src: '{{assets.headerLeft}}', x: 30, y: 30, width: 100, height: 100 },
      { id: 'headerRight', type: 'image', src: '{{assets.headerRight}}', x: 260, y: 30, width: 100, height: 100 },
      { id: 'logo', type: 'image', src: '{{brand.logoUrl}}', x: 145, y: 30, width: 100, height: 100 },
    ] },
  sampleData: { brand: { name: 'Marca inicial' }, assets: { headerLeft: '' } },
  exportConfiguration: { version: 1, print: null, image: createImageConfiguration(), social: { story: false, post: false } },
  published: false, previewDocument: null, revision: 1, createdAt: '', updatedAt: '',
}
stored.published = true
stored.previewDocument = {
  version: 1,
  templateDocument: structuredClone(stored.document),
  document: { ...structuredClone(stored.document), layers: stored.document.layers.map((layer) => ({ ...layer, src: previousImageUrl })) },
  sampleData: { brand: { name: 'Marca inicial', logoUrl: previousImageUrl }, assets: { headerLeft: previousImageUrl, headerRight: previousImageUrl } },
  configuration: {
    name: stored.name, description: stored.description, categoryId: stored.categoryId, modality: stored.modality,
    hasInventory: stored.hasInventory, uniqueProductService: stored.uniqueProductService, inventoryType: stored.inventoryType,
    uniqueItemType: stored.uniqueItemType, exportConfiguration: stored.exportConfiguration,
  },
}
const saves: DesignTemplateInput[] = []
let uploadCount = 0
let releaseUpload: ((url: string) => void) | undefined
const templates = new ManageDesignTemplates({
  getAll: async () => [structuredClone(stored)],
  getCategories: async () => [{ id: 'category', name: 'Habladores', slug: 'habladores' }],
  getPublished: async () => [],
  getInventory: async () => [],
  save: async (input) => {
    saves.push(structuredClone(input))
    stored = { ...stored, ...structuredClone(input), revision: stored.revision + 1 }
    return structuredClone(stored)
  },
  uploadImage: async () => { uploadCount++; return new Promise<string>((resolve) => { releaseUpload = resolve }) },
  publish: async (_id, preview) => {
    stored = { ...stored, published: true, previewDocument: structuredClone(preview) }
    return structuredClone(stored)
  },
  delete: async () => { throw new Error('Deletion forbidden') },
})
const fixture = document.getElementById('fixture')!
let root = createRoot(fixture)
root.render(<AdminEditor templates={templates} />)
const checks: string[] = []
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function until(predicate: () => boolean, label: string) {
  const end = Date.now() + 7000
  while (!predicate()) { if (Date.now() > end) throw new Error(`Timeout: ${label}`); await frame() }
  await frame()
}
function check(value: unknown, label: string) { if (!value) throw new Error(label); checks.push(label) }
const button = (text: string) => [...fixture.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.trim() === text)!
const field = (label: string) => [...fixture.querySelectorAll('label.ae-field')].find((node) => node.querySelector('span')?.textContent === label)!.querySelector<HTMLInputElement | HTMLTextAreaElement>('input,textarea')!
async function changeText(label: string, value: string) {
  const node = field(label), prototype = node instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  node.focus()
  Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(node, value)
  node.dispatchEvent(new Event('input', { bubbles: true }))
  await frame()
  node.blur()
  node.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
  await frame()
}
const assetInput = () => fixture.querySelector<HTMLInputElement>('.ae-asset-field input[readonly]')
async function open() {
  await until(() => Boolean(fixture.querySelector('.ae-catalog-open')), 'remote catalog')
  fixture.querySelector<HTMLButtonElement>('.ae-catalog-open')!.click()
  await until(() => Boolean(button('Vista previa') && !button('Vista previa').disabled), 'remote template')
  button('Vista previa').click()
  await until(() => Boolean(fixture.querySelector('.ae-asset-field input[type=file]')), 'preview upload')
}
async function run() {
  await open()
  check(reads === 0 && writes === 0 && removed.length === 1 && removed[0] === legacyKey, 'Solo se limpia la clave antigua: no se lee ni guarda el JSON y no se tocan otras claves')
  check(!fixture.textContent!.includes('Recuperar borrador local'), 'No se ofrece restaurar un JSON local')
  check(assetInput()?.value === previousImageUrl, 'Al abrir una plantilla guardada la vista previa usa su URL SVG existente')
  check([...fixture.querySelectorAll<HTMLInputElement>('.ae-asset-field input[readonly]')].every((node) => node.value === previousImageUrl),
    'Header izquierdo, derecho y logo recuperan sus URLs desde documentoVistaPrevia aunque falten en el borrador')
  await until(() => {
    const stage = Konva.stages.find((entry) => fixture.contains(entry.container()))
    return (stage?.find<Konva.Image>('Image').filter((node) => node.image() instanceof HTMLImageElement
      && (node.image() as HTMLImageElement).src === previousImageUrl).length ?? 0) >= 3
  }, 'published header images painted on canvas')
  check(true, 'Las tres imágenes publicadas se cargan realmente en el lienzo, no solo en los campos')
  const file = new File([`<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><!--${'x'.repeat(4 * 1024 * 1024)}--><rect width="100" height="100" fill="#9361E8"/></svg>`],
    'preview.svg', { type: 'image/svg+xml' })
  const transfer = new DataTransfer(); transfer.items.add(file)
  const upload = fixture.querySelector<HTMLInputElement>('.ae-asset-field input[type=file]')!
  upload.files = transfer.files
  upload.dispatchEvent(new Event('change', { bubbles: true }))
  await until(() => assetInput()?.value === 'Imagen cargada', 'large local preview')
  await until(() => !fixture.textContent!.includes('Cambios sin guardar'), 'preview does not change persistent draft')
  const previewUnload = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(previewUnload)
  check(!previewUnload.defaultPrevented && !fixture.textContent!.includes('se perderán'), 'Reemplazar solo la imagen de prueba no muestra avisos de pérdida ni cambios del borrador')
  await changeText('Descripción', 'Cambio remoto con imagen pendiente')
  await until(() => saves.some((input) => input.description === 'Cambio remoto con imagen pendiente'), 'remote autosave')
  check(uploadCount === 0 && saves.every((input) => !JSON.stringify(input).includes('data:image/')), 'Autoguardar no sube imágenes ni envía sus data URLs al backend')
  check(saves.every((input) => (input.sampleData.assets as { headerLeft: string }).headerLeft === previousImageUrl), 'Los cambios del borrador conservan la URL anterior hasta publicar la imagen local')
  check(assetInput()?.value === 'Imagen cargada', 'La imagen de más de 4 MB permanece en la vista previa después del autoguardado')
  check(!fixture.textContent!.includes('espacio insuficiente') && reads === 0 && writes === 0, 'Un localStorage lleno no produce errores ni detiene el editor')
  const unload = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(unload)
  check(!unload.defaultPrevented, 'Las imágenes locales no bloquean salir ni reemplazar un borrador ya guardado')
  await until(() => !button('Publicar plantilla').disabled, 'publish ready')
  button('Publicar plantilla').click()
  await until(() => Boolean(releaseUpload), 'explicit upload')
  check(uploadCount === 1, 'La imagen se sube solamente al pulsar Publicar plantilla')
  await changeText('Nombre de la marca', 'Editada durante publicación')
  releaseUpload!(imageUrl)
  await until(() => stored.published && assetInput()?.value === imageUrl, 'published URLs adopted')
  await until(() => (stored.sampleData.brand as { name: string }).name === 'Editada durante publicación', 'newer edits preserved')
  check((stored.previewDocument!.sampleData.brand as { name: string }).name === 'Marca inicial', 'El snapshot publicado conserva el instante de publicación')
  check((stored.sampleData.assets as { headerLeft: string }).headerLeft === imageUrl && !JSON.stringify(stored).includes('data:image/'), 'Borrador y publicación usan la URL de Storage, sin imágenes embebidas')
  check(field('Nombre de la marca').value === 'Editada durante publicación', 'Publicar no borra las ediciones hechas mientras se subían las imágenes')
  await until(() => !fixture.textContent!.includes('Cambios sin guardar'), 'remote save settled')
  const cleanUnload = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(cleanUnload)
  check(!cleanUnload.defaultPrevented, 'Una imagen publicada deja de estar pendiente y no bloquea la salida')
  root.unmount()
  blockCleanup = true
  root = createRoot(fixture)
  root.render(<AdminEditor templates={templates} />)
  await open()
  check(assetInput()?.value === imageUrl, 'Reabrir carga la imagen publicada desde el backend, no de una copia local')
  check(!fixture.querySelector('.ae-notice-error') && reads === 0 && writes === 0, 'El editor funciona también si el navegador impide limpiar la clave obsoleta')
  fixture.querySelector<HTMLButtonElement>('[aria-label="Quitar headerLeft"]')!.click()
  await until(() => (stored.sampleData.assets as { headerLeft: string | null }).headerLeft === null, 'explicit image removal persisted')
  root.unmount()
  root = createRoot(fixture)
  root.render(<AdminEditor templates={templates} />)
  await open()
  check(assetInput()?.value === '' && (stored.sampleData.assets as { headerRight: string }).headerRight === previousImageUrl,
    'Quitar una imagen explícitamente no la restaura al reabrir ni borra las demás imágenes del header')
  document.getElementById('results')!.textContent = `PASS ${checks.length}\n${checks.join('\n')}`
  document.getElementById('results')!.dataset.passed = 'true'
}
void run().catch((error) => {
  document.getElementById('results')!.textContent = `FAIL\n${checks.join('\n')}\n${error.stack}\n${fixture.textContent}\nSaved ${saves.length}`
  document.getElementById('results')!.dataset.passed = 'false'
  console.error(error)
}).finally(() => {
  root.unmount()
  Storage.prototype.getItem = original.get; Storage.prototype.setItem = original.set
  Storage.prototype.removeItem = original.remove; Storage.prototype.clear = original.clear
})
