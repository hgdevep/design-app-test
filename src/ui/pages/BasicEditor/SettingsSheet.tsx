import { ArrowLeft2, X } from 'reicon-react'

type Props = { showPaymentMethods: boolean; onPaymentMethods: (visible: boolean) => void; onBack: () => void; onClose: () => void }

export function SettingsSheet({ showPaymentMethods, onPaymentMethods, onBack, onClose }: Props) {
  return <section id="basic-settings-sheet" role="dialog" aria-modal="false" aria-labelledby="basic-settings-title" className="be-sheet be-more-sheet">
    <header className="flex items-center justify-between px-5 py-3">
      <div className="flex items-center gap-3"><button type="button" onClick={onBack} aria-label="Volver a Más opciones" className="rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button><h2 id="basic-settings-title" className="font-display text-lg font-semibold">Configuración</h2></div>
      <button type="button" onClick={onClose} aria-label="Cerrar Configuración" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button>
    </header>
    <div className="px-5">
      <div className="flex items-center justify-between gap-4 border-t border-border py-4"><div><p className="text-sm font-semibold">Métodos de pago</p><p className="mt-1 text-xs text-muted">Mostrar el botón de métodos de pago en tu diseño público.</p></div><button type="button" role="switch" aria-checked={showPaymentMethods} aria-label="Mostrar métodos de pago" onClick={() => onPaymentMethods(!showPaymentMethods)} className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition ${showPaymentMethods ? 'bg-creative-purple' : 'bg-border'}`}><span className={`block h-5 w-5 rounded-full bg-paper shadow-sm transition-transform ${showPaymentMethods ? 'translate-x-5' : ''}`} /></button></div>
    </div>
  </section>
}
