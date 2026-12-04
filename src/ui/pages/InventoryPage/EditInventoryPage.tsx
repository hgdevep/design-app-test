import { ArrowLeft2, Image } from 'reicon-react'
import { Input } from '@/ui/components/Input'

type EditInventoryPageProps = { section: string; onBack: () => void }

export function EditInventoryPage({ section, onBack }: EditInventoryPageProps) {
  const title = section === 'images' ? 'Imágenes' : section === 'characteristics' ? 'Características' : 'Información general'

  return (
    <main className="screen-transition-forward min-h-screen bg-paper px-4 pb-8 pt-5 text-ink sm:px-8 sm:pt-8">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center gap-4">
          <button type="button" onClick={onBack} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <h1 className="text-2xl font-bold tracking-[-0.04em]">{title}</h1>
        </header>

        {section === 'images' && <ImagesEditor />}
        {section === 'characteristics' && <CharacteristicsEditor />}
        {section !== 'images' && section !== 'characteristics' && <GeneralEditor />}

      </div>
    </main>
  )
}

function GeneralEditor() {
  return (
    <div className="mt-8 grid gap-5">
      <label className="grid gap-2 text-sm font-semibold">Categoría<Input defaultValue="Hamburguesas" /></label>
      <label className="grid gap-2 text-sm font-semibold">Nombre<Input defaultValue="Hamburguesa clásica" /></label>
      <label className="grid gap-2 text-sm font-semibold">Precio (USD)<Input defaultValue="4.50" type="number" min="0.01" step="0.01" /></label>
    </div>
  )
}

function CharacteristicsEditor() {
  return (
    <div className="mt-8">
      <p className="text-sm text-muted">Agrega los detalles que quieras destacar.</p>
      <div className="mt-5 grid gap-3">
        {['Pan grande artesanal redondo', '150 g de carne de res', 'Queso cheddar'].map((item) => (
          <div key={item} className="relative pl-5"><span className="absolute left-0 top-1/2 -translate-y-1/2 text-muted">⠿</span><Input defaultValue={item} className="py-2.5 text-sm pr-12" /><button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-2xl leading-none" aria-label={`Eliminar ${item}`}>✕</button></div>
        ))}
      </div>
      <button type="button" className="mt-4 h-14 w-full rounded-xl border border-ink text-sm font-semibold transition hover:bg-neutral">+&nbsp; Agregar característica</button>
    </div>
  )
}

function ImagesEditor() {
  return (
    <div className="mt-8">
      <p className="text-sm text-muted">Administra las imágenes de este producto.</p>
      <div className="mt-5 flex min-h-64 flex-col items-center justify-center rounded-2xl border border-border bg-neutral px-6 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-purple-soft"><Image size={28} weight="Outline" /></span>
        <h2 className="mt-4 font-display font-bold">Agregar imágenes</h2>
        <button type="button" className="mt-4 rounded-xl border border-ink px-5 py-2.5 text-sm font-semibold">Seleccionar imágenes</button>
      </div>
    </div>
  )
}
