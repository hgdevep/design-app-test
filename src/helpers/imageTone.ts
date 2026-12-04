export type ImageTone = 'light' | 'dark' | 'mixed'

export async function detectImageTone(source: string): Promise<ImageTone> {
  if (!source) return 'mixed'
  return new Promise((resolve) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        const size = 64
        canvas.width = size
        canvas.height = size
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) {
          resolve('mixed')
          return
        }

        context.drawImage(image, 0, 0, size, size)
        const pixels = context.getImageData(0, 0, size, size).data
        let visiblePixels = 0
        let lightPixels = 0
        let darkPixels = 0

        for (let index = 0; index < pixels.length; index += 4) {
          const alpha = pixels[index + 3]
          if (alpha < 32) continue
          const luminance = (0.299 * pixels[index]) + (0.587 * pixels[index + 1]) + (0.114 * pixels[index + 2])
          visiblePixels += 1
          if (luminance >= 235) lightPixels += 1
          if (luminance <= 20) darkPixels += 1
        }

        if (visiblePixels === 0) {
          resolve('mixed')
          return
        }
        if (lightPixels / visiblePixels >= 0.72) {
          resolve('light')
          return
        }
        if (darkPixels / visiblePixels >= 0.72) {
          resolve('dark')
          return
        }
        resolve('mixed')
      } catch {
        resolve('mixed')
      }
    }
    image.onerror = () => resolve('mixed')
    image.src = source
  })
}

export function contrastTextColor(hex: string): '#111111' | '#FFFFFF' {
  const normalized = hex.replace('#', '')
  if (!/^[\da-f]{6}$/i.test(normalized)) return '#111111'
  const red = Number.parseInt(normalized.slice(0, 2), 16) / 255
  const green = Number.parseInt(normalized.slice(2, 4), 16) / 255
  const blue = Number.parseInt(normalized.slice(4, 6), 16) / 255
  const luminance = [red, green, blue].map((channel) => channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    .reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0)
  return luminance > 0.179 ? '#111111' : '#FFFFFF'
}
