import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resetDesignImage, updateDesignBranding } from '../src/helpers/designBranding.ts'
import { applyDesignImageOverrides, getEditableDesignImages, isSvgImage } from '../src/helpers/designImages.ts'
import { parseTemplateDocument } from '../src/helpers/templateDocument.ts'
import { buildDesignArtwork } from '../src/helpers/designDocument.ts'
import { createDocumentSaveQueue } from '../src/helpers/documentSaveQueue.ts'
import { SaveDesignDocument } from '../src/data/useCases/SaveDesignDocument.ts'
import { Router, RoutePath } from '../src/ui/routers/Router.ts'

const document = () => ({
  version: 1, width: 1080, height: 1528, background: '{{brand.color0}}',
  layers: [
    { id: 'text', type: 'text', x: 0, y: 0, text: 'Texto', fill: '{{brand.color1}}' },
    { id: 'logo', type: 'image', x: 0, y: 0, width: 100, height: 100, src: '{{brand.logoUrl}}', isLogo: true },
  ],
})

test('logo and palette changes modify only the document and preserve reusable bindings', () => {
  const source = document()
  const original = structuredClone(source)
  const colors = ['#aa0000', '#bb0000', '#cc0000']
  const changed = updateDesignBranding(source, { colors, logoUrl: 'https://example.com/selected-logo.png' })
  colors[0] = '#000000'
  assert.deepEqual(source, original)
  assert.equal(changed.brandOverrides.colors[0], '#aa0000')
  assert.deepEqual(changed.layers, source.layers)
  assert.equal(changed.layers[1].src, '{{brand.logoUrl}}')
  assert.deepEqual(parseTemplateDocument(changed).brandOverrides, changed.brandOverrides)
  const changedAgain = updateDesignBranding(changed, { colors: ['#000000'] })
  assert.equal(changedAgain.brandOverrides.logoUrl, changed.brandOverrides.logoUrl)
})

test('runtime renders design-specific choices instead of account defaults, but frozen preview is unchanged', () => {
  const source = document()
  const preview = { templateDocument: source, sampleData: { brand: { color0: '#111111', color1: '#ffffff', logoUrl: 'https://example.com/demo.png' } } }
  const frozen = structuredClone(preview)
  const design = { document: updateDesignBranding(source, {
    colors: ['#123456', '#654321'], logoUrl: 'https://example.com/selected-logo.png',
  }), previewDocument: preview, hasInventory: false }
  const options = { useBusinessBranding: true, colors: ['#abcdef', '#fedcba'], logoUrl: 'https://example.com/business-logo.png', products: [] }
  const html = buildDesignArtwork(design, options)
  assert.match(html, /fill="#123456"/)
  assert.match(html, /fill="#654321"/)
  assert.match(html, /selected-logo.png/)
  assert.doesNotMatch(html, /business-logo.png|fill="#abcdef"/)
  const thumbnail = buildDesignArtwork(design, { preview: true })
  assert.match(thumbnail, /demo.png/)
  assert.doesNotMatch(thumbnail, /selected-logo.png/)
  assert.deepEqual(preview, frozen)
  assert.deepEqual(options.colors, ['#abcdef', '#fedcba'])
})

test('invalid palettes and unsafe logo URLs cannot be persisted', () => {
  for (const patch of [
    { colors: ['red;display:none'] }, { colors: [] }, { colors: Array(25).fill('#111111') },
    { logoUrl: 'javascript:alert(1)' }, { logoUrl: 42 },
  ]) assert.throws(() => updateDesignBranding(document(), patch))
})

test('image discovery includes every dynamic and static asset recursively, but keeps logos in their own tool', () => {
  const source = document()
  source.layers.push(
    { id: 'background', type: 'image', x: 0, y: 0, src: '/background.png' },
    { id: 'static', type: 'image', x: 0, y: 0, name: 'Adorno celestial', src: '/celestial.svg?v=1', tint: '{{brand.color1}}' },
    { id: 'nested', type: 'group', x: 0, y: 0, children: [
      { id: 'custom-slot', type: 'image', x: 0, y: 0, src: '{{assets.any.deeply.nestedName}}' },
      { id: 'photo', type: 'image', x: 0, y: 0, src: '/fixed.jpg' },
    ] },
  )
  const original = structuredClone(source)
  const images = getEditableDesignImages(source, { assets: { any: { deeply: { nestedName: '/dynamic.SVG#art' } } }, brand: { color1: '#123456' } })
  assert.deepEqual(images.map((image) => image.id), ['background', 'static', 'custom-slot', 'photo'])
  assert.equal(images[0].replaceable, false)
  assert.equal(images[1].label, 'Adorno celestial')
  assert.equal(images[1].replaceable, false)
  assert.equal(images[1].isSvg, true)
  assert.equal(images[1].tint, '#123456')
  assert.equal(images[2].replaceable, true)
  assert.equal(images[2].isSvg, true)
  assert.equal(images[2].url, '/dynamic.SVG#art')
  assert.equal(images[3].isSvg, false)
  assert.ok(isSvgImage('data:image/svg+xml;base64,PHN2Zy8+'))
  assert.equal(isSvgImage('/photo.png?name=.svg.txt'), false)
  assert.equal(isSvgImage('/photo.png?name=.svg'), false)
  assert.deepEqual(source, original)
})

