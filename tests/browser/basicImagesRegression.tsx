import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { TemplateDocument, TemplateImageOverride } from '../../src/data/entities/DesignTemplate'
import { getEditableDesignImages } from '../../src/helpers/designImages'
import { resetDesignImage, updateDesignBranding } from '../../src/helpers/designBranding'
import { buildDesignArtwork } from '../../src/helpers/designDocument'
import { ImageSettingsSheet } from '../../src/ui/pages/BasicEditor/ImageSettingsSheet'
import '../../src/index.css'
import '../../src/ui/pages/BasicEditor/BasicEditor.css'

const svg = `data:image/svg+xml;base64,${btoa('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="40" fill="#112233"/></svg>')}`
const initial: TemplateDocument = {
  version: 1, width: 400, height: 400, background: '#FFFFFF',
  layers: [
    { id: 'fixed', name: 'SVG estático', type: 'image', x: 0, y: 0, width: 100, height: 100, src: svg },
    { id: 'bound', name: 'SVG vinculado', type: 'image', x: 120, y: 0, width: 100, height: 100, src: '{{assets.unusual.deepName}}' },
    ...Array.from({ length: 12 }, (_, index) => ({ id: `extra-${index}`, name: `Adorno ${index + 1}`, type: 'image' as const, x: 0, y: 120, width: 10, height: 10, src: svg })),
  ],
}
const data = { assets: { unusual: { deepName: svg } } }
export function Fixture() {
  const [artwork, setArtwork] = useState(initial)
  const patch = (id: string, value: TemplateImageOverride) => setArtwork((current) => updateDesignBranding(current, {
    imageOverrides: { ...current.brandOverrides?.imageOverrides, [id]: { ...current.brandOverrides?.imageOverrides?.[id], ...value } },
  }))
  return <main className="be-root" style={{ height: 600, maxWidth: 400 }}>
    <div id="artwork" dangerouslySetInnerHTML={{ __html: buildDesignArtwork({ document: artwork, previewDocument: { sampleData: data } } as Parameters<typeof buildDesignArtwork>[0]) }} />
    <ImageSettingsSheet images={getEditableDesignImages(artwork, data)} overrides={artwork.brandOverrides?.imageOverrides ?? {}}
      onImage={(id, url) => patch(id, { url })} onTint={(id, tint) => patch(id, { tint })} onScale={(id, scale) => patch(id, { scale })}
      onReset={(id) => setArtwork((current) => resetDesignImage(current, id))} onClose={() => {}} />
  </main>
}
createRoot(document.getElementById('fixture')!).render(<Fixture />)

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
const checks: string[] = []
const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('#basic-image-sheet button')]
const button = (text: string) => buttons().find((item) => item.textContent?.includes(text))!
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
async function until(predicate: () => boolean) {
  const deadline = Date.now() + 5000
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('Timeout')
    await frame()
  }
  await frame()
}
async function run() {
  await until(() => Boolean(button('SVG estático')))
  check(Boolean(button('Adorno 12')), 'Se detectan todos los assets, incluso los estáticos')
  const list = button('Adorno 12').parentElement!
  check(getComputedStyle(list).overflowY === 'auto' && list.scrollHeight > list.clientHeight, 'La lista de assets permite desplazarse')
  button('SVG estático').click()
  await until(() => Boolean(document.querySelector('input[aria-label="Código hexadecimal de la imagen SVG"]')))
  check(!button('Cambiar imagen') && !document.querySelector('input[type="file"]'), 'SVG estático permite color pero no reemplazo')
  const input = document.querySelector<HTMLInputElement>('input[aria-label="Código hexadecimal de la imagen SVG"]')!
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '#abcdef')
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await until(() => document.querySelector('#artwork feFlood')?.getAttribute('flood-color') === '#abcdef')
  check(true, 'Cambiar el color SVG actualiza el arte sin reemplazar el asset')
  const detail = input.closest('.be-brand-slide-in')!
  check(getComputedStyle(detail).overflowY === 'auto', 'Los controles de color y restablecer son desplazables')
  button('Reestablecer').click()
  await until(() => !document.querySelector('#artwork feFlood'))
  check(true, 'Restablecer recupera los colores originales')
  document.querySelector<HTMLButtonElement>('button[aria-label="Volver a Imágenes"]')!.click()
  await until(() => Boolean(button('SVG vinculado')))
  button('SVG vinculado').click()
  await until(() => Boolean(button('Cambiar imagen')))
  check(Boolean(document.querySelector('input[type="file"][accept*="image/svg+xml"]')), 'Asset dinámico permite reemplazo, incluido SVG')
  check(Boolean(document.querySelector('input[aria-label="Código hexadecimal de la imagen SVG"]')), 'Asset SVG dinámico también permite cambiar el color')
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  const result = document.getElementById('results')!
  result.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  result.dataset.passed = 'false'
})
