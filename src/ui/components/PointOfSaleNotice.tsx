import { CardPos } from 'reicon-react'
import { pointOfSaleDescription } from '@/helpers/paymentMethods'

export function PointOfSaleNotice() {
  return <div className="mt-6 rounded-2xl bg-neutral p-5">
    <CardPos size={32} weight="Outline" aria-hidden />
    <h2 className="mt-3 font-display text-lg font-bold">Punto de venta</h2>
    <p className="mt-2 text-sm leading-6 text-muted">{pointOfSaleDescription}</p>
    <p className="mt-2 text-sm text-muted">No necesitas agregar datos bancarios.</p>
  </div>
}
