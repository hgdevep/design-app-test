import { useState } from 'react'
import { ArrowLeft2, ArrowRight, Box, Image, TickCircle } from 'reicon-react'
import { Button } from '@/ui/components/Button'
import { Input } from '@/ui/components/Input'

type AddInventoryPageProps = { onBack: () => void; initialStep?: number; isEditing?: boolean }
type ItemType = 'Producto' | 'Servicio'
const categorySuggestions = ['Hamburguesas', 'Bebidas', 'Acompañantes', 'Combos']

export function AddInventoryPage({ onBack, initialStep = 1, isEditing = false }: AddInventoryPageProps) {
  const [step, setStep] = useState(initialStep)
  const [type, setType] = useState<ItemType>('Producto')
  const [category, setCategory] = useState(isEditing ? 'Hamburguesas' : '')
  const [name, setName] = useState(isEditing ? 'Hamburguesa clásica' : '')
  const [price, setPrice] = useState(isEditing ? '4.50' : '')
  const [characteristics, setCharacteristics] = useState<string[]>(isEditing ? ['Pan grande artesanal redondo', '150 g de carne de res'] : [])
  const [isCreated, setIsCreated] = useState(false)
  const [transitionDirection, setTransitionDirection] = useState<'forward' | 'backward'>('forward')

  const next = () => {
    setTransitionDirection('forward')
    setStep((current) => Math.min(current + 1, 4))
  }
  const previous = () => {
    if (step === 1) {
      onBack()
      return
    }
    setTransitionDirection('backward')
    setStep((current) => current - 1)
  }
  const visibleStep = Math.min(step, 3)
  const isDetailsValid = category.trim().length > 0 && name.trim().length > 0 && Number(price) > 0
  const canContinue = step !== 2 || isDetailsValid
  const resetForm = () => {
    setType('Producto')
    setCategory('')
    setName('')
    setPrice('')
    setCharacteristics([])
    setStep(1)
    setTransitionDirection('forward')
    setIsCreated(false)
  }

  if (isCreated) {
    return <CreatedProductScreen name={name} category={category} price={price} onAddAnother={resetForm} onGoToInventory={onBack} />
  }

  return (
    <main className="screen-transition-forward min-h-screen overflow-x-clip bg-paper px-4 pb-8 pt-5 text-ink sm:px-8 sm:pt-8">
      <div className="mx-auto min-w-0 max-w-3xl">
        <header className="relative flex items-center">
          <button type="button" onClick={previous} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <span className="absolute right-0 text-sm text-muted">Paso {visibleStep} de 3</span>
        </header>
        <div className="mt-3 flex gap-1.5" aria-label={`Progreso: paso ${visibleStep} de 3`}>
          {[1, 2, 3].map((segment) => <span key={segment} className={`h-1 flex-1 rounded-full ${segment <= visibleStep ? 'bg-acid-green' : 'bg-border'}`} />)}
        </div>

        <div key={step} className={transitionDirection === 'forward' ? 'screen-transition-forward' : 'screen-transition-backward'}>
          {step === 1 && <TypeStep onSelect={(value) => { setType(value); next() }} />}
          {step === 2 && <DetailsStep editing={isEditing} category={category} name={name} price={price} characteristics={characteristics} onCategoryChange={setCategory} onNameChange={setName} onPriceChange={setPrice} onCharacteristicsChange={setCharacteristics} />}
          {step === 3 && <PhotosStep />}
          {step === 4 && <ReviewStep type={type} category={category} name={name} price={price} />}
        </div>

        {step > 1 && <button type="button" onClick={isEditing ? onBack : step === 4 ? () => setIsCreated(true) : next} disabled={!canContinue} className="mt-8 flex h-14 w-full items-center justify-center rounded-xl bg-ink text-sm font-bold text-paper transition hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-40">
          {isEditing ? 'Guardar cambios' : step === 4 ? 'Guardar producto' : 'Continuar'}
        </button>}
        {step === 4 && <Button type="button" variant="secondary" onClick={() => { setTransitionDirection('backward'); setStep(2) }} className="mt-3 h-14 w-full">Modificar producto</Button>}
        {step === 3 && <Button type="button" variant="secondary" onClick={next} className="mt-3 h-14 w-full">Omitir imágenes</Button>}
      </div>
    </main>
  )
}

