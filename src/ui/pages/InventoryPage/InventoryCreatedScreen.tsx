import { Box, Sparkles, TickCircle } from 'reicon-react'
import type { Item } from '@/data/entities/Item'
import type { InventoryImportSummary } from '@/data/entities/ScannedCatalog'
import { Button } from '@/ui/components/Button'

export function InventoryCreatedScreen({ item, importSummary, onAddAnother, onGoToInventory }: {
  item?: Item | null
  importSummary?: InventoryImportSummary
  onAddAnother: () => void
  onGoToInventory: () => void
}) {
  const image = item?.images.find((currentImage) => currentImage.isPrimary) ?? item?.images[0]
  const isService = item?.tipo === 'SERVICE'
  const isImport = importSummary !== undefined
  const importDetails = importSummary ? [
    importSummary.create > 0 ? `${importSummary.create} ${importSummary.create === 1 ? 'elemento creado' : 'elementos creados'}` : '',
    importSummary.update > 0 ? `${importSummary.update} ${importSummary.update === 1 ? 'elemento actualizado' : 'elementos actualizados'}` : '',
  ].filter(Boolean).join(' · ') : ''

  return (
    <main className="screen-transition-forward min-h-screen bg-paper px-4 py-8 text-ink sm:px-8 sm:py-12">
      <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-3xl flex-col items-center justify-center">
        <span className="flex h-24 w-24 items-center justify-center rounded-full bg-acid-green"><TickCircle size={42} weight="Filled" /></span>
        <h1 className="mt-5 text-center text-3xl font-bold tracking-[-0.04em] sm:text-4xl">{isImport ? importSummary.update > 0 ? '¡Inventario actualizado!' : '¡Inventario agregado!' : `¡${isService ? 'Servicio' : 'Producto'} creado!`}</h1>
        <p className="mt-3 text-center text-sm text-muted">{isImport
          ? `${importDetails}. Ya puedes utilizar tu inventario en tus diseños.`
          : `${item?.name || `Tu ${isService ? 'servicio' : 'producto'}`} ya está disponible para utilizar en tus diseños.`}</p>
        {!isImport && <div className="mt-5 flex w-full items-center gap-3 rounded-2xl bg-neutral p-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-paper text-creative-purple" aria-hidden>
            {image?.url ? <img src={image.url} alt="" className="h-full w-full object-cover" /> : isService ? <Sparkles size={27} weight="Outline" /> : <Box size={27} weight="Outline" />}
          </span>
          <div className="min-w-0 flex-1"><h2 className="truncate text-base font-bold">{item?.name || (isService ? 'Servicio' : 'Producto')}</h2><p className="mt-1 text-xs text-muted">{item?.categoria || 'Sin categoría'}</p></div>
          <strong className="text-base">{item?.price != null ? new Intl.NumberFormat('en-US', { style: 'currency', currency: item.currency }).format(item.price) : ''}</strong>
        </div>}
        <div className="mt-4 grid w-full gap-3">
          <Button type="button" onClick={onAddAnother} className="h-14 w-full">{isImport ? 'Agregar más inventario' : `Agregar otro ${isService ? 'servicio' : 'producto'}`}</Button>
          <Button type="button" variant="secondary" onClick={onGoToInventory} className="h-14 w-full">Ir a productos y servicios</Button>
        </div>
      </div>
    </main>
  )
}
