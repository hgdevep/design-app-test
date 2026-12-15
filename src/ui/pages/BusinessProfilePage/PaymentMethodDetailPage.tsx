import { useState } from 'react'
import { ArrowLeft2, ArrowRight, Bank as BankIcon, CardPos, Trash } from 'reicon-react'
import type { PaymentMethod } from '@/data/entities/PaymentMethod'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import { paymentMethodLabels, pointOfSaleDescription } from '@/helpers/paymentMethods'

type PaymentMethodDetailPageProps = {
  method: PaymentMethod
  onBack: () => void
  onEdit: () => void
  onDelete: () => Promise<void>
}

export function PaymentMethodDetailPage({ method, onBack, onEdit, onDelete }: PaymentMethodDetailPageProps) {
  const [showDeleteSheet, setShowDeleteSheet] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isExiting, setIsExiting] = useState(false)
  const handleBack = () => {
    if (isExiting) return
    setIsExiting(true)
    window.setTimeout(onBack, 280)
  }
  const handleEdit = () => {
    if (isExiting) return
    setIsExiting(true)
    window.setTimeout(onEdit, 280)
  }

  return (
    <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} min-h-screen bg-paper px-4 pb-8 pt-5 text-ink sm:px-8 sm:pt-8`}>
      {isDeleting && <LoadingBackdrop label="Eliminando método de pago" />}
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center gap-3">
          <button type="button" onClick={handleBack} disabled={isExiting} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5 disabled:opacity-60">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <h1 className="truncate text-xl font-bold tracking-[-0.03em] sm:text-2xl">{paymentMethodLabels[method.type]}</h1>
        </header>

        <section className="mt-6 flex items-center gap-3 pb-2">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-neutral">{method.type === 'PUNTO_VENTA' ? <CardPos size={34} weight="Outline" aria-hidden /> : <BankIcon size={34} weight="Outline" aria-hidden />}</span>
          <div className="min-w-0">
            <p className="text-sm text-muted">{method.type === 'PUNTO_VENTA' ? 'Pago presencial' : `${method.bank.sudebanCode} · ${method.bank.name}`}</p>
            <h2 className="mt-1 text-xl font-bold">{paymentMethodLabels[method.type]}</h2>
          </div>
        </section>

        <p className="mt-2 text-sm text-muted">{method.type === 'PUNTO_VENTA' ? pointOfSaleDescription : 'Toca cada opción para editarla.'}</p>
        <div className="mt-3 divide-y divide-border border-y border-border">
          {method.type !== 'PUNTO_VENTA' && <DetailOption icon={<BankIcon size={20} weight="Outline" />} title="Información del método" description={method.type === 'PAGO_MOVIL' ? 'Banco, identificación y teléfono' : 'Banco, beneficiario y cuenta'} onClick={handleEdit} />}
          <DetailOption icon={<Trash size={20} weight="Outline" />} title="Eliminar método de pago" description="Quita este método de tu negocio" danger onClick={() => setShowDeleteSheet(true)} />
        </div>
        {error && <p className="mt-4 text-sm text-red-600" role="alert">{error}</p>}
      </div>

      {showDeleteSheet && (
        <div className="fixed inset-0 z-30 flex items-end bg-ink/40" role="presentation" onClick={() => setShowDeleteSheet(false)}>
          <section className="w-full rounded-t-3xl bg-paper px-5 pb-8 pt-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="delete-payment-title" onClick={(event) => event.stopPropagation()}>
            <div className="mx-auto h-1.5 w-12 rounded-full bg-border" />
            <h2 id="delete-payment-title" className="mt-6 text-xl font-bold">¿Eliminar método de pago?</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Esta acción quitará este método de tu negocio.</p>
            <button type="button" disabled={isDeleting} onClick={async () => {
              setIsDeleting(true)
              setError(null)
              try {
                await onDelete()
                onBack()
              } catch (deleteError) {
                setError(deleteError instanceof Error ? deleteError.message : 'No se pudo eliminar el método de pago')
                setIsDeleting(false)
              }
            }} className="mt-6 h-14 w-full rounded-xl bg-red-600 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-50">Eliminar método de pago</button>
            <button type="button" onClick={() => setShowDeleteSheet(false)} className="mt-3 h-14 w-full rounded-xl border border-ink text-sm font-semibold transition hover:bg-neutral">No, gracias</button>
          </section>
        </div>
      )}
    </main>
  )
}

function DetailOption({ icon, title, description, danger = false, onClick }: { icon: React.ReactNode; title: string; description: string; danger?: boolean; onClick: () => void }) {
  return <button type="button" onClick={onClick} className={`flex w-full items-center gap-4 py-5 text-left transition ${danger ? 'text-red-600 hover:bg-red-50' : 'hover:bg-neutral/60'}`}><span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${danger ? 'bg-red-50' : 'bg-neutral'}`}>{icon}</span><span className="min-w-0 flex-1"><strong className="block text-base">{title}</strong><span className={`mt-1 block text-sm ${danger ? 'text-red-500' : 'text-muted'}`}>{description}</span></span><ArrowRight size={19} weight="Outline" /></button>
}
