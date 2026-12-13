import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { ManageDesignTemplates } from '../src/data/useCases/ManageDesignTemplates.ts'
import { createTemplateDraft, hasLocalTemplateImages, promoteTemplateImages, publishedTemplateImages } from '../src/helpers/templateDraft.ts'
import { createImageConfiguration } from '../src/helpers/templateExportConfiguration.ts'
import { renderTemplateDocument } from '../src/helpers/templateRenderer.ts'

const image = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>')}`
const anotherImage = `${image}%20`
const url = 'https://storage.example.test/preview.svg'
const input = () => ({
  name: 'Plantilla', description: '', categoryId: 'category', modality: 'DIGITAL',
  hasInventory: false, uniqueProductService: false, inventoryType: null, uniqueItemType: null,
  document: { version: 1, width: 400, height: 600, background: '#ffffff', layers: [
    { id: 'fixed', type: 'image', x: 0, y: 0, width: 100, height: 100, src: image },
    { id: 'bound', type: 'image', x: 100, y: 0, width: 100, height: 100, src: '{{assets.photo}}' },
  ] },
  sampleData: { brand: { name: 'Marca', logo: image, logoUrl: image }, assets: { photo: image, remote: url },
    rows: [{ photo: image, enabled: true, value: 0 }, null] },
  exportConfiguration: { version: 1, print: null, image: createImageConfiguration(), social: { story: false, post: false } },
})

test('draft removes inline images recursively, keeps URL/bindings/metadata, and never mutates the in-memory input', () => {
  const source = input(), before = structuredClone(source)
  const draft = createTemplateDraft(source)
  assert.equal(draft.document.layers[0].src, '')
  assert.equal(draft.document.layers[1].src, '{{assets.photo}}')
  assert.equal(draft.sampleData.assets.photo, '')
  assert.equal(draft.sampleData.brand.logoUrl, '')
  assert.equal(draft.sampleData.assets.remote, url)
  assert.deepEqual(draft.sampleData.rows, [{ photo: '', enabled: true, value: 0 }, null])
  assert.ok(hasLocalTemplateImages(source))
  assert.equal(hasLocalTemplateImages(draft), false)
  assert.equal(hasLocalTemplateImages(null), false)
  assert.deepEqual(source, before)
  const replacement = input()
  replacement.document.layers[0].src = anotherImage
  replacement.sampleData.brand.logo = anotherImage
  replacement.sampleData.assets.photo = anotherImage
  assert.deepEqual(createTemplateDraft(replacement), draft, 'preview image changes do not change the persistent draft')
})

function memoryRepository() {
  const saves = [], uploads = [], publications = []
  let current
  const repository = {
    save: async (value) => {
      saves.push(structuredClone(value))
      current = { ...structuredClone(value), id: 'template', revision: saves.length, published: false, previewDocument: null, createdAt: '', updatedAt: '' }
      return current
    },
    uploadImage: async (file) => { uploads.push(file); return url },
    publish: async (id, preview) => {
      publications.push(structuredClone(preview))
      assert.equal(id, 'template')
      assert.equal(current.sampleData.assets.photo, url, 'published draft keeps promoted URLs for reopening')
      return { ...current, published: true, previewDocument: preview }
    },
  }
  return { repository, saves, uploads, publications }
}

