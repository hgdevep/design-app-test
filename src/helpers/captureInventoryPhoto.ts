/** Capture the visible camera area, preserving orientation and the 4 MiB API limit. */
export async function captureInventoryPhoto(video: HTMLVideoElement): Promise<File> {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) throw new Error('La cámara no está lista.')
  const bounds = video.getBoundingClientRect()
  const ratio = bounds.width > 0 && bounds.height > 0 ? bounds.width / bounds.height : video.videoWidth / video.videoHeight
  const sourceWidth = Math.min(video.videoWidth, video.videoHeight * ratio)
  const sourceHeight = Math.min(video.videoHeight, video.videoWidth / ratio)
  const scale = Math.min(1, 2400 / Math.max(sourceWidth, sourceHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(sourceWidth * scale))
  canvas.height = Math.max(1, Math.round(sourceHeight * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('No se pudo tomar la fotografía.')
  context.drawImage(video, (video.videoWidth - sourceWidth) / 2, (video.videoHeight - sourceHeight) / 2,
    sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height)
  for (const quality of [0.92, 0.8, 0.65]) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (blob && blob.size > 0 && blob.size <= 4 * 1024 * 1024) {
      return new File([blob], 'inventario.jpg', { type: 'image/jpeg' })
    }
  }
  throw new Error('No se pudo preparar la fotografía.')
}
