import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import type { BusinessFont } from '@/data/entities/BusinessFont'
import type { TemplateData, TemplateDocument, TemplateValue } from '@/data/entities/DesignTemplate'
import { collectTemplateImageBindings, collectTemplateTextBindings, isRecord, templateValue } from '@/helpers/templateDocument'
import { EditorField } from './EditorFields'
import { FontAutocomplete } from './FontAutocomplete'

const fallbackFonts: BusinessFont[] = [
  { name: 'Inter', cssFamily: 'Inter' },
  { name: 'Space Grotesk', cssFamily: 'Space Grotesk' },
  { name: 'Montserrat', cssFamily: 'Montserrat' },
  { name: 'Jost', cssFamily: 'Jost' },
  { name: 'Cormorant Garamond', cssFamily: 'Cormorant Garamond' },
  { name: 'Cinzel Decorative', cssFamily: 'Cinzel Decorative' },
].map((font) => ({
  ...font, id: `fallback-${font.cssFamily}`, businessId: '', provider: 'GOOGLE', providerKey: font.cssFamily,
  variants: (font.cssFamily === 'Cinzel Decorative' ? [400, 700, 900] : [400, 500, 600, 700])
    .map((weight) => ({ id: `${font.cssFamily}-${weight}`, weight, style: 'normal', format: null, storagePath: null })),
}))
function setValue(data: TemplateData, path: string, value: TemplateValue): TemplateData {
  // Copy only the changed branch, not every inventory row and image.
  const next = { ...data }
  if (Object.hasOwn(data, path)) return { ...next, [path]: value }
  const parts = path.split('.')
  let current: Record<string, TemplateValue> = next
  for (const part of parts.slice(0, -1)) {
    const existing = current[part]
    current[part] = isRecord(existing) ? { ...existing } : {}
    current = current[part] as Record<string, TemplateValue>
  }
  current[parts.at(-1) ?? path] = value
  return next
}

function scalar(data: TemplateData, path: string, fallback = ''): string {
  const value = templateValue(data, path)
  return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback
}

function arrayAt(data: TemplateData, path: string): Array<Record<string, TemplateValue>> {
  const value = templateValue(data, path)
  return Array.isArray(value) ? value.filter(isRecord).map((item) => item as Record<string, TemplateValue>) : []
}

function setArrayItem(data: TemplateData, path: string, index: number, key: string, value: string): TemplateData {
  const items = arrayAt(data, path).map((item) => ({ ...item }))
  if (!items[index]) items[index] = {}
  items[index][key] = value
  return setValue(data, path, items)
}

