/** Files must already be prepared: Web Share requires a fresh, direct user gesture. */
export function canShareExportImages(files: File[]): boolean {
  if (!files.length || !window.isSecureContext || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false
  try { return navigator.canShare({ files }) } catch { return false }
}

export async function shareExportImages(files: File[]): Promise<'SHARED' | 'CANCELLED' | 'UNSUPPORTED'> {
  if (!canShareExportImages(files)) return 'UNSUPPORTED'
  try {
    // No rendering, fetching or await before this call, so transient activation is preserved.
    await navigator.share({ files })
    return 'SHARED'
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') return 'CANCELLED'
    throw new Error('No se pudo abrir el menú del dispositivo. Puedes descargar las imágenes individualmente.', { cause: error })
  }
}

/** One click per file: never launch multiple automatic downloads, which mobile browsers may block. */
export function downloadExportFile(file: File) { downloadExportBlob(file, file.name) }

export function downloadExportBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.style.display = 'none'
  document.body.append(anchor)
  try { anchor.click() }
  finally {
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 60000)
  }
}
