import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft2, ImagePlus } from 'reicon-react'
import { Input } from '@/ui/components/Input'
import { ValidatedInput } from '@/ui/components/ValidatedInput'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import type { Category } from '@/data/entities/Category'
import type { Item } from '@/data/entities/Item'
import type { UpdateItemInput } from '@/data/repositories/ItemRepository'
import { useDebounce } from '@/ui/hooks/useDebounce'
import { useReorderableList } from '@/ui/hooks/useReorderableList'
import { isValidInventoryPriceInput, parseInventoryPrice } from '@/helpers/inventoryPrice'

type EditInventoryPageProps = {
  item: Item
  categories: Category[]
  section: string
  onBack: () => void
  onSave: (input: Omit<UpdateItemInput, 'negocioId' | 'id'>) => Promise<Item>
  onAddImages: (files: File[]) => Promise<Item>
}

export function EditInventoryPage({ item, categories, section, onBack, onSave, onAddImages }: EditInventoryPageProps) {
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

        {section === 'images' && <ImagesEditor item={item} onAddImages={onAddImages} />}
        {section === 'characteristics' && <CharacteristicsEditor item={item} onSave={onSave} />}
        {section !== 'images' && section !== 'characteristics' && <GeneralEditor item={item} categories={categories} onSave={onSave} />}
      </div>
    </main>
  )
}

