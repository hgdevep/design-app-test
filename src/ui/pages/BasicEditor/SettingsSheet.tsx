import { ArrowLeft2, X } from 'reicon-react'
import { useState } from 'react'

type Props = { showPaymentMethods: boolean; allowOrderRequests: boolean; showExchangeRate: boolean; onExchangeRate: (visible: boolean) => void; onPaymentMethods: (visible: boolean) => Promise<void>; onOrderRequests: (enabled: boolean) => Promise<void>; onBack: () => void; onClose: () => void }

export function SettingsSheet({ showPaymentMethods, allowOrderRequests, showExchangeRate, onExchangeRate, onPaymentMethods, onOrderRequests, onBack, onClose }: Props) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const save = async (action: () => Promise<void>) => {
    if (saving) return
    setSaving(true); setError(null)
    try { await action() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo guardar la configuración.') }
    finally { setSaving(false) }
  }
  return <section id="basic-settings-sheet" role="dialog" aria-modal="false" aria-labelledby="basic-settings-title" className="be-sheet be-more-sheet">
    <header className="flex items-center justify-between px-5 py-3">
      <div className="flex items-center gap-3"><button type="button" disabled={saving} onClick={onBack} aria-label="Volver a Más opciones" className="rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button><h2 id="basic-settings-title" className="font-display text-lg font-semibold">Configuración</h2></div>
      <button type="button" disabled={saving} onClick={onClose} aria-label="Cerrar Configuración" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button>
    </header>
    <div className="px-5">
      <div className="flex items-center justify-between gap-4 border-t border-border py-4"><div><p className="text-sm font-semibold">Métodos de pago</p><p className="mt-1 text-xs text-muted">Mostrar tus métodos de pago desde este diseño.</p></div><button type="button" disabled={saving} role="switch" aria-checked={showPaymentMethods} aria-label="Mostrar métodos de pago" onClick={() => void save(() => onPaymentMethods(!showPaymentMethods))} className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition disabled:opacity-50 ${showPaymentMethods ? 'bg-creative-purple' : 'bg-border'}`}><span className={`block h-5 w-5 rounded-full bg-paper shadow-sm transition-transform ${showPaymentMethods ? 'translate-x-5' : ''}`} /></button></div>
      <div className="flex items-center justify-between gap-4 border-t border-border py-4"><div><p className="text-sm font-semibold">Solicitar pedidos</p><p className="mt-1 text-xs text-muted">Permitir que tus clientes soliciten productos y servicios desde este diseño.</p></div><button type="button" disabled={saving} role="switch" aria-checked={allowOrderRequests} aria-label="Solicitar pedidos" onClick={() => void save(() => onOrderRequests(!allowOrderRequests))} className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition disabled:opacity-50 ${allowOrderRequests ? 'bg-creative-purple' : 'bg-border'}`}><span className={`block h-5 w-5 rounded-full bg-paper shadow-sm transition-transform ${allowOrderRequests ? 'translate-x-5' : ''}`} /></button></div>
      <div className="flex items-center justify-between gap-4 border-t border-border py-4"><div><p className="text-sm font-semibold">Mostrar tasa de cambio</p><p className="mt-1 text-xs text-muted">Mostrar el equivalente en Bs. en las plantillas compatibles y los pedidos con la última tasa oficial disponible.</p></div><button type="button" disabled={saving} role="switch" aria-checked={showExchangeRate} aria-label="Mostrar tasa de cambio" onClick={() => onExchangeRate(!showExchangeRate)} className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition disabled:opacity-50 ${showExchangeRate ? 'bg-creative-purple' : 'bg-border'}`}><span className={`block h-5 w-5 rounded-full bg-paper shadow-sm transition-transform ${showExchangeRate ? 'translate-x-5' : ''}`} /></button></div>
      {error && <p role="alert" className="pb-3 text-sm">{error}</p>}
    </div>
  </section>
}