export function PreviewDataPanel({ data, document, onChange, fonts = [], searchFonts, hasInventory, inventoryLoading, inventoryError, canLoadInventory, onReloadInventory, onClose }: {
  data: TemplateData
  document: TemplateDocument
  onChange: Dispatch<SetStateAction<TemplateData>>
  fonts?: BusinessFont[]
  searchFonts?: (search: string) => Promise<BusinessFont[]>
  hasInventory: boolean
  inventoryLoading: boolean
  inventoryError: string
  canLoadInventory: boolean
  onReloadInventory: () => void
  onClose?: () => void
}) {
  const [selectedFonts, setSelectedFonts] = useState<BusinessFont[]>([])
  const imageBindings = useMemo(() => collectTemplateImageBindings(document), [document])
  const textBindings = useMemo(() => collectTemplateTextBindings(document), [document])
  const [assetError, setAssetError] = useState('')
  const availableFonts = useMemo(() => [...(fonts.length > 0 ? fonts : fallbackFonts), ...selectedFonts], [fonts, selectedFonts])
  const findFonts = useCallback((search: string) => searchFonts
    ? searchFonts(search)
    : Promise.resolve((fonts.length ? fonts : fallbackFonts).filter((font) => font.name.toLowerCase().includes(search.toLowerCase())).slice(0, 20)), [searchFonts, fonts])
  const [open, setOpen] = useState({ brand: true, texts: true, assets: true, typography: true, inventory: true })
  const productLists = arrayAt(data, 'product.productList').length > 0 ? arrayAt(data, 'product.productList') : arrayAt(data, 'product.productLists')
  const servicePath = Array.isArray(templateValue(data, 'service.serviceList')) ? 'service.serviceList' : 'service.serviceLists'
  const serviceLists = arrayAt(data, servicePath)
  const inventoryLists = arrayAt(data, 'inventory.inventoryLists')
  const hasPreviewInventory = inventoryLists.length > 0 || productLists.length > 0 || serviceLists.length > 0

  const fontFamilies = useMemo(() => availableFonts.map((font) => font.cssFamily).filter(Boolean), [availableFonts])
  const selectedFontQuery = [...new Set((['title', 'subtitle', 'body'] as const)
    .map((role) => scalar(data, `brand.${role}Font`, fontFamilies[0] ?? 'Inter')))]
    .filter((family) => {
      const font = availableFonts.find((font) => font.cssFamily === family)
      return !font || !('provider' in font) || font.provider === 'GOOGLE'
    })
    .sort().map((family) => {
      const font = availableFonts.find((font) => font.cssFamily === family)
      const weights = font?.variants.filter((variant) => variant.style === 'normal').map((variant) => variant.weight)
      const values = [...new Set(weights?.length ? weights : family === 'Cinzel Decorative' ? [400, 700, 900] : [400])].sort((a, b) => a - b)
      return `family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@${values.join(';')}`
    }).join('&')
  useEffect(() => {
    if (!selectedFontQuery) return
    const link = window.document.createElement('link')
    link.rel = 'stylesheet'
    link.href = `https://fonts.googleapis.com/css2?${selectedFontQuery}&display=swap`
    window.document.head.appendChild(link)
    return () => link.remove()
  }, [selectedFontQuery])

  const update = (path: string, value: TemplateValue) => onChange(setValue(data, path, value))
  const updateInventory = (next: TemplateData) => {
    onChange(next)
  }
  const updateAsset = async (path: string, file: File) => {
    setAssetError('')
    if (file.size > 5 * 1024 * 1024) { setAssetError('Máximo 5 MB por imagen.'); return }
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) { setAssetError('Formato de imagen no soportado.'); return }
    try {
      const source = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(new Error('No se pudo leer el archivo.'))
        reader.readAsDataURL(file)
      })
      onChange((current) => /^brand\.logo(?:Url)?$/.test(path)
        ? setValue(setValue(current, 'brand.logo', source), 'brand.logoUrl', source)
        : setValue(current, path, source))
    } catch (cause) { setAssetError(cause instanceof Error ? cause.message : 'No se pudo cargar la imagen.') }
  }
  const removeAsset = (path: string) => {
    // Distinguish an intentional removal from a legacy draft missing its published URL.
    const next = setValue(data, path, null)
    onChange(/^brand\.logo(?:Url)?$/.test(path) ? setValue(setValue(next, 'brand.logo', null), 'brand.logoUrl', null) : next)
  }
  const toggle = (key: keyof typeof open) => setOpen((current) => ({ ...current, [key]: !current[key] }))
  const clearInventory = () => updateInventory({
    ...Object.fromEntries(Object.entries(data).filter(([key]) => !/^(product|service|inventory)\./.test(key))),
    product: { productList: [], productLists: [], productWithCategories: [] },
    service: { serviceList: [], serviceLists: [] },
    inventory: { inventoryLists: [] },
  })

  return <div className="ae-preview-panel">
    <div className="ae-preview-heading"><div><span className="ae-kicker">DATOS DE PRUEBA</span><h2>Vista previa final</h2></div>{onClose && <button onClick={onClose}>Cerrar</button>}</div>
    <p className="ae-hint">Estos valores solo cambian la previsualización. Puedes seleccionar y mover capas en el lienzo: esos ajustes sí cambian la plantilla.</p>
    <PreviewSection title="Marca y colores" open={open.brand} onToggle={() => toggle('brand')}>
      <EditorField label="Nombre de la marca" value={scalar(data, 'brand.name')} onChange={(value) => update('brand.name', value)} />
      <div className="ae-preview-colors">{['color0', 'color1', 'color2'].map((key, index) => <PreviewColor key={key} label={`Color ${index}`} value={/^#[0-9A-F]{6}$/i.test(scalar(data, `brand.${key}`)) ? scalar(data, `brand.${key}`) : '#FFFFFF'} onCommit={(color) => {
        const aliases: Record<string, string> = { color0: 'primaryColor', color1: 'secondaryColor', color2: 'textColor' }
        onChange(setValue(setValue(data, `brand.${key}`, color), `brand.${aliases[key]}`, color))
      }} />)}</div>
    </PreviewSection>
    <PreviewSection title="Textos" open={open.texts} onToggle={() => toggle('texts')}>
      {textBindings.map((path) => <div key={path}>
        <EditorField label={path === 'text.title' ? 'Título' : path === 'text.subtitle' ? 'Subtítulo' : `Párrafo ${path.slice('text.paragraph'.length)}`}
          value={scalar(data, path)} multiline={path.startsWith('text.paragraph')} onChange={(value) => update(path, value)} />
        <p className="ae-hint"><code>{`{{${path}}}`}</code></p>
      </div>)}
      {!textBindings.length && <p className="ae-hint">Este diseño no contiene variables text.title, text.subtitle ni text.paragraph0, text.paragraph1, etc.</p>}
    </PreviewSection>
    <PreviewSection title="Imágenes y assets" open={open.assets} onToggle={() => toggle('assets')}>
      {imageBindings.filter((path) => path !== 'brand.logo' || !imageBindings.includes('brand.logoUrl')).map((path) => <AssetField key={path} label={path.startsWith('brand.') ? 'Logo de la marca' : path.slice('assets.'.length)} path={path} data={data} onUpload={updateAsset} onRemove={removeAsset} />)}
      {!imageBindings.length && <p className="ae-hint">Esta plantilla no contiene variables de imagen assets.* ni logo de marca.</p>}
      {assetError && <p className="ae-error" role="alert">{assetError}</p>}
      <p className="ae-hint">Se usan las URLs guardadas. Al subir un archivo, la vista previa muestra la imagen local y conserva la URL anterior hasta publicar. Máximo 5 MB.</p>
    </PreviewSection>
    <PreviewSection title="Tipografías" open={open.typography} onToggle={() => toggle('typography')}>
      {(['title', 'subtitle', 'body'] as const).map((role) => <FontAutocomplete key={role}
        label={role === 'title' ? 'Títulos' : role === 'subtitle' ? 'Subtítulos' : 'Textos'}
        value={scalar(data, `brand.${role}Font`, fontFamilies[0] ?? 'Inter')} searchFonts={findFonts}
        onSelect={(font) => {
          setSelectedFonts((current) => [...current.filter((item) => item.cssFamily !== font.cssFamily), font])
          update(`brand.${role}Font`, font.cssFamily)
        }} />)}
      <p className="ae-hint">Se usan en capas con `fontRole: title`, `subtitle` o `body`.</p>
    </PreviewSection>
    {hasInventory ? <PreviewSection title="Inventario dummy" open={open.inventory} onToggle={() => toggle('inventory')}>
      <p className="ae-hint">Catálogo compartido por categoría de diseño. Los cambios aquí solo afectan los datos de esta vista previa.</p>
      {(document.inventoryLimits?.products != null || document.inventoryLimits?.services != null) && <p className="ae-hint">
        Máximos de esta plantilla: productos {document.inventoryLimits?.products ?? 'sin límite'} · servicios {document.inventoryLimits?.services ?? 'sin límite'}. Aquí se conservan todos los elementos; el lienzo muestra solo los primeros hasta cada máximo.
      </p>}
      {inventoryLoading && <p role="status" className="ae-hint">Cargando inventario de la categoría…</p>}
      {inventoryError && <p role="alert" className="ae-error">{inventoryError}</p>}
      {!canLoadInventory && <p className="ae-hint">Selecciona una categoría de diseño en Configuración.</p>}
      {!hasPreviewInventory && <><p className="ae-hint">Carga los productos o servicios de la categoría seleccionada.</p><button className="ae-primary" disabled={!canLoadInventory || inventoryLoading} onClick={onReloadInventory}>Cargar inventario de categoría</button></>}
      {hasPreviewInventory && <><div className="ae-preview-inventory-actions"><span>{inventoryLists.length || productLists.length + serviceLists.length} elementos</span><button disabled={inventoryLoading} onClick={onReloadInventory}>Restablecer desde categoría</button><button disabled={inventoryLoading} onClick={clearInventory}>Limpiar vista previa</button></div>
        {productLists.map((item, index) => <PreviewItem key={`product-${index}`} item={item} index={index} path={arrayAt(data, 'product.productList').length > 0 ? 'product.productList' : 'product.productLists'} label="Producto" onChange={(patch) => {
          const path = arrayAt(data, 'product.productList').length > 0 ? 'product.productList' : 'product.productLists'
          const next = Object.entries(patch).reduce((current, [key, value]) => setArrayItem(current, path, index, key, value), data)
          const items = arrayAt(next, path)
          updateInventory(setValue(setValue(next, 'product.productList', items), 'product.productLists', items))
        }} />)}
        {serviceLists.map((item, index) => <PreviewItem key={`service-${index}`} item={item} index={index} path={servicePath} label="Servicio" onChange={(patch) => {
          const next = Object.entries(patch).reduce((current, [key, value]) => setArrayItem(current, servicePath, index, key, value), data)
          const items = arrayAt(next, servicePath)
          updateInventory(setValue(setValue(next, 'service.serviceList', items), 'service.serviceLists', items))
        }} />)}
      </>}
    </PreviewSection> : <section className="ae-preview-section"><p className="ae-hint">Esta plantilla no está configurada para usar inventario.</p></section>}
  </div>
}

