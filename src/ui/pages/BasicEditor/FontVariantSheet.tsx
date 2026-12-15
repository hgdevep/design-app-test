import { CheckCircle } from 'reicon-react'
import type { BusinessFont } from '@/data/entities/BusinessFont'
import { getFontVariantLabel } from '@/helpers/designText'
import { FullSheetMenu } from '@/ui/components/FullSheetMenu'

export function FontVariantSheet({ font, roleLabel, selectedId, onSelect, onClose }: {
  font: BusinessFont | undefined
  roleLabel: string
  selectedId?: string
  onSelect: (id: string | null) => void
  onClose: () => void
}) {
  const variants = [...font?.variants ?? []].sort((a, b) => a.weight - b.weight || a.style.localeCompare(b.style))
  return <FullSheetMenu title={`Variante para ${roleLabel.toLocaleLowerCase()}`} description={font?.name ?? 'Selecciona primero una fuente.'} onClose={onClose}>
    <div className="inventory-scroll mt-5 min-h-0 flex-1 divide-y divide-border overflow-y-auto border-y border-border" aria-label="Variantes disponibles">
      <button type="button" aria-pressed={!selectedId} onClick={() => onSelect(null)} className="flex min-h-16 w-full items-center justify-between gap-4 py-4 text-left text-sm transition hover:bg-neutral/60">
        Original de la plantilla{!selectedId && <CheckCircle size={22} weight="Filled" aria-label="Seleccionada" />}
      </button>
      {variants.map((variant) => <button key={variant.id} type="button" aria-label={getFontVariantLabel(variant)} aria-pressed={variant.id === selectedId} onClick={() => onSelect(variant.id)} className="flex min-h-16 w-full items-center justify-between gap-4 py-4 text-left transition hover:bg-neutral/60">
        <span className={`text-sm ${variant.id === selectedId ? 'font-semibold' : ''}`}>{getFontVariantLabel(variant)}</span>
        <span className="flex shrink-0 items-center gap-3"><span className="text-3xl tracking-[-0.08em]" style={{ fontFamily: font?.cssFamily, fontWeight: variant.weight, fontStyle: variant.style }} aria-hidden>Aa</span>{variant.id === selectedId && <CheckCircle size={22} weight="Filled" aria-label="Seleccionada" />}</span>
      </button>)}
      {variants.length === 0 && <p className="py-5 text-sm text-muted">Esta fuente no tiene variantes disponibles en el catálogo.</p>}
    </div>
  </FullSheetMenu>
}
