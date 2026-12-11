import { ArrowLeft2, X } from 'reicon-react'
import { Button } from '@/ui/components/Button'

type Props = {
  onReset: () => void
  onClose: () => void
}

export function PositionSheet({ onReset, onClose }: Props) {
  return (
    <section id="basic-position-sheet" role="dialog" aria-modal="false" aria-labelledby="basic-position-title" className="be-sheet be-position-sheet">
      <header className="flex shrink-0 items-center justify-between px-5 py-3">
        <div className="flex items-center gap-3"><button type="button" onClick={onClose} aria-label="Volver al diseño" className="rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button><h2 id="basic-position-title" className="font-display text-lg font-semibold">Posición</h2></div>
        <button type="button" onClick={onClose} aria-label="Cerrar Posición" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button>
      </header>
      <div className="overflow-y-auto px-5 pb-4 pt-1">
        <p className="text-sm text-muted">Toca un elemento y arrástralo libremente para cambiar de posición.</p>
        <Button type="button" variant="secondary" onClick={onReset} className="mt-4 w-full">Reestablecer</Button>
      </div>
    </section>
  )
}
