import { ArrowLeft2, User } from 'reicon-react'
import type { Order } from '@/data/entities/Order'
import { formatOrderNumber } from '@/helpers/orders'
import { OrderAmount } from '@/ui/components/OrderAmount'

export function OrderDetailPage({ order, onBack }: { order: Order; onBack: () => void }) {
  return <main className="mx-auto min-h-screen max-w-3xl bg-paper px-5 py-5 text-ink">
    <header className="flex items-center gap-4"><button type="button" onClick={onBack} aria-label="Volver a Pedidos" className="rounded-xl border border-border p-3"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button><h1 className="font-display text-2xl font-bold">Pedido {formatOrderNumber(order.number)}</h1></header>
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted">{new Date(order.createdAt).toLocaleString('es-VE', { dateStyle: 'long', timeStyle: 'short' })}</p><span className="rounded-full bg-purple-soft px-3 py-1 text-xs font-semibold">{order.status === 'NEW' ? 'Nuevo' : order.status === 'COMPLETED' ? 'Completado' : 'Cancelado'}</span></div>
    <section className="mt-6 rounded-2xl bg-neutral p-5">
      <h2 className="flex items-center gap-2 font-display font-bold"><User size={20} weight="Outline" aria-hidden />Cliente</h2>
      <dl className="mt-4 space-y-3 text-sm"><div><dt className="text-muted">Nombre y apellido</dt><dd className="mt-1 break-words font-semibold">{order.customerName}</dd></div><div><dt className="text-muted">Cédula</dt><dd className="mt-1 font-semibold">{order.customerIdentification}</dd></div></dl>
    </section>
    <section className="mt-8">
      <h2 className="font-display text-lg font-bold">Productos y servicios solicitados</h2>
      <div className="mt-3 divide-y divide-border border-y border-border">{order.lines.map((line) => <article key={line.id} className="flex items-start justify-between gap-4 py-5">
        <div className="min-w-0"><p className="break-words text-sm font-semibold">{line.name}</p><p className="mt-1 text-xs text-muted">{line.type === 'PRODUCT' ? 'Producto' : 'Servicio'}</p><p className="mt-2 text-sm text-muted">{line.quantity} × <OrderAmount amount={line.unitPrice} currency={line.currency} /></p></div>
        <p className="shrink-0 text-right text-sm font-semibold text-creative-purple"><OrderAmount amount={line.subtotal} currency={line.currency} /></p>
      </article>)}</div>
      <div className="mt-5 flex items-start justify-between gap-4"><h3 className="font-semibold">Total solicitado</h3><div className="text-right font-display text-2xl font-bold">{Object.entries(order.totals).map(([currency, amount]) => <p key={currency}><OrderAmount amount={amount} currency={currency} prominent /></p>)}</div></div>
    </section>
  </main>
}
