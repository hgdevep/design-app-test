import { useState } from 'react'
import { ArrowLeft2, ArrowRight, NoteText, Palette, ParagraphSpacing, Size, Text, X } from 'reicon-react'
import { HexColorInput, HexColorPicker } from 'react-colorful'
import type { BusinessFont } from '@/data/entities/BusinessFont'
import type { TemplateTextWeight } from '@/data/entities/DesignTemplate'
import { Button } from '@/ui/components/Button'
import { FontSelectionSheet, type LoadFontPage } from '@/ui/components/FontSelectionSheet'
import { getFontVariantLabel } from '@/helpers/designText'
import { FontVariantSheet } from './FontVariantSheet'
import type { EditableDesignText } from '@/helpers/designTextContent'

type Role = 'title' | 'subtitle' | 'body'
type ColorRole = Role | 'price'
const roles: Role[] = ['title', 'subtitle', 'body']
const labels: Record<ColorRole, string> = { title: 'Títulos', subtitle: 'Subtítulos', body: 'Textos', price: 'Precio' }

type Props = {
  texts: EditableDesignText[]
  onText: (path: string, value: string) => void
  fonts: BusinessFont[]
  loadFonts?: LoadFontPage
  fontIds: Partial<Record<Role, string | null>>
  scales: Partial<Record<Role, number>>
  weights: Partial<Record<Role, TemplateTextWeight>>
  variantIds: Partial<Record<Role, string>>
  lineHeights: Record<Role, number>
  colors: Partial<Record<ColorRole, string>>
  hasPriceBindings?: boolean
  onFont: (role: Role, font: BusinessFont | null) => void
  onScale: (role: Role, value: number) => void
  onVariant: (role: Role, id: string | null) => void
  onLineHeight: (role: Role, value: number) => void
  onColor: (role: ColorRole, value: string) => void
  onResetTypography: () => void
  onResetScales: () => void
  onResetLineHeights: () => void
  onResetColors: () => void
  onClose: () => void
}

