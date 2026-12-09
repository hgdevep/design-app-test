import { useState } from 'react'
import { ArrowLeft2, ArrowRight, Image, Palette, X } from 'reicon-react'
import { HexColorInput, HexColorPicker } from 'react-colorful'
import type { BusinessVisualResource } from '@/data/entities/BusinessProfile'
import { useImageTone } from '@/ui/hooks/useImageTone'
import { Button } from '@/ui/components/Button'

type Props = {
  logos: BusinessVisualResource[]
  logoUrl: string | null
  logoScale: number
  colors: string[]
  onLogo: (url: string) => void
  onColor: (index: number, color: string) => void
  onResetLogo: () => void
  onLogoScale: (scale: number) => void
  onResetColors: () => void
  onClose: () => void
}

export function BrandColorSheet({ logos, logoUrl, logoScale, colors, onLogo, onColor, onResetLogo, onLogoScale, onResetColors, onClose }: Props) {
  const [section, setSection] = useState<'menu' | 'logos' | 'colors'>('menu')
  const [selectedColor, setSelectedColor] = useState<number | null>(null)
  const color = selectedColor === null ? '#111111' : (colors[selectedColor] ?? '#111111')
  return (
    <section id="basic-brand-sheet" role="dialog" aria-modal="false" aria-labelledby="basic-brand-title" className="be-sheet">
      <header className="flex shrink-0 items-center justify-between px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {section !== 'menu' && <button type="button" onClick={() => setSection('menu')} aria-label="Volver a Marca y color" className="rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button>}
          <h2 id="basic-brand-title" className="font-display text-lg font-semibold">{section === 'menu' ? 'Marca y color' : section === 'logos' ? 'Logotipos' : 'Colores'}</h2>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onClose} aria-label="Cerrar Marca y color" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button>
        </div>
      </header>
      <div key={section} className="be-brand-content be-brand-slide-in overflow-visible px-5 py-4">
        {section === 'menu' && <div className="divide-y divide-border" aria-label="Opciones de marca y color">
          <button type="button" onClick={() => setSection('logos')} className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold transition hover:bg-neutral/60">
            <span className="flex items-center gap-3"><Image size={21} weight="Outline" aria-hidden />Logotipos</span><ArrowRight size={19} weight="Outline" aria-hidden />
          </button>
          <button type="button" onClick={() => setSection('colors')} className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold transition hover:bg-neutral/60">
            <span className="flex items-center gap-3"><Palette size={21} weight="Outline" aria-hidden />Colores</span><ArrowRight size={19} weight="Outline" aria-hidden />
          </button>
        </div>}
        {section === 'logos' && <fieldset>
          <legend className="sr-only">Logotipos</legend>
          {logos.length ? <div className="horizontal-scroll min-w-0 flex gap-2 overflow-x-auto overflow-y-hidden pb-1">{logos.map((logo, index) => (
            <LogoOption key={logo.id} logo={logo} index={index} selected={logoUrl === logo.url} onSelect={() => onLogo(logo.url)} />
          ))}</div> : <p className="text-sm text-muted">Tu negocio aún no tiene logotipos activos.</p>}
          <div className="mt-4 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">Tamaño</span>
            <div className="flex items-center gap-2">
              <button type="button" disabled={logoScale <= 0.5} onClick={() => onLogoScale(Math.max(0.5, Number((logoScale - 0.1).toFixed(2))))} aria-label="Reducir tamaño del logotipo" className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">−</button>
              <span className="w-14 text-center text-sm">{Math.round(logoScale * 100)}%</span>
              <button type="button" disabled={logoScale >= 2} onClick={() => onLogoScale(Math.min(2, Number((logoScale + 0.1).toFixed(2))))} aria-label="Aumentar tamaño del logotipo" className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">+</button>
            </div>
          </div>
          <Button type="button" variant="secondary" onClick={onResetLogo} className="mt-4 w-full">Reestablecer</Button>
        </fieldset>}
        {section === 'colors' && <fieldset>
          <legend className="sr-only">Colores del diseño</legend>
          <div className="space-y-1" role="group" aria-label="Seleccionar color del diseño">
            {colors.map((value, index) => <button key={index} type="button" onClick={() => setSelectedColor(index)} className="flex w-full items-center gap-3 rounded-xl py-2 text-left transition hover:bg-neutral/60">
              <span className="h-11 w-11 shrink-0 rounded-xl border border-border" style={{ backgroundColor: value }} aria-hidden />
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{index === 0 ? 'Fondo' : `Color ${index}`}</span><span className="mt-1 block text-sm text-ink">{value}</span></span>
              <ArrowRight size={19} weight="Outline" aria-hidden />
            </button>)}
          </div>
          <Button type="button" variant="secondary" onClick={onResetColors} className="mt-3 w-full">Reestablecer</Button>
        </fieldset>}
      </div>
      {selectedColor !== null && <div className="be-color-picker-sheet">
        <header className="flex shrink-0 items-center justify-between px-5 py-3">
          <h3 className="font-display text-lg font-semibold">{selectedColor === 0 ? 'Fondo' : `Color ${selectedColor}`}</h3>
          <button type="button" onClick={() => setSelectedColor(null)} aria-label="Cerrar selector de color" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <HexColorPicker color={color} onChange={(value) => onColor(selectedColor, value)} className="!h-[180px] !w-full" aria-label={`Selector del color ${selectedColor + 1}`} />
          <label className="mt-4 flex items-center gap-3 text-sm">
            <span className="shrink-0 font-medium">Código HEX</span>
            <HexColorInput prefixed color={color} onChange={(value) => { if (/^#[\da-f]{6}$/i.test(value)) onColor(selectedColor, value) }} aria-label={`Código hexadecimal del color ${selectedColor + 1}`} className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-paper px-3 uppercase outline-none focus:border-creative-purple" />
          </label>
        </div>
      </div>}
    </section>
  )
}

function LogoOption({ logo, index, selected, onSelect }: { logo: BusinessVisualResource; index: number; selected: boolean; onSelect: () => void }) {
  const tone = useImageTone(logo.url)
  const background = tone === 'light' ? 'bg-ink' : tone === 'dark' ? 'bg-paper' : 'bg-neutral'
  return <label className="w-20 shrink-0 cursor-pointer">
    <input className="peer sr-only" type="radio" name="design-logo" checked={selected} onChange={onSelect} aria-label={logo.name || `Logotipo ${index + 1}`} />
    <span className={`flex h-16 items-center justify-center overflow-hidden rounded-xl border-2 p-1.5 peer-checked:border-creative-purple peer-focus-visible:ring-2 peer-focus-visible:ring-creative-purple ${background}`}>
      <img src={logo.url} alt={logo.name || `Logotipo ${index + 1}`} className={`h-full w-full object-contain ${tone === 'light' ? 'p-2' : 'p-1'}`} />
    </span>
  </label>
}
