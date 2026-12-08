const MAX_LOGO_COLORS = 3
const CHROMATIC_SATURATION_THRESHOLD = 0.2

function palettePriority(color: { saturation: number; area: number }): number {
  const areaWeight = Math.sqrt(Math.max(color.area, 0))
  const saturationWeight = color.saturation >= CHROMATIC_SATURATION_THRESHOLD
    ? 1 + color.saturation
    : 0

  // Los fondos fotográficos suelen ocupar más área que el símbolo del logo.
  // La saturación permite que un color de marca, como el naranja, quede antes
  // de un negro o gris dominante sin descartar esos tonos como alternativos.
  return saturationWeight + areaWeight
}

function loadImage(file: File): Promise<{ image: HTMLImageElement; objectUrl: string }> {
  const objectUrl = URL.createObjectURL(file)

  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      resolve({ image, objectUrl })
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('No se pudo leer el logotipo'))
    }
    image.src = objectUrl
  })
}

/**
 * Obtiene los tonos más representativos de un logotipo local.
 *
 * extract-colors trabaja en el navegador y descarta los píxeles transparentes
 * y el blanco casi puro, por lo que funciona con logotipos PNG y SVG sin
 * enviar la imagen a un servicio externo.
 */
export async function extractLogoColors(file: File): Promise<string[]> {
  const { extractColors } = await import('extract-colors')
  const { image, objectUrl } = await loadImage(file)
  try {
    const palette = await extractColors(image, {
      pixels: 64000,
      colorValidator: (red, green, blue, alpha) => alpha >= 125 && !(red > 250 && green > 250 && blue > 250),
    })

    return palette
      .sort((left, right) => palettePriority(right) - palettePriority(left))
      .slice(0, MAX_LOGO_COLORS)
      .map((color) => color.hex.toUpperCase())
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
