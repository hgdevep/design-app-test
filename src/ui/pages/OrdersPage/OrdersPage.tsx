import { ArrowLeft2, FileText } from 'reicon-react'
import type { Order } from '@/data/entities/Order'
import { OrderCard } from './OrderCard'
import { useState } from 'react'
import { useFetch } from '@/ui/hooks/useFetch'

export function OrdersPage({ businessId, loadPage, onOpen, onBack }: {
  businessId: string; loadPage: (page: number) => Promise<Order[]>
  onOpen: (id: string) => void; onBack: () => void
}) {
  const [page, setPage] = useState(0)
  const [previous, setPrevious] = useState<Order[]>([])
  const result = useFetch(() => loadPage(page), { cacheKey: `orders:${businessId}:${page}` })
  const orders = [...previous, ...(result.data ?? [])]
  const loading = result.isLoading
  const error = result.error?.message ?? null
  const hasMore = result.data?.length === 20
  const onRetry = result.refetch
  const onLoadMore = () => { setPrevious(orders); setPage(page + 1) }
  return <main className="mx-auto min-h-screen max-w-3xl bg-paper px-5 py-5 text-ink">
    <header className="flex items-center gap-4">
      <button type="button" onClick={onBack} aria-label="Volver al inicio" className="rounded-xl border border-border p-3"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button>
      <h1 className="font-display text-2xl font-bold">Pedidos</h1>
    </header>
    <h2 className="mt-8 font-display text-lg font-semibold">Solicitudes recibidas</h2>
    <div className="mt-4 space-y-3">{orders.map((order) => <OrderCard key={order.id} order={order} onOpen={() => onOpen(order.id)} />)}</div>
    {!orders.length && !loading && !error && <div className="mt-8 rounded-2xl bg-neutral p-6"><FileText size={28} weight="Outline" aria-hidden /><h3 className="mt-4 font-display font-bold">Aún no tienes pedidos</h3><p className="mt-2 text-sm leading-6 text-muted">Activa Solicitar pedidos en la configuración de un diseño y comparte su enlace con tus clientes.</p></div>}
    {loading && <OrdersSkeleton />}
    {error && <div role="alert" className="mt-5 rounded-xl border border-border p-4"><p className="text-sm">{error}</p><button type="button" onClick={onRetry} className="mt-3 min-h-11 font-semibold underline">Reintentar</button></div>}
    {hasMore && !loading && !error && <button type="button" onClick={onLoadMore} className="mt-5 min-h-12 w-full rounded-xl border border-border px-4 py-3 text-sm font-semibold">Cargar más pedidos</button>}
  </main>
}

function OrdersSkeleton() {
  return <div role="status" aria-label="Cargando pedidos" className="space-y-3 py-1">
    {[1, 2, 3].map((item) => <div key={item} className="animate-pulse rounded-2xl border border-border bg-paper p-4">
      <div className="flex items-center justify-between gap-3">
        <span className="h-5 w-28 rounded bg-neutral" />
        <span className="h-6 w-20 rounded-full bg-neutral" />
      </div>
      <span className="mt-3 block h-4 w-3/4 rounded bg-neutral" />
      <span className="mt-4 block h-6 w-24 rounded bg-neutral" />
      <span className="mt-3 block h-3 w-32 rounded bg-neutral" />
    </div>)}
  </div>
}