test('SVG tint-only overrides survive saving, render in editor/public artwork, and reset without freezing bindings', () => {
  const source = document()
  source.layers.push(
    { id: 'static', type: 'image', x: 0, y: 0, width: 100, height: 100, src: '/static.svg', tint: '#112233' },
    { id: 'dynamic', type: 'image', x: 120, y: 0, width: 100, height: 100, src: '{{assets.custom}}' },
  )
  const original = structuredClone(source)
  const changed = updateDesignBranding(source, { imageOverrides: {
    static: { tint: '#abcdef' }, dynamic: { tint: '#654321', scale: 1.2 },
  } })
  const restored = parseTemplateDocument(JSON.parse(JSON.stringify(changed)))
  assert.deepEqual(restored.brandOverrides.imageOverrides, changed.brandOverrides.imageOverrides)
  assert.equal(restored.layers.at(-1).src, '{{assets.custom}}')
  const design = { document: restored, previewDocument: { templateDocument: source, sampleData: { assets: { custom: '/dynamic.svg' } } }, hasInventory: false }
  for (const fontScale of [1, 1.5]) {
    const svg = buildDesignArtwork(design, { fontScale })
    assert.match(svg, /feFlood flood-color="#abcdef"/)
    assert.match(svg, /feFlood flood-color="#654321"/)
    assert.match(svg, /href="\/static.svg"/)
    assert.match(svg, /href="\/dynamic.svg"/)
  }
  assert.equal(applyDesignImageOverrides(restored).layers.at(-1).scaleX, 1.2)
  const reset = resetDesignImage(restored, 'static')
  assert.equal(reset.brandOverrides.imageOverrides.static, undefined)
  assert.equal(reset.layers.at(-2).tint, '#112233')
  assert.ok(reset.brandOverrides.imageOverrides.dynamic)
  assert.deepEqual(source, original)
  for (const invalid of [{ tint: 'url(javascript:alert(1))' }, { tint: 'red' }, { scale: 0 }, { url: 'javascript:alert(1)' }]) {
    assert.throws(() => updateDesignBranding(source, { imageOverrides: { static: invalid } }))
  }
})

test('only dynamic images can be replaced; legacy overrides still load and fixed assets keep their source', () => {
  const source = document()
  source.layers.push(
    { id: 'static', type: 'image', x: 0, y: 0, src: '/fixed.svg' },
    { id: 'dynamic', type: 'image', x: 0, y: 0, src: '{{assets.anything}}' },
  )
  const changed = updateDesignBranding(source, { imageOverrides: {
    static: { url: '/not-allowed.svg', tint: '#123456', scale: 1 },
    dynamic: { url: '/replacement.svg', scale: 1.3 },
  } })
  const images = getEditableDesignImages(changed)
  assert.equal(images.find((image) => image.id === 'static').url, '/fixed.svg')
  const applied = applyDesignImageOverrides(changed)
  assert.equal(applied.layers.at(-2).src, '/fixed.svg')
  assert.equal(applied.layers.at(-2).tint, '#123456')
  assert.equal(applied.layers.at(-1).src, '/replacement.svg')
  assert.equal(applied.layers.at(-1).scaleY, 1.3)
})

test('save use case persists the validated document only, with business and design scoping', async () => {
  const calls = []
  const useCase = new SaveDesignDocument({
    saveDocument: async (...args) => { calls.push(args) },
  })
  const source = updateDesignBranding(document(), { colors: ['#112233'] })
  await useCase.execute('business', 'design', source)
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].slice(0, 2), ['business', 'design'])
  assert.deepEqual(calls[0][2].brandOverrides, source.brandOverrides)
  assert.ok(!Object.hasOwn(calls[0][2], 'previewDocument'))
  await assert.rejects(useCase.execute('', 'design', source))
  await assert.rejects(useCase.execute('business', 'design', { width: -1 }))
  assert.equal(calls.length, 1)
})

test('autosave serializes old and new writes and skips unchanged snapshots', async () => {
  const initial = { value: 0 }
  const started = Promise.withResolvers()
  const release = Promise.withResolvers()
  const calls = []
  let stored = initial
  const writer = createDocumentSaveQueue(initial)
  const persist = async (snapshot) => {
    calls.push(snapshot.value)
    if (snapshot.value === 1) { started.resolve(); await release.promise }
    stored = snapshot
  }
  await writer.save(initial, persist)
  assert.deepEqual(calls, [])
  const first = writer.save({ value: 1 }, persist)
  const second = writer.save({ value: 2 }, persist)
  await started.promise
  assert.deepEqual(calls, [1])
  release.resolve()
  await Promise.all([first, second])
  assert.equal(stored.value, 2)
  await writer.save({ value: 2 }, persist)
  assert.deepEqual(calls, [1, 2])
})

test('failed autosave can be retried without permanently blocking the queue', async () => {
  let attempts = 0
  const writer = createDocumentSaveQueue({ value: 0 })
  const persist = async () => {
    if (++attempts === 1) throw new Error('Sin conexión')
  }
  await assert.rejects(writer.save({ value: 1 }, persist), /Sin conexión/)
  await writer.save({ value: 1 }, persist)
  assert.equal(attempts, 2)
})

test('BasicEditor has its own protected route; legacy view links migrate without changing AdminEditor', () => {
  const original = globalThis.window
  const replacements = []
  globalThis.window = {
    location: { pathname: '/designs/design-id/editor', search: '?test=1', hash: '#color' },
    history: { replaceState: (...args) => replacements.push(args[2]) },
  }
  try {
    const router = new Router()
    assert.equal(router.currentPath(), RoutePath.BasicEditor)
    assert.deepEqual(replacements, [])
    window.location.pathname = '/designs/design-id/view'
    assert.equal(router.currentPath(), RoutePath.BasicEditor)
    assert.deepEqual(replacements, ['/designs/design-id/editor?test=1#color'])
    window.location.pathname = '/admin/editor'
    assert.equal(router.currentPath(), RoutePath.AdminEditor)
    window.location.pathname = '/v/public-code'
    assert.equal(router.currentPath(), RoutePath.PublicDesign)
  } finally { globalThis.window = original }
})
