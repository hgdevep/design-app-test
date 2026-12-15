import { useEffect, useState } from 'react'
import { ArrowLeft2, ArrowRight, Box, ImagePlus, Sparkles, TickCircle } from 'reicon-react'
import { Button } from '@/ui/components/Button'
import { Input } from '@/ui/components/Input'
import { ValidatedInput } from '@/ui/components/ValidatedInput'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import type { Category, ItemType as DatabaseItemType } from '@/data/entities/Category'
import type { Item } from '@/data/entities/Item'
import type { CreateItemInput } from '@/data/repositories/ItemRepository'
import { useReorderableList } from '@/ui/hooks/useReorderableList'
import { isValidInventoryPriceInput, parseInventoryPrice } from '@/helpers/inventoryPrice'

type AddInventoryPageProps = {
  categories: Category[]
  onBack: () => void
  onSave: (input: Omit<CreateItemInput, 'negocioId'>) => Promise<Item>
  initialStep?: number
  isEditing?: boolean
}
type ItemType = 'Producto' | 'Servicio'

export function AddInventoryPage({ categories, onBack, onSave, initialStep = 1, isEditing = false }: AddInventoryPageProps) {
  const [step, setStep] = useState(initialStep)
  const [type, setType] = useState<ItemType>('Producto')
  const [category, setCategory] = useState(isEditing ? 'Hamburguesas' : '')
  const [name, setName] = useState(isEditing ? 'Hamburguesa clásica' : '')
  const [price, setPrice] = useState(isEditing ? '4.50' : '')
  const [characteristics, setCharacteristics] = useState<string[]>(isEditing ? ['Pan grande artesanal redondo', '150 g de carne de res'] : [])
  const [images, setImages] = useState<File[]>([])
  const [isCreated, setIsCreated] = useState(false)
  const [createdItem, setCreatedItem] = useState<Item | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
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
  const isDetailsValid = category.trim().length > 0 && name.trim().length > 0 && isValidInventoryPriceInput(price)
  const canContinue = step !== 2 || isDetailsValid
  const databaseType: DatabaseItemType = type === 'Producto' ? 'PRODUCT' : 'SERVICE'
  const categorySuggestions = categories.filter((item) => item.tipo === databaseType)
  const resetForm = () => {
    setType('Producto')
    setCategory('')
    setName('')
    setPrice('')
    setCharacteristics([])
    setImages([])
    setStep(1)
    setTransitionDirection('forward')
    setIsCreated(false)
    setCreatedItem(null)
  }
  const selectType = (selectedType: ItemType) => {
    setType(selectedType)
    setCategory('')
    setName('')
    setPrice('')
    setCharacteristics([])
    setImages([])
    setError(null)
    next()
  }

  const handleSave = async () => {
    if (!isDetailsValid) return
    setIsSaving(true)
    setError(null)
    try {
      const created = await onSave({
        tipo: databaseType,
        categoria: category,
        name,
        price: parseInventoryPrice(price),
        currency: 'USD',
        characteristics,
        images,
      })
      setCreatedItem(created)
      setIsCreated(true)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : `No se pudo guardar el ${type === 'Servicio' ? 'servicio' : 'producto'}`)
    } finally {
      setIsSaving(false)
    }
  }

  if (isCreated) {
    return <CreatedProductScreen item={createdItem} onAddAnother={resetForm} onGoToInventory={onBack} />
  }

  return (
    <main className="min-h-screen overflow-x-clip bg-paper px-4 pb-36 pt-5 text-ink sm:px-8 sm:pt-8">
      {isSaving && <LoadingBackdrop label={`Guardando ${type === 'Servicio' ? 'servicio' : 'producto'}`} />}
      <div className="screen-transition-forward mx-auto min-w-0 max-w-3xl">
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
           {step === 1 && <TypeStep onSelect={selectType} />}
          {step === 2 && <DetailsStep editing={isEditing} type={type} categories={categorySuggestions} category={category} name={name} price={price} characteristics={characteristics} onCategoryChange={setCategory} onNameChange={setName} onPriceChange={setPrice} onCharacteristicsChange={setCharacteristics} />}
          {step === 3 && <PhotosStep type={type} files={images} onFilesChange={setImages} />}
          {step === 4 && <ReviewStep type={type} category={category} name={name} price={price} onModify={() => { setTransitionDirection('backward'); setStep(2) }} />}
        </div>

        {error && <p className="mt-3 text-center text-sm text-red-600" role="alert">{error}</p>}
      </div>
      {step > 1 && <div className="fixed inset-x-0 z-20 m-0 bg-paper p-0 shadow-[0_-4px_16px_rgba(17,17,17,0.08)]" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
          <div className="mx-auto max-w-3xl">
            <div className="flex items-stretch">
              <Button
                type="button"
                onClick={isEditing ? onBack : step === 4 ? handleSave : next}
                disabled={!canContinue || isSaving}
                className="no-focus-ring m-0 flex-1 rounded-none py-3.5"
                style={{ borderRadius: 0 }}
              >
                {isEditing ? 'Guardar cambios' : step === 4 ? `Guardar ${type === 'Servicio' ? 'servicio' : 'producto'}` : 'Continuar'}
              </Button>
              {step === 3 && <Button type="button" variant="ghost" onClick={next} className="no-focus-ring m-0 flex w-28 items-center justify-center gap-1.5 whitespace-nowrap rounded-none py-3.5 underline underline-offset-4" style={{ borderRadius: 0 }}>Omitir <ArrowRight size={16} weight="Outline" aria-hidden /></Button>}
            </div>
          </div>
        </div>}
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
        <TypeCard icon={<Sparkles size={25} weight="Outline" />} title="Servicio" description="Consultas, tratamientos, actividades y otros servicios." onClick={() => onSelect('Servicio')} />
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

function DetailsStep({ editing, type, categories, category, name, price, characteristics, onCategoryChange, onNameChange, onPriceChange, onCharacteristicsChange }: { editing: boolean; type: ItemType; categories: Category[]; category: string; name: string; price: string; characteristics: string[]; onCategoryChange: (value: string) => void; onNameChange: (value: string) => void; onPriceChange: (value: string) => void; onCharacteristicsChange: (value: string[]) => void }) {
  const { draggingIndex, setRowRef, startDrag } = useReorderableList(characteristics, onCharacteristicsChange)
  const isService = type === 'Servicio'
  const [touched, setTouched] = useState({ category: false, name: false, price: false })
  const categoryValid = category.trim().length > 0
  const nameValid = name.trim().length > 0
  const priceValid = isValidInventoryPriceInput(price)

  return (
    <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">{editing ? `Edita la información de tu ${isService ? 'servicio' : 'producto'}.` : `Cuéntanos sobre tu ${isService ? 'servicio' : 'producto'}.`}</h1>
      <p className="mt-2 text-sm text-muted">Esta información podrá utilizarse en tus diseños.</p>
      <div className="mt-7 grid gap-5">
        <div className="min-w-0">
          <Field label="Categoría"><ValidatedInput value={category} onChange={(event) => { setTouched((current) => ({ ...current, category: true })); onCategoryChange(event.target.value) }} placeholder={isService ? 'Ej. Bienestar y cuidado personal' : 'Ej. Hamburguesas'} required aria-required="true" valid={categoryValid} touched={touched.category} error="Introduce una categoría." /></Field>
          <div className="horizontal-scroll mt-2 flex gap-2 overflow-x-auto pb-1">
            {categories.map((suggestion) => (
              <button key={suggestion.id} type="button" onClick={() => onCategoryChange(suggestion.name)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition ${category === suggestion.name ? 'bg-ink text-paper' : 'bg-neutral text-ink hover:bg-neutral/70'}`}>{suggestion.name}</button>
            ))}
          </div>
        </div>
        <Field label="Nombre"><ValidatedInput value={name} onChange={(event) => { setTouched((current) => ({ ...current, name: true })); onNameChange(event.target.value) }} placeholder={isService ? 'Ej. Masaje relajante' : 'Ej. Hamburguesa clásica'} required aria-required="true" valid={nameValid} touched={touched.name} error="Introduce un nombre." /></Field>
        <Field label="Precio (USD) · opcional"><ValidatedInput value={price} onChange={(event) => { setTouched((current) => ({ ...current, price: true })); onPriceChange(event.target.value) }} type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="Sin precio" valid={priceValid} touched={touched.price} error="Deja el precio vacío o introduce un importe mayor que cero." /></Field>
      </div>
      <div className="mt-8 border-t border-border pt-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold">Características</h2>
          <span className="text-sm text-muted">Opcional</span>
        </div>
        <p className="mt-2 text-sm text-muted">Agrega los detalles que quieras destacar.</p>
        <div className="mt-4 grid gap-3">
          {characteristics.map((characteristic, index) => (
            <div ref={setRowRef(index)} key={`characteristic-${index}`} className={`grid grid-cols-[16px_minmax(0,1fr)] items-center gap-2 transition-opacity ${draggingIndex === index ? 'opacity-50' : ''}`}>
              <span className="cursor-grab touch-none select-none text-center text-muted active:cursor-grabbing" onPointerDown={(event) => startDrag(index, event)} aria-label={`Reordenar característica ${index + 1}`} role="button">⠿</span>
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

function PhotosStep({ type, files, onFilesChange }: { type: ItemType; files: File[]; onFilesChange: (files: File[]) => void }) {
  const [previews, setPreviews] = useState<string[]>([])

  useEffect(() => {
    const objectUrls = files.map((file) => URL.createObjectURL(file))
    setPreviews(objectUrls)
    return () => objectUrls.forEach((objectUrl) => URL.revokeObjectURL(objectUrl))
  }, [files])

  return (
    <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Dale vida a tu {type === 'Servicio' ? 'servicio' : 'producto'}.</h1>
      <p className="mt-2 text-sm text-muted">Agrega imágenes para utilizarlas en tus diseños.</p>
      <div className="mt-7 grid grid-cols-2 gap-3">
        {previews.map((preview, index) => <img key={`${preview}-${index}`} src={preview} alt={`Vista previa ${index + 1}`} className="aspect-square w-full rounded-2xl object-cover" />)}
        <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-2xl bg-neutral px-3 text-center transition hover:bg-neutral/70">
          <ImagePlus size={29} weight="Outline" aria-hidden />
          <strong className="mt-2 text-sm">Subir imágenes</strong>
          <span className="mt-1 text-xs text-muted">PNG, JPG o SVG</span>
          <input type="file" multiple accept="image/png,image/jpeg,image/svg+xml" className="sr-only" onChange={(event) => { const selectedFiles = Array.from(event.target.files ?? []); if (selectedFiles.length > 0) onFilesChange([...files, ...selectedFiles]); event.currentTarget.value = '' }} />
        </label>
      </div>
      {files.length > 0 && <p className="mt-3 text-xs text-muted">{files.length} {files.length === 1 ? 'imagen seleccionada' : 'imágenes seleccionadas'}</p>}
      <p className="mt-4 text-sm text-muted">Las imágenes son opcionales. Puedes agregarlas más adelante.</p>
    </section>
  )
}

function ReviewStep({ type, category, name, price, onModify }: { type: ItemType; category: string; name: string; price: string; onModify: () => void }) {
  return (
    <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Casi listo.</h1>
      <p className="mt-2 text-sm text-muted">Revisa la información antes de crear.</p>
      <div className="mt-7 rounded-2xl bg-neutral p-5"><span className="rounded-full bg-acid-green px-2.5 py-1 text-xs font-semibold">{type}</span><p className="mt-5 text-sm text-muted">{category || 'Sin categoría'}</p><h2 className="mt-1 text-xl font-bold">{name || 'Sin nombre'}</h2>{price.trim() !== '' && <p className="mt-2 text-xl font-bold">${price} <span className="text-xs font-medium text-muted">USD</span></p>}</div>
      <Button type="button" variant="secondary" onClick={onModify} className="mt-4 h-14 w-full">Modificar {type === 'Servicio' ? 'servicio' : 'producto'}</Button>
    </section>
  )
}

function CreatedProductScreen({ item, onAddAnother, onGoToInventory }: { item: Item | null; onAddAnother: () => void; onGoToInventory: () => void }) {
  const image = item?.images.find((currentImage) => currentImage.isPrimary) ?? item?.images[0]
  const isService = item?.tipo === 'SERVICE'

  return (
    <main className="screen-transition-forward min-h-screen bg-paper px-4 py-8 text-ink sm:px-8 sm:py-12">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl flex-col items-center justify-center">
        <span className="flex h-24 w-24 items-center justify-center rounded-full bg-acid-green"><TickCircle size={42} weight="Filled" /></span>
        <h1 className="mt-5 text-center text-3xl font-bold tracking-[-0.04em] sm:text-4xl">¡{isService ? 'Servicio' : 'Producto'} creado!</h1>
        <p className="mt-3 text-center text-sm text-muted">{item?.name || `Tu ${isService ? 'servicio' : 'producto'}`} ya está disponible para utilizar en tus diseños.</p>
        <div className="mt-5 flex w-full items-center gap-3 rounded-2xl bg-neutral p-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-paper text-creative-purple" aria-hidden>
            {image?.url ? <img src={image.url} alt="" className="h-full w-full object-cover" /> : isService ? <Sparkles size={27} weight="Outline" /> : <Box size={27} weight="Outline" />}
          </span>
          <div className="min-w-0 flex-1"><h2 className="truncate text-base font-bold">{item?.name || (isService ? 'Servicio' : 'Producto')}</h2><p className="mt-1 text-xs text-muted">{item?.categoria || 'Sin categoría'}</p></div>
          <strong className="text-base">{item ? formatPrice(item.price, item.currency) : ''}</strong>
        </div>
        <div className="mt-4 grid w-full gap-3">
          <button type="button" onClick={onAddAnother} className="h-14 w-full rounded-xl bg-ink text-sm font-bold text-paper transition hover:bg-ink/85">Agregar otro {isService ? 'servicio' : 'producto'}</button>
          <Button type="button" variant="secondary" onClick={onGoToInventory} className="h-14 w-full">Ir a productos y servicios</Button>
        </div>
      </div>
    </main>
  )
}

function formatPrice(price: number | null, currency: string): string {
  if (price === null) return ''
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(price)
}