function PreviewColor({ label, value, onCommit }: { label: string; value: string; onCommit: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  useEffect(() => { setDraft(value) }, [value])
  useEffect(() => {
    if (draft === value) return
    const timer = window.setTimeout(() => onCommit(draft), 150)
    return () => window.clearTimeout(timer)
  }, [draft, value, onCommit])
  return <label><span>{label}</span><input type="color" value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={() => { if (draft !== value) onCommit(draft) }} /></label>
}

function PreviewSection({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return <section className="ae-preview-section"><button className="ae-preview-section-title" onClick={onToggle}><strong>{title}</strong><span>{open ? '−' : '+'}</span></button>{open && <div className="ae-preview-section-body">{children}</div>}</section>
}

function AssetField({ label, path, data, onUpload, onRemove }: { label: string; path: string; data: TemplateData; onUpload: (path: string, file: File) => void; onRemove: (path: string) => void }) {
  const value = scalar(data, path)
  return <div className="ae-asset-field"><label className="ae-field"><span>{label}</span><input value={value.startsWith('data:') ? 'Imagen cargada' : value} placeholder={`{{${path}}}`} onChange={() => undefined} readOnly /></label><label className="ae-upload">Subir<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(event) => { const file = event.target.files?.[0]; if (file) void onUpload(path, file); event.target.value = '' }} /></label>{value && <button type="button" aria-label={`Quitar ${label}`} onClick={() => onRemove(path)}>Quitar</button>}</div>
}

function PreviewItem({ item, index, path, label, onChange }: { item: Record<string, TemplateValue>; index: number; path: string; label: string; onChange: (patch: Record<string, string>) => void }) {
  return <div className="ae-preview-item"><div className="ae-preview-item-label"><span>{label} {index + 1}</span><small>{path}</small></div><EditorField label="Nombre" value={String(item.title ?? item.name ?? '')} onChange={(value) => onChange({ name: value, title: value })} /><div className="ae-grid-two"><EditorField label="Precio" value={String(item.price ?? '')} onChange={(value) => onChange({ price: value })} /><EditorField label="Descripción" value={String(item.description ?? '')} onChange={(value) => onChange({ description: value })} /></div></div>
}
