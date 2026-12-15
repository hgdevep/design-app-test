import { useEffect, useState } from 'react'
import { detectImageTone, type ImageTone } from '@/helpers/imageTone'

export function useImageTone(source: string): ImageTone {
  const [result, setResult] = useState<{ source: string; tone: ImageTone }>({ source: '', tone: 'mixed' })

  useEffect(() => {
    let active = true
    void detectImageTone(source).then((detectedTone) => {
      if (active) setResult({ source, tone: detectedTone })
    })
    return () => {
      active = false
    }
  }, [source])

  return result.source === source ? result.tone : 'mixed'
}