function TypeStep({ onSelect }: { onSelect: (value: ItemType) => void }) {
  return (
    <section className="mt-8 min-w-0">
      <p className="text-sm font-semibold text-creative-purple">Nuevo producto o servicio</p>
      <h1 className="mt-2 text-3xl font-bold tracking-[-0.04em] sm:text-4xl">¿Qué quieres agregar?</h1>
      <p className="mt-2 text-sm text-muted">Selecciona lo que ofrece tu negocio.</p>
      <div className="mt-7 grid gap-3">
        <TypeCard icon={<Box size={25} weight="Outline" />} title="Producto" description="Alimentos, ropa, artículos y otros productos." onClick={() => onSelect('Producto')} />
        <TypeCard icon={<span className="text-2xl">✦</span>} title="Servicio" description="Consultas, tratamientos, actividades y otros servicios." onClick={() => onSelect('Servicio')} />
      </div>
    </section>
  )
}

function TypeCard({ icon, title, description, onClick }: { icon: React.ReactNode; title: string; description: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-4 rounded-2xl border border-border bg-transparent p-4 text-left transition hover:border-ink/50">
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-purple-soft">{icon}</span>
      <span className="min-w-0 flex-1"><strong className="block text-base">{title}</strong><span className="mt-1 block text-sm text-muted">{description}</span></span>
      <ArrowRight className="shrink-0" size={20} weight="Outline" />
    </button>
  )
}

