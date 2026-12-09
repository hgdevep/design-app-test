/** Generated documents are script-free and use a fixed viewport, never the phone's viewport. */
export async function withExportDocument<T>(html: string, size: { width: number; height: number }, render: (doc: Document) => Promise<T>, options: { skipFontLoading?: boolean; signal?: AbortSignal } = {}): Promise<T> {
  const { signal } = options
  signal?.throwIfAborted()
  if (options.skipFontLoading) {
    // Never attach the full catalogue CSS to a live PDF iframe. Geometry uses fixed SVG boxes.
    const inert = new DOMParser().parseFromString(html, 'text/html')
    inert.querySelectorAll('link[rel="stylesheet"], link[rel="preconnect"]').forEach((link) => link.remove())
    for (const style of inert.querySelectorAll('style')) style.textContent = (style.textContent ?? '').replace(/@font-face\s*\{[^}]*\}|@import[^;]+;/gi, '')
    html = `<!doctype html>${inert.documentElement.outerHTML}`
  }
  const frame = document.createElement('iframe')
  frame.style.cssText = `position:fixed;left:-100000px;top:0;width:${size.width}px;height:${size.height}px;border:0;`
  frame.title = 'Preparando exportación'
  frame.setAttribute('aria-hidden', 'true')
  frame.srcdoc = html
  const loaded = new Promise<void>((resolve, reject) => {
    frame.onload = () => resolve()
    frame.onerror = () => reject(new Error('No se pudo abrir el lienzo de exportación.'))
  })
  document.body.append(frame)
  try {
    await withExportTimeout(loaded, signal)
    const doc = frame.contentDocument!
    await withExportTimeout(ready(doc, signal), signal)
    await inlineSvgImages(doc, signal)
    signal?.throwIfAborted()
    return await render(doc)
  } finally { frame.remove() }
}

async function ready(doc: Document, signal?: AbortSignal) {
  await doc.fonts.ready
  await Promise.all(Array.from(doc.images).map((image) => image.decode()))
  await Promise.all(Array.from(doc.querySelectorAll('svg image')).map((element) => new Promise<void>((resolve, reject) => {
    const image = new Image()
    const abort = () => { image.src = ''; reject(signal!.reason) }
    const finish = (error?: Error) => {
      signal?.removeEventListener('abort', abort)
      if (error) reject(error)
      else resolve()
    }
    if (signal?.aborted) { reject(signal.reason); return }
    signal?.addEventListener('abort', abort, { once: true })
    image.crossOrigin = 'anonymous'
    image.onload = () => finish()
    image.onerror = () => finish(new Error('No se pudo cargar una imagen del diseño (URL o permisos CORS).'))
    image.src = element.getAttribute('href') ?? ''
  })))
}

/** An SVG drawn into canvas cannot depend on external nested image requests. */
async function inlineSvgImages(doc: Document, signal?: AbortSignal) {
  const cache = new Map<string, Promise<string>>()
  for (const element of doc.querySelectorAll('svg image')) {
    signal?.throwIfAborted()
    const source = element.getAttribute('href') ?? ''
    if (!source || source.startsWith('data:image/')) continue
    let pending = cache.get(source)
    if (!pending) {
      pending = (async () => {
        const response = await fetch(new URL(source, window.location.href), { credentials: 'omit', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(20000)]) : AbortSignal.timeout(20000) })
        if (!response.ok) throw new Error('No se pudo descargar una imagen del diseño.')
        const blob = await response.blob()
        if (!blob.type.startsWith('image/')) throw new Error('Un recurso del diseño no es una imagen válida.')
        return blobToDataUrl(blob)
      })()
      cache.set(source, pending)
    }
    element.setAttribute('href', await pending)
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('No se pudo preparar un recurso de la exportación.'))
    reader.readAsDataURL(blob)
  })
}

export async function withExportTimeout<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let onAbort: (() => void) | undefined
  try {
    // Attach a rejection handler even if cancellation has already occurred.
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('La carga tardó demasiado. Revisa las fuentes, imágenes y tu conexión.')), 30000)
        if (signal) {
          onAbort = () => reject(signal.reason)
          if (signal.aborted) onAbort()
          else signal.addEventListener('abort', onAbort, { once: true })
        }
      }),
    ])
  } finally {
    clearTimeout(timer)
    if (onAbort) signal?.removeEventListener('abort', onAbort)
  }
}