export function TextSettingsSheet({ texts, onText, fonts, loadFonts, fontIds, scales, weights, variantIds, lineHeights, colors, hasPriceBindings = false, onFont, onScale, onVariant, onLineHeight, onColor, onResetTypography, onResetScales, onResetLineHeights, onResetColors, onClose }: Props) {
  const [section, setSection] = useStateSection()
  const [selectedContent, setSelectedContent] = useState<{ path: string; multiline: boolean } | null>(null)
  const selectedText = texts.find((text) => text.path === selectedContent?.path)
  const [selectedTextColor, setSelectedTextColor] = useState<ColorRole | null>(null)
  const [picker, setPicker] = useState<{ role: Role; type: 'font' | 'variant' } | null>(null)
  const title = section === 'menu' ? 'Textos' : section === 'content' ? selectedText?.label ?? 'Editar textos' : section === 'typography' ? 'Tipografías' : section === 'sizes' ? 'Tamaños' : section === 'lineHeight' ? 'Interlineado' : 'Colores'
  return (
    <section id="basic-text-sheet" role="dialog" aria-modal="false" aria-labelledby="basic-text-title" className="be-sheet">
      <header className="flex shrink-0 items-center justify-between px-5 py-3">
        <div className="flex min-w-0 items-center gap-3">
          {section !== 'menu' && <button type="button" onClick={() => selectedText ? setSelectedContent(null) : setSection('menu')} aria-label={selectedText ? 'Volver a la lista de textos' : 'Volver a Textos'} className="shrink-0 rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button>}
          <h2 id="basic-text-title" className="truncate font-display text-lg font-semibold">{title}</h2>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar Textos" className="shrink-0 rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button>
      </header>
      {section === 'menu' && <div className="be-brand-content divide-y divide-border px-5" aria-label="Opciones de textos">
        <button type="button" onClick={() => setSection('content')} className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold transition hover:bg-neutral/60"><span className="flex items-center gap-3"><NoteText size={21} weight="Outline" aria-hidden />Editar textos</span><ArrowRight size={19} weight="Outline" aria-hidden /></button>
        <button type="button" onClick={() => setSection('typography')} className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold transition hover:bg-neutral/60"><span className="flex items-center gap-3"><Text size={21} weight="Outline" aria-hidden />Tipografías</span><ArrowRight size={19} weight="Outline" aria-hidden /></button>
        <button type="button" onClick={() => setSection('sizes')} className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold transition hover:bg-neutral/60"><span className="flex items-center gap-3"><Size size={21} weight="Outline" aria-hidden />Tamaños</span><ArrowRight size={19} weight="Outline" aria-hidden /></button>
        <button type="button" onClick={() => setSection('lineHeight')} className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold transition hover:bg-neutral/60"><span className="flex items-center gap-3"><ParagraphSpacing size={21} weight="Outline" aria-hidden />Interlineado</span><ArrowRight size={19} weight="Outline" aria-hidden /></button>
        <button type="button" onClick={() => setSection('colors')} className="flex w-full items-center justify-between py-4 text-left text-sm font-semibold transition hover:bg-neutral/60"><span className="flex items-center gap-3"><Palette size={21} weight="Outline" aria-hidden />Colores</span><ArrowRight size={19} weight="Outline" aria-hidden /></button>
      </div>}
      {section !== 'menu' && <div key={section} className="be-brand-content be-brand-slide-in px-5 py-2">
        {section === 'content' && !selectedText && <div className="divide-y divide-border" aria-label="Textos editables">
          {texts.length ? texts.map((text) => <button key={text.path} type="button" aria-label={`Editar texto: ${text.label}`} onClick={() => setSelectedContent({ path: text.path, multiline: text.multiline })} className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-neutral/60">
            <span className="flex h-14 w-16 shrink-0 items-center justify-center rounded-xl border border-border bg-neutral"><Text size={24} weight="Outline" aria-hidden /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{text.label}</span><span className="mt-1 block truncate text-xs text-muted">{text.value || 'Sin texto'}</span></span><ArrowRight size={19} weight="Outline" aria-hidden />
          </button>) : <p className="py-4 text-sm text-muted">Esta plantilla no tiene textos editables.</p>}
        </div>}
        {section === 'content' && selectedText && <label key={selectedText.path} className="block py-2">
          <span className="mb-2 block text-sm font-semibold">{selectedText.label}</span>
          {selectedContent?.multiline
            ? <textarea autoFocus aria-label={`Editar ${selectedText.label}`} value={selectedText.value} onChange={(event) => onText(selectedText.path, event.target.value)} rows={3} className="block w-full min-w-0 resize-y rounded-xl border border-border bg-paper px-3 py-3 text-base outline-none focus:border-creative-purple" />
            : <input autoFocus type="text" aria-label={`Editar ${selectedText.label}`} value={selectedText.value} onChange={(event) => onText(selectedText.path, event.target.value)} className="block h-11 w-full min-w-0 rounded-xl border border-border bg-paper px-3 text-base outline-none focus:border-creative-purple" />}
        </label>}
        {section === 'typography' && <div className="space-y-3">
          {roles.map((role) => {
            const font = fonts.find((entry) => entry.id === fontIds[role])
            const variant = font?.variants.find((entry) => entry.id === variantIds[role])
            const variantLabel = variant ? getFontVariantLabel(variant) : weights[role] ? `Peso ${weights[role]} · personalizado` : 'Original de la plantilla'
            return <div key={role} className="grid gap-2 border-b border-border pb-3">
              <h3 className="text-sm font-semibold">{labels[role]}</h3>
              <button type="button" aria-label={`Fuente para ${labels[role].toLocaleLowerCase()}`} onClick={() => setPicker({ role, type: 'font' })} className="flex h-14 w-full items-center gap-3 rounded-xl text-left text-sm outline-none transition hover:bg-neutral/60 focus:ring-2 focus:ring-acid-green">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink text-xl font-normal tracking-[-0.08em] text-paper" style={{ fontFamily: font?.cssFamily ?? 'inherit' }} aria-hidden>Aa</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{font?.name ?? 'Seleccionar fuente'}</span>
                <ArrowRight size={19} weight="Outline" aria-hidden />
              </button>
              <button type="button" aria-label={`Variante para ${labels[role].toLocaleLowerCase()}`} onClick={() => setPicker({ role, type: 'variant' })} className="flex min-h-11 w-full items-center gap-3 rounded-xl text-left text-sm outline-none transition hover:bg-neutral/60 focus:ring-2 focus:ring-acid-green">
                <span>Variante</span><span className="min-w-0 flex-1 truncate text-right text-muted">{variantLabel}</span><ArrowRight size={19} weight="Outline" aria-hidden />
              </button>
            </div>
          })}
          <Button type="button" variant="secondary" onClick={onResetTypography} className="w-full">Reestablecer</Button>
        </div>}
        {section === 'sizes' && <div className="space-y-2">
          {roles.map((role) => {
            const scale = scales[role] ?? 1
            return <div key={role} className="flex items-center justify-between gap-3 py-2"><span className="text-sm font-semibold">{labels[role]}</span><div className="flex items-center gap-2"><button type="button" disabled={scale <= 0.5} onClick={() => onScale(role, Math.max(0.5, scale - 0.1))} aria-label={`Reducir tamaño de ${labels[role].toLocaleLowerCase()}`} className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">−</button><span className="w-14 text-center text-sm">{Math.round(scale * 100)}%</span><button type="button" disabled={scale >= 2} onClick={() => onScale(role, Math.min(2, scale + 0.1))} aria-label={`Aumentar tamaño de ${labels[role].toLocaleLowerCase()}`} className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">+</button></div></div>
          })}
          <Button type="button" variant="secondary" onClick={onResetScales} className="mt-2 w-full">Reestablecer</Button>
        </div>}
        {section === 'lineHeight' && <div className="space-y-2">
          {roles.map((role) => {
            const value = lineHeights[role]
            return <div key={role} className="flex items-center justify-between gap-3 py-2">
              <span className="text-sm font-semibold">{labels[role]}</span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={value <= 0.8} onClick={() => onLineHeight(role, Math.max(0.8, Number((value - 0.1).toFixed(2))))} aria-label={`Reducir interlineado de ${labels[role].toLocaleLowerCase()}`} className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">−</button>
                <output aria-label={`Interlineado de ${labels[role].toLocaleLowerCase()}`} className="w-14 text-center text-sm">{Number(value.toFixed(2)).toLocaleString('es-ES')}×</output>
                <button type="button" disabled={value >= 3} onClick={() => onLineHeight(role, Math.min(3, Number((value + 0.1).toFixed(2))))} aria-label={`Aumentar interlineado de ${labels[role].toLocaleLowerCase()}`} className="h-9 w-9 rounded-lg border border-ink/30 text-lg disabled:opacity-40">+</button>
              </div>
            </div>
          })}
          <Button type="button" variant="secondary" onClick={onResetLineHeights} className="mt-2 w-full">Reestablecer</Button>
        </div>}
        {section === 'colors' && <div className="space-y-2">
          {roles.map((role) => <button key={role} type="button" onClick={() => setSelectedTextColor(role)} className="flex w-full items-center gap-3 rounded-xl py-2 text-left transition hover:bg-neutral/60">
            <span className="h-11 w-11 shrink-0 rounded-xl border border-border" style={{ backgroundColor: colors[role] ?? '#111111' }} aria-hidden />
            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{labels[role]}</span><span className="mt-1 block text-sm text-ink">{colors[role] ?? '#111111'}</span></span>
            <ArrowRight size={19} weight="Outline" aria-hidden />
          </button>)}
          {hasPriceBindings && colors.price && <div className="mt-5 border-t border-border pt-4">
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
      {picker?.type === 'font' && <FontSelectionSheet role={picker.role} fonts={fonts} loadFonts={loadFonts} selectedId={fontIds[picker.role] ?? null}
        onSelect={(font) => { onFont(picker.role, font); setPicker(null) }} onDefault={() => { onFont(picker.role, null); setPicker(null) }} onClose={() => setPicker(null)} />}
      {picker?.type === 'variant' && <FontVariantSheet font={fonts.find((font) => font.id === fontIds[picker.role])} roleLabel={labels[picker.role]} selectedId={variantIds[picker.role]}
        onSelect={(id) => { onVariant(picker.role, id); setPicker(null) }} onClose={() => setPicker(null)} />}
    </section>
  )
}

function useStateSection() {
  const [section, setSection] = useState<'menu' | 'content' | 'typography' | 'sizes' | 'lineHeight' | 'colors'>('menu')
  return [section, setSection] as const
}
