import { useRef, useState } from 'react'
import { ArrowLeft2, ArrowRight, X } from 'reicon-react'
import { Button } from '@/ui/components/Button'

export type EditableDesignImage = { id: string; label: string; url: string }
type ImageOverride = { url: string; scale: number }

type Props = {
  images: EditableDesignImage[]
  overrides: Record<string, ImageOverride>
  onImage: (layerId: string, url: string) => void
  onScale: (layerId: string, scale: number) => void
  onReset: (layerId: string) => void
  onClose: () => void
}

export function ImageSettingsSheet({ images, overrides, onImage, onScale, onReset, onClose }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const selected = images.find((image) => image.id === selectedId)
  const selectedOverride = selected ? overrides[selected.id] : undefined
  return (
    <section id="basic-image-sheet" role="dialog" aria-modal="false" aria-labelledby="basic-image-title" className="be-sheet">
      <header className="flex shrink-0 items-center justify-between px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {selected && <button type="button" onClick={() => setSelectedId(null)} aria-label="Volver a Imágenes" className="rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button>}
          <h2 id="basic-image-title" className="font-display text-lg font-semibold">{selected ? selected.label : 'Imágenes'}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar Imágenes" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button>
      </header>
      {!selected && <div className="be-brand-content divide-y divide-border overflow-visible px-5">
        {images.length ? images.map((image) => <button key={image.id} type="button" onClick={() => setSelectedId(image.id)} className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-neutral/60">
          <span className="flex h-14 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-neutral"><img src={image.url} alt="" className="h-full w-full object-cover" /></span>
          <span className="min-w-0 flex-1 text-sm font-semibold">{image.label}</span><ArrowRight size={19} weight="Outline" aria-hidden />
        </button>) : <p className="py-4 text-sm text-muted">Esta plantilla no tiene imágenes editables.</p>}
      </div>}
      {selected && <div className="be-brand-content be-brand-slide-in overflow-visible px-5 py-2">
        <div className="rounded-2xl border border-border bg-paper p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-xl bg-neutral"><img src={selected.url} alt={`Imagen actual de ${selected.label}`} className="h-full w-full object-cover" /></div>
          <Button type="button" onClick={() => fileInput.current?.click()} className="mt-3 w-full">Cambiar imagen</Button>
          <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(event) => {
            const file = event.target.files?.[0]
            event.currentTarget.value = ''
            if (!file || file.size > 5 * 1024 * 1024) return
            const reader = new FileReader()
            reader.onload = () => { if (typeof reader.result === 'string') onImage(selected.id, reader.result) }
            reader.readAsDataURL(file)
          }} />
        </div>
         <div className="mt-4 flex items-center justify-between gap-3"><span className="text-sm font-semibold">Tamaño</span><div className="flex items-center gap-2"><button type="button" disabled={(selectedOverride?.scale ?? 1) <= 0.5} onClick={() => onScale(selected.id, Math.max(0.5, Number(((selectedOverride?.scale ?? 1) - 0.1).toFixed(2))))} aria-label="Reducir tamaño de imagen" className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">−</button><span className="w-14 text-center text-sm">{Math.round((selectedOverride?.scale ?? 1) * 100)}%</span><button type="button" disabled={(selectedOverride?.scale ?? 1) >= 2} onClick={() => onScale(selected.id, Math.min(2, Number(((selectedOverride?.scale ?? 1) + 0.1).toFixed(2))))} aria-label="Aumentar tamaño de imagen" className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">+</button></div></div>
        <Button type="button" variant="secondary" onClick={() => onReset(selected.id)} className="mt-4 w-full">Reestablecer</Button>
      </div>}
    </section>
  )
}

export function getEditableDesignImages(layers: Array<{ id: string; type: string; src?: string; isLogo?: boolean; name?: string; children?: Array<{ id: string; type: string; src?: string; isLogo?: boolean; name?: string; children?: unknown[] }> }>): EditableDesignImage[] {
  const result: EditableDesignImage[] = []
  const visit = (items: typeof layers) => {
    for (const layer of items) {
      const source = layer.src ?? ''
      if (layer.type === 'image' && layer.id !== 'background' && !layer.isLogo && !/\{\{\s*brand\.(logo|logoUrl)\s*\}\}/.test(source) && /\{\{\s*assets\./.test(source)) {
        result.push({ id: layer.id, label: `Imagen ${result.length + 1}`, url: source })
      }
      if (layer.children) visit(layer.children as typeof layers)
    }
  }
  visit(layers)
  return result
}
