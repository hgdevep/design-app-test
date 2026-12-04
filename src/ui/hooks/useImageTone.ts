import { useEffect, useState } from 'react'
import { detectImageTone, type ImageTone } from '@/helpers/imageTone'

export function useImageTone(source: string): ImageTone {
  const [tone, setTone] = useState<ImageTone>('mixed')

  useEffect(() => {
    let active = true
    void detectImageTone(source).then((detectedTone) => {
      if (active) setTone(detectedTone)
    })
    return () => {
      active = false
    }
  }, [source])

  return tone
}
