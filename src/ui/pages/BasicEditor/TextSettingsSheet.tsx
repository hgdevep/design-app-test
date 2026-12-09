import { useState } from 'react'
import { ArrowLeft2, ArrowRight, Palette, Size, Text, X } from 'reicon-react'
import { HexColorInput, HexColorPicker } from 'react-colorful'
import type { BusinessFont } from '@/data/entities/BusinessFont'
import { Button } from '@/ui/components/Button'

type Role = 'title' | 'subtitle' | 'body'
type ColorRole = Role | 'price'
const roles: Role[] = ['title', 'subtitle', 'body']
const labels: Record<ColorRole, string> = { title: 'Títulos', subtitle: 'Subtítulos', body: 'Textos', price: 'Precio' }

type Props = {
  fonts: BusinessFont[]
  fontIds: Partial<Record<Role, string | null>>
  scales: Partial<Record<Role, number>>
  colors: Partial<Record<ColorRole, string>>
  onFont: (role: Role, id: string) => void
  onScale: (role: Role, value: number) => void
  onColor: (role: ColorRole, value: string) => void
  onResetTypography: () => void
  onResetScales: () => void
  onResetColors: () => void
  onClose: () => void
}

export function TextSettingsSheet({ fonts, fontIds, scales, colors, onFont, onScale, onColor, onResetTypography, onResetScales, onResetColors, onClose }: Props) {
  const [section, setSection] = useStateSection()
  const [selectedTextColor, setSelectedTextColor] = useState<ColorRole | null>(null)
  const title = section === 'menu' ? 'Textos' : section === 'typography' ? 'Tipografías' : section === 'sizes' ? 'Tamaños' : 'Colores'
  return (
    <section id="basic-text-sheet" role="dialog" aria-modal="false" aria-labelledby="basic-text-title" className="be-sheet">
      <header className="flex shrink-0 items-center justify-between px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {section !== 'menu' && <button type="button" onClick={() => setSection('menu')} aria-label="Volver a Textos" className="rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button>}
          <h2 id="basic-text-title" className="font-display text-lg font-semibold">{title}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar Textos" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button>
      </header>
      {section === 'menu' && <div className="be-brand-content divide-y divide-border px-5" aria-label="Opciones de textos">
        <button type="button" onClick={() => setSection('typography')} className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold transition hover:bg-neutral/60"><span className="flex items-center gap-3"><Text size={21} weight="Outline" aria-hidden />Tipografías</span><ArrowRight size={19} weight="Outline" aria-hidden /></button>
        <button type="button" onClick={() => setSection('sizes')} className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold transition hover:bg-neutral/60"><span className="flex items-center gap-3"><Size size={21} weight="Outline" aria-hidden />Tamaños</span><ArrowRight size={19} weight="Outline" aria-hidden /></button>
        <button type="button" onClick={() => setSection('colors')} className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold transition hover:bg-neutral/60"><span className="flex items-center gap-3"><Palette size={21} weight="Outline" aria-hidden />Colores</span><ArrowRight size={19} weight="Outline" aria-hidden /></button>
      </div>}
      {section !== 'menu' && <div key={section} className="be-brand-content be-brand-slide-in px-5 py-2">
        {section === 'typography' && <div className="space-y-3">
          {roles.map((role) => <label key={role} className="grid gap-1.5 text-sm font-semibold">{labels[role]}
            <select value={fontIds[role] ?? ''} onChange={(event) => onFont(role, event.target.value)} className="h-11 w-full rounded-xl border border-border bg-paper px-3 font-normal outline-none focus:border-creative-purple">
              <option value="">Predeterminada del negocio</option>
              {fonts.map((font) => <option key={font.id} value={font.id}>{font.name}</option>)}
            </select>
          </label>)}
          <Button type="button" variant="secondary" onClick={onResetTypography} className="w-full">Reestablecer</Button>
        </div>}
        {section === 'sizes' && <div className="space-y-2">
          {roles.map((role) => {
            const scale = scales[role] ?? 1
            return <div key={role} className="flex items-center justify-between gap-3 py-2"><span className="text-sm font-semibold">{labels[role]}</span><div className="flex items-center gap-2"><button type="button" disabled={scale <= 0.5} onClick={() => onScale(role, Math.max(0.5, scale - 0.1))} aria-label={`Reducir tamaño de ${labels[role].toLocaleLowerCase()}`} className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">−</button><span className="w-14 text-center text-sm">{Math.round(scale * 100)}%</span><button type="button" disabled={scale >= 2} onClick={() => onScale(role, Math.min(2, scale + 0.1))} aria-label={`Aumentar tamaño de ${labels[role].toLocaleLowerCase()}`} className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">+</button></div></div>
          })}
          <Button type="button" variant="secondary" onClick={onResetScales} className="mt-2 w-full">Reestablecer</Button>
        </div>}
        {section === 'colors' && <div className="space-y-2">
          {roles.map((role) => <button key={role} type="button" onClick={() => setSelectedTextColor(role)} className="flex w-full items-center gap-3 rounded-xl py-2 text-left transition hover:bg-neutral/60">
            <span className="h-11 w-11 shrink-0 rounded-xl border border-border" style={{ backgroundColor: colors[role] ?? '#111111' }} aria-hidden />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{labels[role]}</span><span className="mt-1 block text-sm text-ink">{colors[role] ?? '#111111'}</span></span>
            <ArrowRight size={19} weight="Outline" aria-hidden />
          </button>)}
          {colors.price && <div className="mt-5 border-t border-border pt-4">
            <h3 className="mb-2 text-sm font-semibold">Adicionales</h3>
            <button type="button" onClick={() => setSelectedTextColor('price')} className="flex w-full items-center gap-3 rounded-xl py-2 text-left transition hover:bg-neutral/60">
              <span className="h-11 w-11 shrink-0 rounded-xl border border-border" style={{ backgroundColor: colors.price }} aria-hidden />
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Precio</span><span className="mt-1 block text-sm text-ink">{colors.price}</span></span>
              <ArrowRight size={19} weight="Outline" aria-hidden />
            </button>
          </div>}
          <Button type="button" variant="secondary" onClick={onResetColors} className="mt-4 w-full">Reestablecer</Button>
        </div>}
      </div>}
      {selectedTextColor && <div className="be-color-picker-sheet">
        <header className="flex shrink-0 items-center justify-between px-5 py-3">
          <div className="flex items-center gap-3"><button type="button" onClick={() => setSelectedTextColor(null)} aria-label="Volver a colores de textos" className="rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button><h3 className="font-display text-lg font-semibold">{labels[selectedTextColor]}</h3></div>
          <button type="button" onClick={() => setSelectedTextColor(null)} aria-label="Cerrar selector de color" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-hidden px-5 py-4">
          <HexColorPicker color={colors[selectedTextColor] ?? '#111111'} onChange={(value) => onColor(selectedTextColor, value.toUpperCase())} className="!h-[180px] !w-full" aria-label={`Selector de color de ${labels[selectedTextColor].toLocaleLowerCase()}`} />
          <label className="mt-4 flex items-center gap-3 text-sm"><span className="shrink-0 font-medium">Código HEX</span><HexColorInput prefixed color={colors[selectedTextColor] ?? '#111111'} onChange={(value) => { if (/^#[\da-f]{6}$/i.test(value)) onColor(selectedTextColor, value.toUpperCase()) }} aria-label={`Código hexadecimal de ${labels[selectedTextColor].toLocaleLowerCase()}`} className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-paper px-3 uppercase outline-none focus:border-creative-purple" /></label>
        </div>
      </div>}
    </section>
  )
}

function useStateSection() {
  const [section, setSection] = useState<'menu' | 'typography' | 'sizes' | 'colors'>('menu')
  return [section, setSection] as const
}
