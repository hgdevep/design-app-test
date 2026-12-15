import { useRef, useState } from 'react'
import { ArrowLeft2, ArrowRight, X } from 'reicon-react'
import { HexColorInput, HexColorPicker } from 'react-colorful'
import type { TemplateImageOverride } from '@/data/entities/DesignTemplate'
import type { EditableDesignImage } from '@/helpers/designImages'
import { Button } from '@/ui/components/Button'
import { useImageTone } from '@/ui/hooks/useImageTone'
import { tintedImageTone } from '@/helpers/imageTone'

type Props = {
  images: EditableDesignImage[]
  overrides: Record<string, TemplateImageOverride>
  onImage: (layerId: string, url: string) => void
  onScale: (layerId: string, scale: number) => void
  onTint: (layerId: string, color: string) => void
  onReset: (layerId: string) => void
  onClose: () => void
}

export function ImageSettingsSheet({ images, overrides, onImage, onScale, onTint, onReset, onClose }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [error, setError] = useState('')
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
      {!selected && <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto px-5">
        {images.length ? images.map((image) => <button key={image.id} type="button" onClick={() => { setError(''); setSelectedId(image.id) }} className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-neutral/60">
          <span className="flex h-14 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-neutral"><DesignImagePreview image={image} /></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{image.label}</span><span className="mt-1 block text-xs text-muted">{image.replaceable ? 'Reemplazable' : 'Imagen estática'}{image.isSvg ? ' · SVG' : ''}</span></span><ArrowRight size={19} weight="Outline" aria-hidden />
        </button>) : <p className="py-4 text-sm text-muted">Esta plantilla no tiene imágenes. Los logotipos se administran en Marca y color.</p>}
      </div>}
      {selected && <div className="be-brand-slide-in min-h-0 flex-1 overflow-y-auto px-5 py-2">
        <div className="rounded-2xl border border-border bg-paper p-3">
          <div className="flex h-36 items-center justify-center overflow-hidden rounded-xl bg-neutral"><DesignImagePreview image={selected} /></div>
          {selected.replaceable ? <Button type="button" onClick={() => { setError(''); fileInput.current?.click() }} className="mt-3 w-full">Cambiar imagen</Button> : <p className="mt-3 text-sm text-muted">Esta imagen es estática y no se puede reemplazar.</p>}
          {selected.replaceable && <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="sr-only" onChange={(event) => {
            const file = event.target.files?.[0]
            event.currentTarget.value = ''
            if (!file) return
            if (file.size > 5 * 1024 * 1024) { setError('La imagen debe pesar como máximo 5 MB.'); return }
            if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) { setError('Selecciona una imagen PNG, JPG, WebP, GIF o SVG.'); return }
            const reader = new FileReader()
            reader.onload = () => { if (typeof reader.result === 'string') onImage(selected.id, reader.result) }
            reader.onerror = () => setError('No se pudo leer la imagen.')
            reader.readAsDataURL(file)
          }} />}
          {error && <p role="alert" className="mt-2 text-sm text-muted">{error}</p>}
        </div>
        {selected.isSvg && <fieldset className="mt-4">
          <legend className="mb-3 text-sm font-semibold">Color del SVG</legend>
          <p className="mb-3 text-xs text-muted">Aplica un color uniforme conservando la transparencia.</p>
          <HexColorPicker color={selected.tint ?? '#111111'} onChange={(color) => onTint(selected.id, color)} className="!h-[180px] !w-full" aria-label="Color de la imagen SVG" />
          <label className="mt-3 flex items-center gap-3 text-sm"><span>Código HEX</span><HexColorInput prefixed color={selected.tint ?? '#111111'} onChange={(color) => { if (/^#[\da-f]{6}$/i.test(color)) onTint(selected.id, color) }} aria-label="Código hexadecimal de la imagen SVG" className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-paper px-3 uppercase outline-none focus:border-creative-purple" /></label>
        </fieldset>}
         <div className="mt-4 flex items-center justify-between gap-3"><span className="text-sm font-semibold">Tamaño</span><div className="flex items-center gap-2"><button type="button" disabled={(selectedOverride?.scale ?? 1) <= 0.5} onClick={() => onScale(selected.id, Math.max(0.5, Number(((selectedOverride?.scale ?? 1) - 0.1).toFixed(2))))} aria-label="Reducir tamaño de imagen" className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">−</button><span className="w-14 text-center text-sm">{Math.round((selectedOverride?.scale ?? 1) * 100)}%</span><button type="button" disabled={(selectedOverride?.scale ?? 1) >= 2} onClick={() => onScale(selected.id, Math.min(2, Number(((selectedOverride?.scale ?? 1) + 0.1).toFixed(2))))} aria-label="Aumentar tamaño de imagen" className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">+</button></div></div>
        <Button type="button" variant="secondary" onClick={() => onReset(selected.id)} className="mt-4 w-full">Reestablecer</Button>
      </div>}
    </section>
  )
}

function DesignImagePreview({ image }: { image: EditableDesignImage }) {
  const tinted = image.isSvg && Boolean(image.tint)
  const originalTone = useImageTone(tinted ? '' : image.url)
  const tone = tinted ? tintedImageTone(image.tint!) : originalTone
  const background = tone === 'light' ? 'bg-ink' : tone === 'dark' ? 'bg-paper' : 'bg-neutral'
  if (!image.url) return <span className="px-2 text-xs text-muted">Sin imagen</span>
  return <span data-image-tone={tone} className={`flex h-full w-full items-center justify-center ${background}`}>{image.isSvg && image.tint
    ? <span role="img" aria-label={image.label} className="block h-full w-full" style={{ backgroundColor: image.tint, maskImage: `url(${JSON.stringify(image.url)})`, maskSize: 'contain', maskRepeat: 'no-repeat', maskPosition: 'center' }} />
    : <img src={image.url} alt={image.label} className="h-full w-full object-contain" />}</span>
}
