import { useEffect, useRef, useState } from 'react'
import type { DesignTemplate, TemplateCategory } from '@/data/entities/DesignTemplate'
import type { DesignTemplateKit, DesignTemplateKitInput } from '@/data/entities/DesignTemplateKit'
import type { ManageDesignTemplateKits } from '@/data/useCases/ManageDesignTemplateKits'
import { hasDesignQrCode } from '@/helpers/designQrCode'

const emptyInput = (): DesignTemplateKitInput => ({ name: '', description: '', templateIds: [], qrTargets: {} })
const inputOf = ({ name, description, templateIds, qrTargets }: DesignTemplateKitInput) => ({ name, description, templateIds, qrTargets: qrTargets ?? {} })
const messageOf = (cause: unknown) => cause instanceof Error ? cause.message : 'No se pudo completar la operación.'

export function TemplateKitsPanel({ kits, catalog, categories, catalogLoading, catalogError, onReloadCatalog }: {
  kits: ManageDesignTemplateKits
  catalog: DesignTemplate[]
  categories: TemplateCategory[]
  catalogLoading: boolean
  catalogError: string
  onReloadCatalog: () => void
}) {
  const [items, setItems] = useState<DesignTemplateKit[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [id, setId] = useState<string>()
  const [input, setInput] = useState(emptyInput)
  const [saved, setSaved] = useState(() => JSON.stringify(emptyInput()))
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const inFlight = useRef(false)
  const dirty = JSON.stringify(input) !== saved
  const unavailable = input.templateIds.filter((templateId) => !catalog.some((template) => template.id === templateId))
  const filtered = catalog.filter((template) => template.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))

  useEffect(() => {
    let cancelled = false
    void kits.getAll().then((result) => {
      if (!cancelled) setItems(result)
    }).catch((cause) => {
      if (!cancelled) setLoadError(messageOf(cause))
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [kits, reload])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const open = (kit?: DesignTemplateKit) => {
    if (inFlight.current || (dirty && !window.confirm('Hay cambios sin guardar en el kit. ¿Descartarlos?'))) return
    const next = kit ? inputOf(kit) : emptyInput()
    setId(kit?.id)
    setInput(next)
    setSaved(JSON.stringify(next))
    setSearch('')
    setError('')
    setNotice('')
  }
  const toggle = (templateId: string) => {
    setInput((current) => {
      const templateIds = current.templateIds.includes(templateId)
        ? current.templateIds.filter((value) => value !== templateId) : [...current.templateIds, templateId]
      return { ...current, templateIds, qrTargets: Object.fromEntries(Object.entries(current.qrTargets ?? {})
        .filter(([source, target]) => templateIds.includes(source) && templateIds.includes(target))) }
    })
    setNotice('')
  }
  const save = async () => {
    if (inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await kits.save(input, id)
      const next = inputOf(result)
      setItems((current) => [result, ...current.filter((item) => item.id !== result.id)])
      setId(result.id)
      setInput(next)
      setSaved(JSON.stringify(next))
      setNotice('Kit guardado. Las plantillas originales no se han modificado.')
    } catch (cause) { setError(messageOf(cause)) }
    finally { inFlight.current = false; setSaving(false) }
  }

  return <>
    <section className="ae-section">
      <h2>Kits de plantillas</h2>
      <p className="ae-hint">Agrupa varias plantillas bajo un mismo nombre. Una plantilla puede pertenecer a distintos kits, sin duplicar su diseño.</p>
      <p className="ae-hint">Entorno interno sin autenticación. No exponer esta API a Internet.</p>
      <button type="button" className="ae-create-template" disabled={saving} onClick={() => open()}>Crear plantilla de kit</button>
      <form onSubmit={(event) => { event.preventDefault(); void save() }}>
        <fieldset className="ae-kit-fields" disabled={saving}>
          <legend>{id ? 'Editar kit' : 'Nuevo kit'}</legend>
          <label className="ae-field"><span>Nombre del kit</span><input required maxLength={180} value={input.name} onChange={(event) => { setInput({ ...input, name: event.target.value }); setNotice('') }} /></label>
          <label className="ae-field"><span>Descripción del kit (opcional)</span><textarea rows={3} maxLength={2000} value={input.description} onChange={(event) => { setInput({ ...input, description: event.target.value }); setNotice('') }} /></label>
          <div className="ae-section-title"><h3>Plantillas que aplican</h3><button type="button" disabled={catalogLoading} onClick={onReloadCatalog}>Actualizar</button></div>
          <p className="ae-hint">Selecciona de 2 a 100 plantillas. Se admiten borradores y publicadas; guardar el kit no publica sus plantillas.</p>
          <label className="ae-field"><span>Buscar plantilla</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          {catalogLoading && <p className="ae-hint">Cargando plantillas…</p>}
          {catalogError && <p className="ae-error" role="alert">{catalogError}</p>}
          {!catalogLoading && !catalogError && catalog.length < 2 && <p className="ae-hint">Crea al menos dos plantillas para formar un kit.</p>}
          <div className="ae-kit-options">
            {filtered.map((template) => <label key={template.id} className="ae-check ae-kit-option">
              <input type="checkbox" checked={input.templateIds.includes(template.id)} disabled={!input.templateIds.includes(template.id) && input.templateIds.length >= 100}
                onChange={() => toggle(template.id)} />
              <span><strong>{template.name}</strong><small>{categories.find((category) => category.id === template.categoryId)?.name ?? 'Plantilla'} · {template.published ? 'Publicada' : 'Borrador'}</small></span>
            </label>)}
          </div>
          {!catalogLoading && !catalogError && filtered.length === 0 && catalog.length > 0 && <p className="ae-hint">No hay plantillas que coincidan con la búsqueda.</p>}
          {!catalogLoading && !catalogError && unavailable.length > 0 && <div className="ae-error" role="alert">
            Hay plantillas del kit que ya no están disponibles. Retíralas y elige otras antes de guardar.
            {unavailable.map((templateId) => <button type="button" key={templateId} onClick={() => toggle(templateId)}>Retirar plantilla {templateId}</button>)}
          </div>}
          <p className="ae-hint" aria-live="polite">{input.templateIds.length} plantillas seleccionadas · {dirty ? 'Cambios sin guardar' : 'Sin cambios pendientes'}</p>
          {catalog.filter((template) => input.templateIds.includes(template.id) && hasDesignQrCode(template.document)).map((source) => <label className="ae-field" key={`qr-${source.id}`}>
            <span>QR de {source.name}</span>
            <select value={input.qrTargets?.[source.id] ?? ''} onChange={(event) => {
              const qrTargets = { ...input.qrTargets }
              if (event.target.value) qrTargets[source.id] = event.target.value
              else delete qrTargets[source.id]
              setInput({ ...input, qrTargets }); setNotice('')
            }}>
              <option value="">El negocio elige el destino</option>
              {catalog.filter((target) => input.templateIds.includes(target.id) && target.id !== source.id && ['DIGITAL', 'BOTH'].includes(target.modality))
                .map((target) => <option key={target.id} value={target.id}>{target.name} · obligatorio en este kit</option>)}
            </select>
            <small className="ae-hint">Apunta a la copia de ese diseño en cada kit del negocio. No cambia kits ya creados.</small>
          </label>)}
          <button type="submit" className="ae-primary" disabled={loading || !dirty || !input.name.trim() || input.templateIds.length < 2 || catalogLoading || Boolean(catalogError) || unavailable.length > 0}>
            {saving ? 'Guardando kit…' : 'Guardar kit'}
          </button>
        </fieldset>
      </form>
      {error && <p className="ae-error" role="alert">{error}</p>}
      {notice && <p className="ae-hint" role="status">{notice}</p>}
    </section>
    <section className="ae-section">
      <div className="ae-section-title"><h3>Kits guardados</h3><button type="button" disabled={loading || saving} onClick={() => { setLoading(true); setLoadError(''); setReload((value) => value + 1) }}>Actualizar kits</button></div>
      {loading && <p className="ae-hint">Cargando kits…</p>}
      {loadError && <p className="ae-error" role="alert">{loadError}</p>}
      {!loading && !loadError && items.length === 0 && <p className="ae-hint">Aún no hay kits guardados.</p>}
      <div className="ae-catalog">{items.map((kit) => <div key={kit.id} className={`ae-catalog-row ${kit.id === id ? 'is-active' : ''}`}>
        <button type="button" className="ae-catalog-open" disabled={saving} onClick={() => open(kit)}><strong>{kit.name}</strong><span>{kit.templateIds.length} plantillas</span></button>
      </div>)}</div>
    </section>
  </>
}
