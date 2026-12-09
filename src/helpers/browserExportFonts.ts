import { blobToDataUrl, withExportTimeout } from './browserExportResources.ts'
import type { ExportPage } from './designExportDocument.ts'

const limits = { families: 12, variants: 24, glyphs: 1024, requests: 48, cssBytes: 64_000, fileBytes: 2_000_000, totalBytes: 4_000_000 }
const generic: Record<string, string> = { 'sans-serif': 'Inter', 'system-ui': 'Inter', serif: 'Noto Serif', monospace: 'Roboto Mono', Arial: 'Arimo', Helvetica: 'Arimo' }
function fontFamily(text: Element) {
  const name = (text.getAttribute('font-family') ?? 'Inter').split(',')[0].trim().replace(/^['"]|['"]$/g, '')
  return generic[name] ?? name
}

type FontUse = { variants: Set<string>; glyphs: Set<string> }

/** One frozen, glyph-subsetted font set for the ENTIRE export. Never fetch a catalogue stylesheet. */
export class ExportFontResources {
  private files = new Map<string, Promise<string>>()
  private css = ''
  private bytes = 0
  private requests = 0
  private prepared = false
  private signal: AbortSignal

  constructor(signal: AbortSignal = AbortSignal.timeout(120000)) { this.signal = signal }

  async prepare(pages: ExportPage[]): Promise<void> {
    this.signal.throwIfAborted()
    const required = new Map<string, FontUse>()
    const manifest = new Map<string, string[]>()
    for (const page of pages) {
      this.signal.throwIfAborted()
      // DOMParser is inert: no stylesheet/font/image requests can be triggered here.
      const doc = new DOMParser().parseFromString(page.html, 'text/html')
      for (const link of doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) {
        const url = new URL(link.getAttribute('href') ?? '', window.location.href)
        if (url.hostname !== 'fonts.googleapis.com') continue
        for (const entry of url.searchParams.getAll('family')) {
          const [name, spec = ''] = entry.split(':')
          const [axes, values = ''] = spec.split('@')
          const variants = values.split(';').filter(Boolean).map((value) => axes === 'wght' ? `0,${value}` : value)
          manifest.set(name.toLowerCase(), variants)
        }
      }
      for (const text of doc.querySelectorAll('svg text')) {
        const family = fontFamily(text)
        const use = required.get(family) ?? { variants: new Set<string>(), glyphs: new Set<string>() }
        const weight = text.getAttribute('font-weight') ?? '400'
        use.variants.add(`${text.getAttribute('font-style') === 'italic' ? 1 : 0},${weight === 'bold' ? 700 : weight === 'normal' ? 400 : weight}`)
        for (const glyph of text.textContent ?? '') use.glyphs.add(glyph)
        required.set(family, use)
        if (required.size > limits.families || use.glyphs.size > limits.glyphs || [...required.values()].reduce((sum, font) => sum + font.variants.size, 0) > limits.variants) {
          throw new Error('La exportación supera el límite de fuentes o caracteres. Selecciona menos páginas o simplifica las fuentes.')
        }
      }
    }
    const rules: string[] = []
    for (const [family, use] of required) {
      const glyphs = [...use.glyphs].sort().join('')
      if (!glyphs) continue
      const available = manifest.get(family.toLowerCase()) ?? []
      const variants = [...new Set([...use.variants].map((wanted) => {
        if (!available.length || available.includes(wanted)) return wanted
        const [italic, weight] = wanted.split(',').map(Number)
        const sameStyle = available.filter((variant) => Number(variant.split(',')[0]) === italic)
        return [...(sameStyle.length ? sameStyle : available)].sort((a, b) => Math.abs(Number(a.split(',')[1]) - weight) - Math.abs(Number(b.split(',')[1]) - weight))[0]
      }))].sort()
      const params = new URLSearchParams({ family: `${family}:ital,wght@${variants.join(';')}`, text: glyphs, display: 'block' })
      const url = `https://fonts.googleapis.com/css2?${params}`
      if (url.length > 12000) throw new Error('La exportación contiene demasiados caracteres distintos para preparar las fuentes.')
      let response = await this.request(url, limits.cssBytes)
      // A real regular-only font can synthesize bold/italic; never substitute another family.
      if (response.status === 400) {
        response = await this.request(`https://fonts.googleapis.com/css2?${new URLSearchParams({ family, text: glyphs, display: 'block' })}`, limits.cssBytes)
      }
      if (!response.ok) throw new Error(`No se pudo cargar la fuente «${family}» para la exportación.`)
      const faces = (await response.blob.text()).match(/@font-face\s*\{[^}]*\}/g)
      if (!faces?.length) throw new Error(`La fuente «${family}» no está disponible para exportar.`)
      for (const face of faces) rules.push(await this.inline(face, url))
    }
    this.css = rules.join('\n')
    this.prepared = true
  }

  embed(doc: Document): string {
    this.signal.throwIfAborted()
    if (!this.prepared) throw new Error('Las fuentes de la exportación no están preparadas.')
    for (const text of doc.querySelectorAll('svg text')) text.setAttribute('font-family', fontFamily(text))
    return this.css
  }

  dispose() { this.files.clear(); this.css = '' }

  private async request(url: string, maxBytes: number): Promise<{ ok: boolean; status: number; blob: Blob }> {
    this.signal.throwIfAborted()
    if (++this.requests > limits.requests) throw new Error('Se excedió el límite de solicitudes de fuentes de la exportación.')
    const controller = new AbortController()
    const signal = AbortSignal.any([this.signal, controller.signal, AbortSignal.timeout(20000)])
    const response = await fetch(url, { credentials: 'omit', signal })
    const chunks: Uint8Array<ArrayBuffer>[] = []
    const reader = response.body?.getReader()
    let size = 0
    try {
      if (Number(response.headers.get('content-length')) > maxBytes) throw new Error('Una fuente de la exportación supera el límite de memoria.')
      if (!reader) throw new Error('No se pudo leer una fuente de la exportación.')
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        size += chunk.value.byteLength
        this.bytes += chunk.value.byteLength
        if (size > maxBytes || this.bytes > limits.totalBytes) throw new Error('Las fuentes de la exportación superan el límite de memoria.')
        chunks.push(new Uint8Array(chunk.value))
      }
      return { ok: response.ok, status: response.status, blob: new Blob(chunks, { type: response.headers.get('content-type') ?? '' }) }
    } catch (error) {
      controller.abort()
      await reader?.cancel().catch(() => undefined)
      throw error
    } finally { reader?.releaseLock() }
  }

  private async inline(css: string, base: string): Promise<string> {
    for (const match of [...css.matchAll(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g)]) {
      const source = new URL(match[2], base).href
      let pending = this.files.get(source)
      if (!pending) {
        pending = (async () => {
          const response = await this.request(source, limits.fileBytes)
          if (!response.ok) throw new Error('No se pudo incrustar una fuente de la exportación. Revisa tu conexión.')
          try { await withExportTimeout(new FontFace('ExportResourceValidation', await response.blob.arrayBuffer()).load(), this.signal) }
          catch (error) {
            this.signal.throwIfAborted()
            throw new Error('Una fuente de la exportación no es válida o no se pudo decodificar.', { cause: error })
          }
          return blobToDataUrl(response.blob)
        })()
        this.files.set(source, pending)
      }
      css = css.replaceAll(match[0], `url("${await pending}")`)
    }
    return css.replace(/local\([^)]*\)\s*,?\s*/g, '')
  }
}
