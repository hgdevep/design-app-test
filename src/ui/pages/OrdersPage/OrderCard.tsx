import { ArrowRight } from 'reicon-react'
import type { Order } from '@/data/entities/Order'
import { formatOrderNumber } from '@/helpers/orders'
import { OrderAmount } from '@/ui/components/OrderAmount'

export function OrderCard({ order, onOpen, compact = false }: { order: Order; onOpen: () => void; compact?: boolean }) {
  return <button type="button" onClick={onOpen} className={`block w-full rounded-2xl border border-border bg-paper text-left transition hover:bg-neutral ${compact ? 'w-[78vw] max-w-[18rem] shrink-0 p-3' : 'p-4'}`}>
    <div className="flex items-center justify-between gap-3">
      <h3 className={`font-display font-bold ${compact ? 'text-sm' : ''}`}>Pedido {formatOrderNumber(order.number)}</h3>
      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${order.status === 'NEW' ? 'bg-purple-soft text-ink' : 'bg-neutral text-muted'}`}>{order.status === 'NEW' ? 'Nuevo' : order.status === 'COMPLETED' ? 'Completado' : 'Cancelado'}</span>
    </div>
    <p className={`${compact ? 'mt-1.5 truncate' : 'mt-3 line-clamp-2'} text-sm text-muted`}>{order.lines.map((line) => `${line.quantity} × ${line.name}`).join(' · ')}</p>
    <div className={`${compact ? 'mt-2' : 'mt-4'} flex items-end justify-between gap-4`}>
      <div className={`font-display font-bold ${compact ? 'text-lg' : 'text-xl'}`}>{Object.entries(order.totals).map(([currency, amount]) => <p key={currency}><OrderAmount amount={amount} currency={currency} /></p>)}</div>
      <ArrowRight size={19} weight="Outline" aria-hidden />
    </div>
    <p className={`${compact ? 'mt-1.5' : 'mt-3'} text-xs text-muted`}>{new Date(order.createdAt).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })}</p>
  </button>
}