test('autosave sends no preview binaries to persistence and never uploads to Storage', async () => {
  const source = input(), before = structuredClone(source)
  const { repository, saves, uploads } = memoryRepository()
  await new ManageDesignTemplates(repository).save(source)
  assert.equal(saves.length, 1)
  assert.doesNotMatch(JSON.stringify(saves[0]), /data:image\//)
  assert.equal(uploads.length, 0)
  assert.deepEqual(source, before)
})

test('local replacements keep saved URLs through autosave, including reordered layers', async () => {
  const baseline = promoteTemplateImages(input(), new Map([[image, url]]))
  const source = input()
  source.description = 'Cambio de descripción'
  source.document.layers.reverse()
  source.document.layers.find((layer) => layer.id === 'fixed').x = 75
  const before = structuredClone(source)
  const { repository, saves, uploads } = memoryRepository()
  const result = await new ManageDesignTemplates(repository).save(source, { id: 'template', revision: 1, baseline })
  assert.equal(result.sampleData.assets.photo, url)
  assert.equal(result.sampleData.brand.logo, url)
  assert.equal(result.document.layers[1].src, url, 'match existing layers by id, not by index')
  assert.equal(result.document.layers[1].x, 75)
  assert.equal(result.description, source.description)
  assert.doesNotMatch(JSON.stringify(saves), /data:image\//)
  assert.equal(uploads.length, 0)
  assert.deepEqual(source, before, 'local preview remains visible until publication')
  const pendingOnly = input()
  assert.deepEqual(createTemplateDraft(pendingOnly, baseline), baseline, 'a preview replacement alone is not an unsaved draft change')
  pendingOnly.sampleData.assets.photo = ''
  assert.equal(createTemplateDraft(pendingOnly, baseline).sampleData.assets.photo, '', 'explicit removal still saves')
  pendingOnly.sampleData.assets.photo = 'https://storage.example.test/new.svg'
  assert.equal(createTemplateDraft(pendingOnly, baseline).sampleData.assets.photo, pendingOnly.sampleData.assets.photo, 'explicit remote URL still saves')
  pendingOnly.document.layers.push({ ...pendingOnly.document.layers[0], id: 'new' })
  assert.equal(createTemplateDraft(pendingOnly, baseline).document.layers[2].src, '', 'a new layer must not inherit another layer’s image')
})

test('reopening legacy published templates uses their remote images without overriding edited URLs or removals', async () => {
  const legacy = { ...input(), id: 'template', published: true }
  const { repository } = memoryRepository()
  const preview = (await new ManageDesignTemplates(repository).publish(input())).previewDocument
  legacy.previewDocument = preview
  const modern = promoteTemplateImages(structuredClone(legacy), new Map([[image, url]]))
  modern.sampleData.assets.photo = 'https://storage.example.test/edited.svg'
  modern.sampleData.brand.logo = null
  const before = structuredClone([legacy, modern])
  const templates = await new ManageDesignTemplates({ getAll: async () => [legacy, modern] }).getAll()
  assert.equal(templates[0].sampleData.assets.photo, url)
  assert.equal(templates[0].document.layers[0].src, url)
  assert.equal(templates[0].document.layers[1].src, '{{assets.photo}}')
  assert.equal(templates[1].sampleData.assets.photo, modern.sampleData.assets.photo)
  assert.equal(templates[1].sampleData.brand.logo, null)
  assert.deepEqual([legacy, modern], before)
})

test('missing/empty header assets recover from published sampleData across flat/nested keys, without reverting draft content', async () => {
  const { repository } = memoryRepository()
  const published = await new ManageDesignTemplates(repository).publish(input())
  published.document.layers = [
    { id: 'header', type: 'group', x: 12, y: 18, children: [
      { id: 'left', type: 'image', x: 0, y: 0, width: 100, height: 100, src: '{{assets.headerLeft}}' },
      { id: 'right', type: 'image', x: 100, y: 0, width: 100, height: 100, src: '{{assets.headerRight}}' },
      { id: 'logo', type: 'image', x: 200, y: 0, width: 100, height: 100, src: '{{brand.logoUrl}}' },
      { id: 'new', type: 'image', x: 300, y: 0, width: 100, height: 100, src: '{{assets.newSlot}}' },
    ] },
    { id: 'title', type: 'text', x: 0, y: 200, text: 'Título editado en borrador' },
  ]
  published.description = 'Descripción editada'
  published.sampleData = { 'assets.headerLeft': '', assets: { headerRight: '' }, brand: { name: 'Marca editada' }, text: { title: 'Ejemplo editado' } }
  published.previewDocument.sampleData = { assets: { headerLeft: url }, 'assets.headerRight': `${url}?right`, 'brand.logo': `${url}?logo`,
    brand: { name: 'Marca anterior' }, product: { productList: [{ title: 'No copiar inventario' }] } }
  const original = structuredClone(published)
  const [restored] = await new ManageDesignTemplates({ getAll: async () => [published] }).getAll()
  assert.equal(restored.sampleData['assets.headerLeft'], url)
  assert.equal(restored.sampleData.assets.headerRight, `${url}?right`)
  assert.equal(restored.sampleData.brand.logoUrl, `${url}?logo`, 'restore a published logo from its other alias')
  assert.equal(restored.sampleData.assets.newSlot, undefined, 'never invent a header asset')
  assert.equal(restored.sampleData.brand.name, 'Marca editada')
  assert.equal(restored.sampleData.text.title, 'Ejemplo editado')
  assert.equal(restored.sampleData.product, undefined, 'do not restore stale inventory from publication')
  assert.deepEqual(restored.document, original.document, 'do not replace edited geometry, text or image bindings')
  assert.equal(restored.description, 'Descripción editada')
  const artwork = renderTemplateDocument(restored.document, restored.sampleData)
  assert.ok(artwork.includes(url) && artwork.includes(`${url}?right`) && artwork.includes(`${url}?logo`))
  assert.deepEqual(published, original, 'catalog recovery must not mutate or save the stored snapshot')
  restored.sampleData['assets.headerLeft'] = `${url}?edited`
  restored.sampleData.assets.headerRight = null
  restored.sampleData.brand.logoUrl = null
  const [reopened] = await new ManageDesignTemplates({ getAll: async () => [restored] }).getAll()
  assert.equal(reopened.sampleData['assets.headerLeft'], `${url}?edited`, 'newer remote image wins')
  assert.equal(reopened.sampleData.assets.headerRight, null, 'explicitly removed image stays removed')
  assert.equal(reopened.sampleData.brand.logoUrl, null, 'explicit logo removal cannot fall back to another alias')
})

test('only publishing uploads files; draft and snapshot both persist URLs and repeated images upload once', async () => {
  const source = input(), before = structuredClone(source)
  const { repository, saves, uploads, publications } = memoryRepository()
  const useCase = new ManageDesignTemplates(repository)
  const published = await useCase.publish(source)
  assert.equal(uploads.length, 1)
  assert.equal(saves.length, 1)
  assert.equal(publications.length, 1)
  assert.doesNotMatch(JSON.stringify(saves), /data:image\//)
  assert.doesNotMatch(JSON.stringify(publications), /data:image\//)
  assert.equal(published.document.layers[0].src, url)
  assert.equal(published.sampleData.brand.logoUrl, url)
  assert.equal(published.previewDocument.templateDocument.layers[1].src, '{{assets.photo}}')
  assert.deepEqual(source, before)
  await useCase.publish(published)
  assert.equal(uploads.length, 1, 'published remote images must not be uploaded again')
})

test('failed publication keeps local preview images intact and does not save a partial draft/snapshot', async () => {
  const source = input(), before = structuredClone(source)
  const { repository, saves, publications } = memoryRepository()
  repository.uploadImage = async () => { throw new Error('Upload failed') }
  await assert.rejects(new ManageDesignTemplates(repository).publish(source), /Upload failed/)
  assert.equal(saves.length, 0)
  assert.equal(publications.length, 0)
  assert.deepEqual(source, before)
})

test('promotion replaces only published image bytes, preserving newer images and edits made while publishing', async () => {
  const source = input()
  const { repository } = memoryRepository()
  const published = await new ManageDesignTemplates(repository).publish(source)
  const images = publishedTemplateImages(source, published)
  const current = structuredClone(source)
  current.document.layers[0].x = 55
  current.sampleData.brand.name = 'Edición posterior'
  current.sampleData.assets.photo = anotherImage
  const promoted = promoteTemplateImages(current, images)
  assert.equal(promoted.document.layers[0].src, url)
  assert.equal(promoted.document.layers[0].x, 55)
  assert.equal(promoted.sampleData.brand.name, 'Edición posterior')
  assert.equal(promoted.sampleData.assets.photo, anotherImage)
  assert.ok(hasLocalTemplateImages(promoted), 'newer preview must remain unpublished')
  assert.equal(hasLocalTemplateImages(promoteTemplateImages(source, images)), false)
  assert.equal(current.document.layers[0].src, image)
})

test('AdminEditor cannot read/write JSON in browser storage or offer recovery; only its legacy key is cleaned', async () => {
  const code = await readFile(new URL('../src/ui/pages/AdminEditor/AdminEditor.tsx', import.meta.url), 'utf8')
  assert.doesNotMatch(code, /localStorage\.(getItem|setItem|clear)|sessionStorage|indexedDB|Recuperar borrador local|Borrador local de recuperación|espacio insuficiente/)
  assert.match(code, /localStorage\.removeItem\('design-app:admin-editor:recovery:v1'\)/)
})
