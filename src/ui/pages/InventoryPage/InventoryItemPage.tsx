import { useState } from 'react'
import { ArrowLeft2, ArrowRight, Box, DocumentText, Image, RowVertical, Sparkles, Trash } from 'reicon-react'
import type { Item } from '@/data/entities/Item'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'

type InventoryItemPageProps = {
  item: Item
  onBack: () => void
  onDelete: () => Promise<void>
  onEdit: (section: 'general' | 'characteristics' | 'images') => void
}

export function InventoryItemPage({ item, onBack, onDelete, onEdit }: InventoryItemPageProps) {
  const [showDeleteSheet, setShowDeleteSheet] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const typeLabel = item.tipo === 'PRODUCT' ? 'Producto' : 'Servicio'
  const image = item.images.find((currentImage) => currentImage.isPrimary) ?? item.images[0]

  return (
    <main className="screen-transition-forward min-h-screen bg-paper px-4 pb-8 pt-5 text-ink sm:px-8 sm:pt-8">
      {isDeleting && <LoadingBackdrop label="Eliminando producto o servicio" />}
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center gap-3">
          <button type="button" onClick={onBack} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <h1 className="truncate text-xl font-bold tracking-[-0.03em] sm:text-2xl">{item.name}</h1>
        </header>

        <section className="mt-6 flex items-center gap-3 pb-2">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-neutral text-4xl" aria-hidden>
            {image?.url
              ? <img src={image.url} alt="" className="h-full w-full object-cover" />
              : item.tipo === 'SERVICE'
                ? <Sparkles size={34} weight="Outline" className="text-creative-purple" />
                : <Box size={34} weight="Outline" className="text-creative-purple" />}
          </div>
          <div>
            <p className="text-sm text-muted">{item.categoria} · {typeLabel}</p>
            <h2 className="mt-1 text-xl font-bold">{item.name}</h2>
            <p className="mt-1 text-base font-semibold">{formatPrice(item.price, item.currency)}</p>
          </div>
        </section>

        <p className="mt-2 text-sm text-muted">Toca cada opción para editarla.</p>
        <div className="mt-3 divide-y divide-border border-y border-border">
          <DetailOption icon={<DocumentText size={20} weight="Outline" />} title="Información general" description="Nombre, categoría y precio" onClick={() => onEdit('general')} />
           <DetailOption icon={<RowVertical size={20} weight="Outline" />} title="Características" description={`${item.characteristics.length} características`} onClick={() => onEdit('characteristics')} />
           <DetailOption icon={<Image size={20} weight="Outline" />} title="Imágenes" description={`${item.images.length} imágenes`} onClick={() => onEdit('images')} />
           <DetailOption icon={<Trash size={20} weight="Outline" />} title={`Eliminar ${typeLabel.toLocaleLowerCase()}`} description="Quita este elemento de tu inventario" danger onClick={() => setShowDeleteSheet(true)} />
         </div>
         {error && <p className="mt-4 text-sm text-red-600" role="alert">{error}</p>}
      </div>
      {showDeleteSheet && (
        <div className="fixed inset-0 z-30 flex items-end bg-ink/40" role="presentation" onClick={() => setShowDeleteSheet(false)}>
          <section className="w-full rounded-t-3xl bg-paper px-5 pb-8 pt-5 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="delete-product-title" onClick={(event) => event.stopPropagation()}>
            <div className="mx-auto h-1.5 w-12 rounded-full bg-border" />
            <h2 id="delete-product-title" className="mt-6 text-xl font-bold">¿Eliminar {typeLabel.toLocaleLowerCase()}?</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Esta acción eliminará {item.name} de tus productos y servicios.</p>
            <button type="button" disabled={isDeleting} onClick={async () => {
              setIsDeleting(true)
              setError(null)
              try {
                await onDelete()
                onBack()
              } catch (deleteError) {
                setError(deleteError instanceof Error ? deleteError.message : 'No se pudo eliminar')
                setIsDeleting(false)
              }
             }} className="mt-6 h-14 w-full rounded-xl bg-red-600 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-50">{`Eliminar ${typeLabel.toLocaleLowerCase()}`}</button>
            <button type="button" onClick={() => setShowDeleteSheet(false)} className="mt-3 h-14 w-full rounded-xl border border-ink text-sm font-semibold transition hover:bg-neutral">No, gracias</button>
          </section>
        </div>
      )}
    </main>
  )
}

function formatPrice(price: number | null, currency: string): string {
  if (price === null) return ''
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(price)
}

function DetailOption({ icon, title, description, danger = false, onClick }: { icon: React.ReactNode; title: string; description: string; danger?: boolean; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`flex w-full items-center gap-4 py-5 text-left transition ${danger ? 'text-red-600 hover:bg-red-50' : 'hover:bg-neutral/60'}`}>
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${danger ? 'bg-red-50' : 'bg-neutral'}`}>{icon}</span>
      <span className="min-w-0 flex-1"><strong className="block text-base">{title}</strong><span className={`mt-1 block text-sm ${danger ? 'text-red-500' : 'text-muted'}`}>{description}</span></span>
      <ArrowRight size={19} weight="Outline" />
    </button>
  )
}