function GeneralEditor({ item, categories, onSave }: { item: Item; categories: Category[]; onSave: EditInventoryPageProps['onSave'] }) {
  const [category, setCategory] = useState(item.categoria)
  const [name, setName] = useState(item.name)
  const [price, setPrice] = useState(item.price === null ? '' : String(item.price))
  const [error, setError] = useState<string | null>(null)
  const [touched, setTouched] = useState({ category: false, name: false, price: false })
  const hasChanges = useRef(false)
  const savedValues = useRef({ category: item.categoria, name: item.name, price: item.price })
  const saveQueue = useRef(Promise.resolve())
  const onSaveRef = useRef(onSave)
  useEffect(() => {
    onSaveRef.current = onSave
  }, [onSave])
  const availableCategories = categories.filter((current) => current.tipo === item.tipo)
  const values = useMemo(() => ({ category, name, price }), [category, name, price])
  const draft = useDebounce(values, 700)

  useEffect(() => {
    if (!hasChanges.current) return
    const next = { category: draft.category.trim(), name: draft.name.trim(), price: parseInventoryPrice(draft.price) }
    if (!next.category || !next.name || !isValidInventoryPriceInput(draft.price)) return
    saveQueue.current = saveQueue.current.then(async () => {
      const changes: Omit<UpdateItemInput, 'negocioId' | 'id'> = {}
      if (next.category !== savedValues.current.category) changes.categoria = next.category
      if (next.name !== savedValues.current.name) changes.name = next.name
      if (next.price !== savedValues.current.price) changes.price = next.price
      if (Object.keys(changes).length === 0) return
      setError(null)
      await onSaveRef.current(changes)
      savedValues.current = next
    })
      .catch((saveError: unknown) => setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar'))
  }, [draft])

  return (
    <div className="mt-8 grid gap-5">
      <label className="grid gap-2 text-sm font-semibold">Categoría<ValidatedInput value={category} onChange={(event) => { hasChanges.current = true; setTouched((current) => ({ ...current, category: true })); setCategory(event.target.value) }} list="inventory-categories" valid={category.trim().length > 0} touched={touched.category} error="Introduce una categoría." /></label>
      <datalist id="inventory-categories">{availableCategories.map((current) => <option key={current.id} value={current.name} />)}</datalist>
      <label className="grid gap-2 text-sm font-semibold">Nombre<ValidatedInput value={name} onChange={(event) => { hasChanges.current = true; setTouched((current) => ({ ...current, name: true })); setName(event.target.value) }} valid={name.trim().length > 0} touched={touched.name} error="Introduce un nombre." /></label>
      <label className="grid gap-2 text-sm font-semibold">Precio (USD) · opcional<ValidatedInput value={price} onChange={(event) => { hasChanges.current = true; setTouched((current) => ({ ...current, price: true })); setPrice(event.target.value) }} type="number" min="0.01" step="0.01" placeholder="Sin precio" valid={isValidInventoryPriceInput(price)} touched={touched.price} error="Deja el precio vacío o introduce un importe mayor que cero." /></label>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
    </div>
  )
}

function CharacteristicsEditor({ item, onSave }: { item: Item; onSave: EditInventoryPageProps['onSave'] }) {
  const [values, setValues] = useState(item.characteristics.map((characteristic) => characteristic.text))
  const [error, setError] = useState<string | null>(null)
  const hasChanges = useRef(false)
  const onSaveRef = useRef(onSave)
  const reorderValues = (nextValues: string[]) => {
    hasChanges.current = true
    setValues(nextValues)
  }
  const { draggingIndex, setRowRef, startDrag } = useReorderableList(values, reorderValues)
  useEffect(() => {
    onSaveRef.current = onSave
  }, [onSave])
  const draft = useDebounce(values, 700)

  useEffect(() => {
    if (!hasChanges.current) return
    setError(null)
    void onSaveRef.current({ characteristics: draft })
      .catch((saveError: unknown) => setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar'))
  }, [draft])

  return (
    <div className="mt-8">
      <p className="text-sm text-muted">Agrega los detalles que quieras destacar.</p>
      <div className="mt-5 grid gap-3">
        {values.map((value, index) => (
          <div ref={setRowRef(index)} key={`characteristic-${index}`} className={`relative pl-5 transition-opacity ${draggingIndex === index ? 'opacity-50' : ''}`}>
            <span className="absolute left-0 top-1/2 -translate-y-1/2 cursor-grab touch-none select-none text-muted active:cursor-grabbing" onPointerDown={(event) => startDrag(index, event)} aria-label={`Reordenar característica ${index + 1}`} role="button">⠿</span>
            <Input value={value} onChange={(event) => { hasChanges.current = true; setValues(values.map((current, currentIndex) => currentIndex === index ? event.target.value : current)) }} className="py-2.5 pr-12 text-sm" />
            <button type="button" onClick={() => { hasChanges.current = true; setValues(values.filter((_, currentIndex) => currentIndex !== index)) }} className="absolute right-3 top-1/2 -translate-y-1/2 text-2xl leading-none" aria-label={`Eliminar característica ${index + 1}`}>✕</button>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => { hasChanges.current = true; setValues([...values, '']) }} className="mt-4 h-14 w-full rounded-xl border border-ink text-sm font-semibold transition hover:bg-neutral">+&nbsp; Agregar característica</button>
      {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
    </div>
  )
}

function ImagesEditor({ item, onAddImages }: { item: Item; onAddImages: EditInventoryPageProps['onAddImages'] }) {
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="mt-8">
      <p className="text-sm text-muted">Administra las imágenes de este {item.tipo === 'PRODUCT' ? 'producto' : 'servicio'}.</p>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {item.images.map((image) => <img key={image.id} src={image.url} alt="" className="aspect-square w-full rounded-2xl object-cover" />)}
        <label className={`flex aspect-square flex-col items-center justify-center rounded-2xl bg-neutral px-3 text-center transition ${isUploading ? 'cursor-wait opacity-60' : 'cursor-pointer hover:bg-neutral/70'}`}>
          <ImagePlus size={29} weight="Outline" aria-hidden />
          <strong className="mt-2 text-sm">Subir imágenes</strong>
          <span className="mt-1 text-xs text-muted">PNG, JPG o SVG</span>
          <input type="file" multiple accept="image/png,image/jpeg,image/svg+xml" disabled={isUploading} className="sr-only" onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            event.currentTarget.value = ''
            if (files.length === 0) return
            setIsUploading(true)
            setError(null)
            void onAddImages(files)
              .catch((uploadError: unknown) => setError(uploadError instanceof Error ? uploadError.message : 'No se pudieron subir las imágenes'))
              .finally(() => setIsUploading(false))
          }} />
        </label>
      </div>
      {isUploading && <LoadingBackdrop label="Subiendo imágenes" />}
      {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
    </div>
  )
}