function DetailsStep({ editing, category, name, price, characteristics, onCategoryChange, onNameChange, onPriceChange, onCharacteristicsChange }: { editing: boolean; category: string; name: string; price: string; characteristics: string[]; onCategoryChange: (value: string) => void; onNameChange: (value: string) => void; onPriceChange: (value: string) => void; onCharacteristicsChange: (value: string[]) => void }) {
  return (
    <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">{editing ? 'Edita la información de tu producto.' : 'Cuéntanos sobre tu producto.'}</h1>
      <p className="mt-2 text-sm text-muted">Esta información podrá utilizarse en tus diseños.</p>
      <div className="mt-7 grid gap-5">
        <div className="min-w-0">
          <Field label="Categoría"><Input value={category} onChange={(event) => onCategoryChange(event.target.value)} placeholder="Escribe una categoría" required aria-required="true" /></Field>
          <div className="horizontal-scroll mt-2 flex gap-2 overflow-x-auto pb-1">
            {categorySuggestions.map((suggestion) => (
              <button key={suggestion} type="button" onClick={() => onCategoryChange(suggestion)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition ${category === suggestion ? 'bg-ink text-paper' : 'bg-neutral text-ink hover:bg-neutral/70'}`}>{suggestion}</button>
            ))}
          </div>
        </div>
        <Field label="Nombre"><Input value={name} onChange={(event) => onNameChange(event.target.value)} placeholder="Ej. Hamburguesa clásica" required aria-required="true" /></Field>
        <Field label="Precio (USD)"><Input value={price} onChange={(event) => onPriceChange(event.target.value)} type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0.00" required aria-required="true" /></Field>
      </div>
      <div className="mt-8 border-t border-border pt-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold">Características</h2>
          <span className="text-sm text-muted">Opcional</span>
        </div>
        <p className="mt-2 text-sm text-muted">Agrega los detalles que quieras destacar.</p>
        <div className="mt-4 grid gap-3">
          {characteristics.map((characteristic, index) => (
            <div key={`characteristic-${index}`} className="grid grid-cols-[16px_minmax(0,1fr)] items-center gap-2">
              <span className="cursor-grab text-center text-muted" aria-hidden>⠿</span>
              <div className="relative min-w-0">
                <Input value={characteristic} onChange={(event) => onCharacteristicsChange(characteristics.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} className="py-2.5 pr-12 text-sm" placeholder="Nueva característica" autoFocus={index === characteristics.length - 1} />
                <button type="button" onClick={() => onCharacteristicsChange(characteristics.filter((_, itemIndex) => itemIndex !== index))} className="absolute right-2 top-1/2 -translate-y-1/2 scale-125 text-2xl font-semibold leading-none text-ink" aria-label={`Eliminar característica ${index + 1}`}>✕</button>
              </div>
            </div>
          ))}
          <button type="button" onClick={() => onCharacteristicsChange([...characteristics, ''])} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl border border-ink text-sm font-semibold transition hover:bg-neutral"><span className="text-lg leading-none">+</span>Agregar característica</button>
        </div>
      </div>
    </section>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-2 text-sm font-semibold">{label}{children}</label>
}

function PhotosStep() {
  return (
    <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Dale vida a tu producto.</h1>
      <p className="mt-2 text-sm text-muted">Agrega imágenes para utilizarlas en tus diseños.</p>
      <div className="mt-7 flex min-h-64 flex-col items-center justify-center rounded-2xl border border-border bg-neutral px-6 text-center"><span className="flex h-16 w-16 items-center justify-center rounded-full bg-purple-soft"><Image size={28} weight="Outline" /></span><h2 className="mt-4 font-display font-bold">Agregar imágenes</h2><p className="mt-2 text-sm text-muted">Selecciona imágenes de tu teléfono.</p><button type="button" className="mt-4 rounded-xl border border-ink px-5 py-2.5 text-sm font-semibold">Seleccionar imágenes</button></div>
      <p className="mt-4 text-sm text-muted">Las imágenes son opcionales. Puedes agregarlas más adelante.</p>
    </section>
  )
}

function ReviewStep({ type, category, name, price }: { type: ItemType; category: string; name: string; price: string }) {
  return (
    <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Casi listo.</h1>
      <p className="mt-2 text-sm text-muted">Revisa la información antes de crear.</p>
      <div className="mt-7 rounded-2xl bg-neutral p-5"><span className="rounded-full bg-acid-green px-2.5 py-1 text-xs font-semibold">{type}</span><p className="mt-5 text-sm text-muted">{category || 'Sin categoría'}</p><h2 className="mt-1 text-xl font-bold">{name || 'Sin nombre'}</h2><p className="mt-2 text-xl font-bold">{price ? `$${price}` : '$0.00'} <span className="text-xs font-medium text-muted">USD</span></p></div>
    </section>
  )
}

function CreatedProductScreen({ name, category, price, onAddAnother, onGoToInventory }: { name: string; category: string; price: string; onAddAnother: () => void; onGoToInventory: () => void }) {
  return (
    <main className="screen-transition-forward min-h-screen bg-paper px-4 py-8 text-ink sm:px-8 sm:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl flex-col items-center justify-center">
        <span className="flex h-24 w-24 items-center justify-center rounded-full bg-acid-green"><TickCircle size={42} weight="Filled" /></span>
        <h1 className="mt-5 text-center text-3xl font-bold tracking-[-0.04em] sm:text-4xl">¡Producto creado!</h1>
        <p className="mt-3 text-center text-sm text-muted">{name || 'Tu producto'} ya está disponible para utilizar en tus diseños.</p>
        <div className="mt-5 flex w-full items-center gap-3 rounded-2xl bg-neutral p-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-paper text-3xl" aria-hidden>🍔</span>
          <div className="min-w-0 flex-1"><h2 className="truncate text-base font-bold">{name || 'Producto'}</h2><p className="mt-1 text-xs text-muted">{category || 'Sin categoría'}</p></div>
          <strong className="text-base">{price ? `$${price}` : '$0.00'}</strong>
        </div>
        <div className="mt-4 grid w-full gap-3">
          <button type="button" onClick={onAddAnother} className="h-14 w-full rounded-xl bg-ink text-sm font-bold text-paper transition hover:bg-ink/85">Agregar otro producto</button>
          <Button type="button" variant="secondary" onClick={onGoToInventory} className="h-14 w-full">Ir a productos y servicios</Button>
        </div>
      </div>
    </main>
  )
}
