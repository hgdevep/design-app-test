import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type Konva from 'konva'
import type { BusinessFont } from '@/data/entities/BusinessFont'
import type { DesignModality, DesignInventoryType, DesignUniqueItemType } from '@/data/entities/Design'
import type { DesignTemplate, DesignTemplateInput, TemplateCategory, TemplateData, TemplateLayer, TemplateLayerType } from '@/data/entities/DesignTemplate'
import type { ManageDesignTemplates } from '@/data/useCases/ManageDesignTemplates'
import { useDebounce } from '@/ui/hooks/useDebounce'
import { collectTemplateTags, isRecord, mapTemplateLayer, moveTemplateLayer, parseTemplateData, parseTemplateDocument, reorderTemplateLayer } from '@/helpers/templateDocument'
import { applyCategoryInventory, configureTemplateInventory } from '@/helpers/templatePublication'
import { EditorCanvas } from './components/EditorCanvas'
import { EditorField, JsonField } from './components/EditorFields'
import { LayerInspector } from './components/LayerInspector'
import { PreviewDataPanel } from './components/PreviewDataPanel'
import { useEditorHistory } from './hooks/useEditorHistory'
import { ExportConfigurationPanel } from './components/ExportConfigurationPanel'
import { createTemplateExportConfiguration, parseTemplateExportConfiguration } from '@/helpers/templateExportConfiguration'
import type { TemplateExportConfiguration } from '@/data/entities/TemplateExportConfiguration'
import { createEditorLayer, exampleDocument, sampleData as exampleData, tagCatalog } from './examples'
import './AdminEditor.css'

const draftKey = 'design-app:admin-editor:recovery:v1'
const emptyFonts: BusinessFont[] = []
const messageOf = (cause: unknown) => cause instanceof Error ? cause.message : 'Ocurrió un error inesperado.'
const inputOf = (value: DesignTemplateInput): DesignTemplateInput => ({
  name: value.name, description: value.description, categoryId: value.categoryId,
  hasInventory: value.hasInventory, uniqueProductService: value.uniqueProductService,
  modality: value.modality, inventoryType: value.inventoryType, uniqueItemType: value.uniqueItemType,
  document: value.document, sampleData: value.sampleData,
  exportConfiguration: value.exportConfiguration,
})
const fingerprint = (input: DesignTemplateInput) => JSON.stringify(inputOf(input))

function download(content: Blob | string, name: string) {
  const url = typeof content === 'string' ? content : URL.createObjectURL(content)
  const anchor = window.document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  if (typeof content !== 'string') window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function cloneLayer(layer: TemplateLayer): TemplateLayer {
  return { ...structuredClone(layer), id: `${layer.type}-${crypto.randomUUID()}`, children: layer.children?.map(cloneLayer) }
}

function findLayer(layers: TemplateLayer[], id: string | null): TemplateLayer | undefined {
  if (!id) return undefined
  for (const layer of layers) {
    if (layer.id === id) return layer
    const nested = layer.children ? findLayer(layer.children, id) : undefined
    if (nested) return nested
  }
  return undefined
}

function removeLayer(layers: TemplateLayer[], id: string): TemplateLayer[] {
  return layers
    .filter((layer) => layer.id !== id)
    .map((layer) => layer.children ? { ...layer, children: removeLayer(layer.children, id) } : layer)
}

function hasFooterTextureLayer(layers: TemplateLayer[]): boolean {
  return layers.some((layer) => (layer.type === 'image' && /\{\{\s*assets\.footerTexture\s*\}\}/.test(layer.src ?? ''))
    || Boolean(layer.children && hasFooterTextureLayer(layer.children)))
}

function readImport(raw: unknown): DesignTemplateInput {
  if (!isRecord(raw)) throw new Error('Pega un objeto JSON válido.')
  const envelope = isRecord(raw.document)
  return {
    name: envelope && typeof raw.name === 'string' ? raw.name : 'Nueva plantilla',
    description: envelope && typeof raw.description === 'string' ? raw.description : '',
    categoryId: envelope && typeof raw.categoryId === 'string' ? raw.categoryId : '',
    hasInventory: envelope ? raw.hasInventory === true : false,
    uniqueProductService: envelope ? raw.uniqueProductService === true && raw.hasInventory === true : false,
    modality: ['PHYSICAL', 'DIGITAL', 'BOTH'].includes(String(raw.modality)) ? raw.modality as DesignModality : 'DIGITAL',
    inventoryType: envelope && raw.hasInventory === true
      ? ['PRODUCTS', 'SERVICES', 'BOTH'].includes(String(raw.inventoryType)) ? raw.inventoryType as DesignInventoryType : 'BOTH'
      : null,
    uniqueItemType: envelope && raw.hasInventory === true && raw.uniqueProductService === true
      ? raw.uniqueItemType === 'SERVICE' || raw.inventoryType === 'SERVICES' ? 'SERVICE' : 'PRODUCT'
      : null,
    document: parseTemplateDocument(envelope ? raw.document : raw),
    // Imported JSON must not receive demo account values implicitly.
    sampleData: envelope && raw.sampleData !== undefined ? parseTemplateData(raw.sampleData) : {},
    exportConfiguration: envelope && raw.exportConfiguration != null ? parseTemplateExportConfiguration(raw.exportConfiguration) : createTemplateExportConfiguration(),
  }
}

export function AdminEditor({ templates, fonts = emptyFonts, searchFonts }: { templates: ManageDesignTemplates; fonts?: BusinessFont[]; searchFonts?: (search: string) => Promise<BusinessFont[]> }) {
  const history = useEditorHistory()
  const { document, reset, clear, commit, undo, redo } = history
  const [name, setName] = useState('Nueva plantilla')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [hasInventory, setHasInventory] = useState(false)
  const [uniqueProductService, setUniqueProductService] = useState(false)
  const [modality, setModality] = useState<DesignModality>('DIGITAL')
  const [inventoryType, setInventoryType] = useState<DesignInventoryType | null>(null)
  const [uniqueItemType, setUniqueItemType] = useState<DesignUniqueItemType | null>(null)
  const [sampleData, setSampleData] = useState<TemplateData>({})
  const [exportConfiguration, setExportConfiguration] = useState<TemplateExportConfiguration>(createTemplateExportConfiguration)
  const [remote, setRemote] = useState<{ id: string; revision: number } | undefined>()
  const [savedKey, setSavedKey] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<'template' | 'layers' | 'data'>('template')
  const [categories, setCategories] = useState<TemplateCategory[]>([])
  const [catalog, setCatalog] = useState<DesignTemplate[]>([])
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [categoryError, setCategoryError] = useState('')
  const [catalogError, setCatalogError] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const saveInFlight = useRef(false)
  const [preview, setPreview] = useState(false)
  const [zoom, setZoom] = useState<number | null>(null)
  const [viewport, setViewport] = useState({ width: 800, height: 750 })
  const [importOpen, setImportOpen] = useState(true)
  const [importText, setImportText] = useState('')
  const [importError, setImportError] = useState('')
  const [recovery, setRecovery] = useState<string | null>(() => {
    try { return localStorage.getItem(draftKey) } catch { return null }
  })
  const catalogStartupHandled = useRef(false)
  const autoSaveFailedKey = useRef<string | null>(null)
  const recoveryRestored = useRef(false)
  const stageRef = useRef<Konva.Stage>(null)
  const documentGeneration = useRef(0)
  const [inventoryReload, setInventoryReload] = useState(0)
  const [inventoryCatalog, setInventoryCatalog] = useState({ key: '', loading: false, error: '' })
  const inventoryKey = `${categoryId}:${inventoryType}:${uniqueItemType}:${inventoryReload}`
  const inventoryReady = !hasInventory || !categoryId || (inventoryCatalog.key === inventoryKey && !inventoryCatalog.loading && !inventoryCatalog.error)
  const hasDocument = Boolean(document)
  useEffect(() => {
    if (!hasDocument || !hasInventory || !categoryId || !inventoryType) return
    let cancelled = false
    const generation = documentGeneration.current
    setInventoryCatalog({ key: inventoryKey, loading: true, error: '' })
    void templates.getInventory(categoryId, inventoryType, uniqueItemType).then((items) => {
      if (cancelled || generation !== documentGeneration.current) return
      setSampleData((current) => applyCategoryInventory(current, items, { hasInventory, inventoryType, uniqueItemType }))
      setInventoryCatalog({ key: inventoryKey, loading: false, error: '' })
    }).catch((cause) => {
      if (!cancelled && generation === documentGeneration.current) {
        setInventoryCatalog({ key: inventoryKey, loading: false, error: messageOf(cause) })
      }
    })
    return () => { cancelled = true }
  }, [hasDocument, hasInventory, categoryId, inventoryType, uniqueItemType, inventoryKey, templates])
  const workspaceRef = useRef<HTMLDivElement>(null)
  const selected = document ? findLayer(document.layers, selectedId) : undefined
  const configuredSampleData = useMemo(() => inventoryReady
    ? configureTemplateInventory(sampleData, { hasInventory, inventoryType, uniqueItemType })
    : applyCategoryInventory(sampleData, [], { hasInventory, inventoryType, uniqueItemType }), [sampleData, hasInventory, inventoryType, uniqueItemType, inventoryReady])
  const input = useMemo<DesignTemplateInput | null>(() => document ? {
    name, description, categoryId, hasInventory, uniqueProductService, modality, inventoryType, uniqueItemType, document, sampleData: configuredSampleData, exportConfiguration,
  } : null, [name, description, categoryId, hasInventory, uniqueProductService, modality, inventoryType, uniqueItemType, document, configuredSampleData, exportConfiguration])
  const inputKey = useMemo(() => input ? fingerprint(input) : null, [input])
  const dirty = Boolean(inputKey && inputKey !== savedKey)
  const debouncedInput = useDebounce(input, 900)
  const tags = useMemo(() => document ? collectTemplateTags(document) : [], [document])
  // Prioritize readable artwork on desktop. Tall documents scroll vertically
  // instead of shrinking to fit the short workspace.
  const fit = document ? Math.max(0.02, Math.min((viewport.width - 100) / document.width, 0.6)) : 1
  const scale = zoom ?? fit

  const loadCatalog = useCallback(async () => {
    const [categoryResult, templateResult] = await Promise.allSettled([templates.getCategories(), templates.getAll()])
    if (categoryResult.status === 'fulfilled') { setCategories(categoryResult.value); setCategoryError('') }
    else setCategoryError(messageOf(categoryResult.reason))
    if (templateResult.status === 'fulfilled') { setCatalog(templateResult.value); setCatalogError('') }
    else setCatalogError(messageOf(templateResult.reason))
    setCatalogLoading(false)
  }, [templates])
  useEffect(() => { void loadCatalog() }, [loadCatalog])

  useEffect(() => {
    if (catalogLoading || catalogStartupHandled.current) return
    catalogStartupHandled.current = true
    if (catalog.length > 0 && !document) setImportOpen(false)
  }, [catalogLoading, catalog.length, document])

  useEffect(() => {
    const node = workspaceRef.current
    if (!node) return
    const observer = new ResizeObserver(([entry]) => setViewport({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!input) return
    const timer = window.setTimeout(() => {
      try { localStorage.setItem(draftKey, JSON.stringify({ ...input, sampleData: inventoryReady ? input.sampleData : sampleData, remote, savedKey })) }
      catch { setError('No se pudo guardar el borrador local (espacio insuficiente). Descarga el JSON para no perder tu trabajo.') }
    }, 600)
    return () => window.clearTimeout(timer)
  }, [input, sampleData, inventoryReady, remote, savedKey])

  // New valid drafts are saved automatically too. One shared lock serializes
  // autosave/publication; never save a debounced value from an older document.
  useEffect(() => {
    if (!inventoryReady || !debouncedInput || debouncedInput !== input || saving || saveInFlight.current
      || !debouncedInput.name.trim() || !debouncedInput.categoryId) return
    const candidateKey = fingerprint(debouncedInput)
    if (candidateKey === savedKey || candidateKey === autoSaveFailedKey.current) return
    const generation = documentGeneration.current
    saveInFlight.current = true
    setSaving(true)
    void templates.save(debouncedInput, remote)
      .then((result) => {
        if (generation !== documentGeneration.current) return
        setRemote({ id: result.id, revision: result.revision })
        setSavedKey(candidateKey)
        autoSaveFailedKey.current = null
        setCatalog((current) => [result, ...current.filter((template) => template.id !== result.id)])
        setError('')
      })
      .catch((cause) => {
        if (generation !== documentGeneration.current) return
        autoSaveFailedKey.current = candidateKey
        setError(messageOf(cause))
      })
      .finally(() => {
        saveInFlight.current = false
        setSaving(false)
      })
  }, [debouncedInput, input, inventoryReady, remote, savedKey, saving, templates])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const patchLayer = useCallback((id: string, patch: Partial<TemplateLayer>) => {
    commit((current) => ({ ...current, layers: mapTemplateLayer(current.layers, id, patch) }))
  }, [commit])

  const removeSelected = useCallback(() => {
    if (!selected || selected.locked || preview) return
    commit((current) => ({ ...current, layers: removeLayer(current.layers, selected.id) }))
    setSelectedId(null)
  }, [selected, preview, commit])
  const duplicateSelected = useCallback(() => {
    if (!selected || selected.locked || preview) return
    const cloned = cloneLayer(selected)
    cloned.x += 24
    cloned.y += 24
    cloned.name = `${selected.name ?? selected.id} · copia`
    commit((current) => ({ ...current, layers: [...current.layers, cloned] }))
    setSelectedId(cloned.id)
  }, [selected, preview, commit])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (importOpen || preview || (event.target instanceof HTMLElement && (event.target.isContentEditable || /INPUT|TEXTAREA|SELECT|BUTTON/.test(event.target.tagName)))) return
      const modifier = event.metaKey || event.ctrlKey
      if (modifier && event.key.toLowerCase() === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo() }
      else if (modifier && event.key.toLowerCase() === 'y') { event.preventDefault(); redo() }
      else if (modifier && event.key.toLowerCase() === 'd') { event.preventDefault(); duplicateSelected() }
      else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); removeSelected() }
      else if (event.key === 'Escape') setSelectedId(null)
      else if (selected && !selected.locked && event.key.startsWith('Arrow')) {
        event.preventDefault()
        const delta = event.shiftKey ? 10 : 1
        patchLayer(selected.id, {
          x: selected.x + (event.key === 'ArrowRight' ? delta : event.key === 'ArrowLeft' ? -delta : 0),
          y: selected.y + (event.key === 'ArrowDown' ? delta : event.key === 'ArrowUp' ? -delta : 0),
        })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selected, importOpen, preview, undo, redo, removeSelected, duplicateSelected, patchLayer])

  const openDocument = (next: DesignTemplateInput, identity?: { id: string; revision: number }, saved?: string | null) => {
    documentGeneration.current += 1
    setInventoryReload((value) => value + 1)
    reset(next.document); setName(next.name); setDescription(next.description); setCategoryId(next.categoryId)
    setHasInventory(next.hasInventory); setUniqueProductService(next.uniqueProductService); setSampleData(next.sampleData)
    setModality(next.modality)
    setInventoryType(next.inventoryType)
    setUniqueItemType(next.uniqueItemType)
    setExportConfiguration(next.exportConfiguration ?? createTemplateExportConfiguration())
    autoSaveFailedKey.current = null
    setRemote(identity); setSavedKey(saved ?? null); setSelectedId(null); setZoom(null); setPreview(false)
    setImportOpen(false); setImportError(''); setError(''); setNotice('')
  }

  useEffect(() => {
    if (!recovery || recoveryRestored.current || catalogLoading || document) return
    recoveryRestored.current = true
    try {
      const raw: unknown = JSON.parse(recovery)
      const restored = readImport(raw)
      const identity = isRecord(raw) && isRecord(raw.remote) && typeof raw.remote.id === 'string' && typeof raw.remote.revision === 'number'
        ? { id: raw.remote.id, revision: raw.remote.revision } : undefined
      openDocument(restored, identity, isRecord(raw) && typeof raw.savedKey === 'string' ? raw.savedKey : null)
      setRecovery(null)
    } catch {
      // Keep the recovery action available in the import modal when the
      // browser contains an old/corrupt draft.
    }
  }, [recovery, catalogLoading, document])
  const confirmReplace = () => !dirty || window.confirm('Hay cambios sin guardar en Supabase. ¿Reemplazar el documento actual? Descarga antes el JSON si quieres conservarlos.')
  const applyImport = () => {
    try {
      const next = readImport(JSON.parse(importText))
      if (confirmReplace()) openDocument(next)
    } catch (cause) { setImportError(messageOf(cause)) }
  }
  const recoverDraft = () => {
    try {
      const raw: unknown = JSON.parse(recovery ?? '')
      const restored = readImport(raw)
      const identity = isRecord(raw) && isRecord(raw.remote) && typeof raw.remote.id === 'string' && typeof raw.remote.revision === 'number'
        ? { id: raw.remote.id, revision: raw.remote.revision } : undefined
      openDocument(restored, identity, isRecord(raw) && typeof raw.savedKey === 'string' ? raw.savedKey : null)
      setRecovery(null)
    } catch (cause) { setImportError(`No se pudo recuperar el borrador: ${messageOf(cause)}`) }
  }
  const addLayer = (type: TemplateLayerType) => {
    if (!document || preview) return
    const layer = createEditorLayer(type)
    commit({ ...document, layers: [...document.layers, layer] })
    setSelectedId(layer.id); setTab('layers')
  }
  const createFooterTexture = () => {
    if (!document || hasFooterTextureLayer(document.layers)) return
    const layer: TemplateLayer = {
      ...createEditorLayer('image'),
      name: 'footerTexture',
      src: '{{assets.footerTexture}}',
      width: Math.min(430, document.width),
      height: Math.min(400, document.height),
      x: Math.max(0, document.width - 430),
      y: Math.max(0, document.height - 400),
      objectFit: 'contain',
      fit: 'contain',
    }
    commit({ ...document, layers: [...document.layers, layer] })
    setPreview(false)
    setSelectedId(layer.id)
    setTab('layers')
    setNotice('Capa footerTexture creada. Ajusta su posición y tamaño; la imagen subida aparecerá en Vista previa.')
  }
  const reorder = (id: string, delta: 1 | -1) => {
    if (preview) return
    commit((current) => ({ ...current, layers: reorderTemplateLayer(current.layers, id, delta) }))
    setSelectedId(id)
  }
  const moveLayer = (id: string, targetId: string, placement: 'above' | 'below') => {
    if (preview) return
    commit((current) => ({ ...current, layers: moveTemplateLayer(current.layers, id, targetId, placement) }))
    setSelectedId(id)
  }
  const alignSelected = (alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => {
    const node = stageRef.current?.findOne((candidate: Konva.Node) => candidate.getAttr('sourceId') === selectedId || candidate.id() === selectedId)
    if (!selected || selected.locked || !document || !node) return
    const box = node.getClientRect({ relativeTo: stageRef.current ?? undefined })
    box.y -= node.getLayer()?.y() ?? 0
    const targetX = alignment === 'left' ? 0 : alignment === 'center' ? (document.width - box.width) / 2 : document.width - box.width
    const targetY = alignment === 'top' ? 0 : alignment === 'middle' ? (document.height - box.height) / 2 : document.height - box.height
    const stage = stageRef.current
    const parent = node.getParent()
    if (!stage || !parent) return
    const horizontal = ['left', 'center', 'right'].includes(alignment)
    const origin = node.getAbsolutePosition()
    const stageTransform = stage.getAbsoluteTransform()
    const a = stageTransform.point({ x: 0, y: 0 })
    const b = stageTransform.point({ x: horizontal ? targetX - box.x : 0, y: horizontal ? 0 : targetY - box.y })
    const local = parent.getAbsoluteTransform().copy().invert().point({ x: origin.x + b.x - a.x, y: origin.y + b.y - a.y })
    patchLayer(selected.id, { x: local.x, y: local.y })
  }
  const uploadImage = async (file: File) => {
    const layerId = selectedId
    if (!layerId || preview) return
    const generation = documentGeneration.current
    if (file.size > 5 * 1024 * 1024) { setError('Máximo 5 MB por imagen. Usa una URL para archivos mayores.'); return }
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) { setError('Formato de imagen no soportado.'); return }
    try {
      setError('')
      const source = await templates.uploadImage(file)
      if (documentGeneration.current !== generation) return
      patchLayer(layerId, { src: source })
      setNotice('Imagen fija subida a Supabase Storage.')
    } catch (cause) { setError(messageOf(cause)) }
  }
  const publish = async () => {
    if (!input || !remote || !inventoryReady || saveInFlight.current) return
    saveInFlight.current = true
    autoSaveFailedKey.current = null
    setSaving(true); setPublishing(true); setError(''); setNotice('')
    try {
      const result = await templates.publish(input, remote)
      setRemote({ id: result.id, revision: result.revision })
      setSavedKey(fingerprint(input))
      setCatalog((current) => [result, ...current.filter((template) => template.id !== result.id)])
      setCatalogError('')
      setNotice('Plantilla publicada. La vista previa y sus imágenes están disponibles para los usuarios.')
    } catch (cause) { setError(messageOf(cause)) }
    finally { saveInFlight.current = false; setSaving(false); setPublishing(false) }
  }
  const deleteTemplate = async (template: DesignTemplate) => {
    if (!window.confirm(`¿Eliminar "${template.name}"? Se marcará como DELETED y dejará de aparecer en el catálogo.`)) return
    setError(''); setNotice('')
    try {
      await templates.delete(template.id)
      setCatalog((current) => current.filter((item) => item.id !== template.id))
      if (remote?.id === template.id) {
        documentGeneration.current += 1
        clear()
        setRemote(undefined)
        setSavedKey(null)
        setSelectedId(null)
        setImportOpen(false)
      }
      setNotice('Plantilla eliminada')
    } catch (cause) {
      setError(messageOf(cause))
    }
  }
  const exportJson = () => {
    if (!input) return
    download(new Blob([JSON.stringify({ schema: 'design-app-template', ...input }, null, 2)], { type: 'application/json' }), `${name || 'plantilla'}.json`)
    setNotice('JSON descargado. Conserva metatags, configuración y datos de prueba.')
  }
  const exportPng = async () => {
    const stage = stageRef.current
    if (!stage || !document) return
    setError('')
    try {
      await window.document.fonts.ready
      const controls = stage.findOne('.editor-controls')
      const artwork = stage.findOne('.editor-artwork')
      const artworkY = artwork?.y() ?? 0
      controls?.hide()
      artwork?.y(0)
      try { download(stage.toDataURL({ x: 0, y: 0, width: document.width * scale, height: document.height * scale, pixelRatio: 1 / scale }), `${name || 'plantilla'}.png`) }
      finally { artwork?.y(artworkY); controls?.show(); stage.batchDraw() }
      setNotice('PNG descargado al tamaño original del lienzo.')
    } catch { setError('No se pudo exportar. Revisa las imágenes (CORS) y el tamaño del lienzo. Prueba subiendo una imagen local.') }
  }

  return <main className="admin-editor">
    <header className="ae-header">
      <div className="ae-brand"><span className="ae-brand-mark">A<span>e</span></span><div><strong>AdminEditor</strong><span>Estudio de plantillas</span></div></div>
      <div className="ae-document-title"><strong>{name}</strong><span>{remote ? `Rev. ${remote.revision} · ` : ''}{dirty ? 'Cambios sin guardar' : document ? 'Guardado en Supabase' : 'Comienza con un JSON'}</span></div>
      <div className="ae-header-actions">
        <button onClick={() => { setImportText(''); setImportError(''); setImportOpen(true) }} disabled={saving}>Importar / abrir</button>
        <button onClick={exportJson} disabled={!document}>JSON ↓</button>
        <button onClick={() => void exportPng()} disabled={!document}>PNG ↓</button>
        <button className="ae-primary" onClick={() => void publish()} title={!remote ? 'Completa nombre y categoría para que se guarde el borrador automáticamente.' : !inventoryReady ? 'Espera a que cargue el inventario de la categoría o reintenta la consulta.' : 'Publicar el diseño y su vista previa configurada'} disabled={!document || !remote || !inventoryReady || saving}>{publishing ? 'Publicando…' : 'Publicar plantilla'}</button>
      </div>
    </header>
    <div className="ae-main">
      <aside className="ae-sidebar ae-left">
        <nav className="ae-tabs" aria-label="Panel del editor">{(['template', 'layers', 'data'] as const).map((value, index) => <button key={value} aria-selected={tab === value} onClick={() => setTab(value)}>{['Plantilla', 'Capas', 'Variables'][index]}</button>)}</nav>
        <div className="ae-panel-scroll">
          {tab === 'template' && <>
            <section className="ae-section"><h2>Configuración</h2>
              <EditorField label="Nombre de plantilla" value={name} onChange={setName} />
              <EditorField label="Descripción" value={description} multiline onChange={setDescription} />
              <label className="ae-field"><span>Modalidad de uso</span><select value={modality} onChange={(event) => setModality(event.target.value as DesignModality)}>
                <option value="PHYSICAL">Física</option><option value="DIGITAL">Digital</option><option value="BOTH">Física y digital</option>
              </select></label>
              <label className="ae-field"><span>Categoría de diseño</span><select value={categoryId} onChange={(event) => setCategoryId(event.target.value)}><option value="">Selecciona una categoría</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
              {categoryError && <p className="ae-error">{categoryError}</p>}
              {!categoryError && !catalogLoading && categories.length === 0 && <p className="ae-hint">No hay categorías disponibles. Revisa la migración y permisos del catálogo.</p>}
              <label className="ae-check"><input type="checkbox" checked={hasInventory} onChange={(event) => {
                setHasInventory(event.target.checked)
                setInventoryType(event.target.checked ? 'BOTH' : null)
                setUniqueItemType(null); setUniqueProductService(false)
              }} />Usa inventario</label>
              {hasInventory && <>
                <label className="ae-field"><span>Tipo de inventario</span><select value={inventoryType ?? 'BOTH'} onChange={(event) => {
                  const type = event.target.value as DesignInventoryType
                  setInventoryType(type)
                  if ((type === 'PRODUCTS' && uniqueItemType === 'SERVICE') || (type === 'SERVICES' && uniqueItemType === 'PRODUCT')) {
                    setUniqueItemType(null); setUniqueProductService(false)
                  }
                }}><option value="PRODUCTS">Productos</option><option value="SERVICES">Servicios</option><option value="BOTH">Productos y servicios</option></select></label>
                <label className="ae-field"><span>Contenido del diseño</span><select value={uniqueItemType ?? ''} onChange={(event) => {
                  setUniqueItemType(event.target.value ? event.target.value as DesignUniqueItemType : null)
                  setUniqueProductService(Boolean(event.target.value))
                }}><option value="">Listado (varios elementos)</option>
                  {inventoryType !== 'SERVICES' && <option value="PRODUCT">Producto único</option>}
                  {inventoryType !== 'PRODUCTS' && <option value="SERVICE">Servicio único</option>}
                </select></label>
              </>}
              {hasInventory && categoryId && !inventoryReady && <p className="ae-hint">{inventoryCatalog.error || 'Cargando inventario de la categoría…'}</p>}
              {hasInventory && inventoryCatalog.key === inventoryKey && inventoryCatalog.error && <button onClick={() => setInventoryReload((value) => value + 1)}>Reintentar inventario de categoría</button>}
              <p className="ae-hint">{remote && catalog.find((template) => template.id === remote.id)?.published ? 'Publicada. Los cambios del borrador se muestran al volver a publicar.' : 'Borrador no publicado.'}</p>
              <p className="ae-hint">La categoría clasifica la plantilla. El inventario puede incluir productos y servicios.</p>
            </section>
            {document && <ExportConfigurationPanel value={exportConfiguration} document={document} onChange={setExportConfiguration} />}
            {document && <section className="ae-section"><h3>Lienzo</h3><div className="ae-grid-two">
              <EditorField label="Ancho (px)" type="number" value={document.width} min={1} max={8192} onChange={(value) => { commit({ ...document, width: Number(value) }); setZoom(null) }} />
              <EditorField label="Alto (px)" type="number" value={document.height} min={1} max={8192} onChange={(value) => { commit({ ...document, height: Number(value) }); setZoom(null) }} />
            </div><EditorField label="Fondo / metatag" value={document.background} onChange={(background) => commit({ ...document, background })} /></section>}
            <section className="ae-section"><div className="ae-section-title"><h3>Plantillas guardadas</h3><button title="Actualizar catálogo" onClick={() => { setCatalogLoading(true); void loadCatalog() }} disabled={catalogLoading}>↻</button></div>
              <button className="ae-create-template" onClick={() => { setImportText(''); setImportError(''); setImportOpen(true) }}>Crear plantilla</button>
              {catalogLoading && <p className="ae-hint">Cargando catálogo…</p>}
              {catalogError && <p className="ae-error">{catalogError}</p>}
              {!catalogLoading && !catalogError && catalog.length === 0 && <p className="ae-hint">Aún no hay plantillas guardadas.</p>}
              <div className="ae-catalog">{catalog.map((template) => <div key={template.id} className={`ae-catalog-row ${remote?.id === template.id ? 'is-active' : ''}`}>
                <button disabled={saving} className="ae-catalog-open" onClick={() => {
                  try { if (confirmReplace()) openDocument({ ...template, document: parseTemplateDocument(template.document) }, { id: template.id, revision: template.revision }, fingerprint(template)) }
                  catch (cause) { setError(messageOf(cause)) }
                }}><strong>{template.name}</strong><span>{categories.find((category) => category.id === template.categoryId)?.name ?? 'Plantilla'} · {template.document.width} × {template.document.height}</span></button>
                <button className="ae-catalog-delete" disabled={saving} title="Eliminar plantilla" aria-label={`Eliminar ${template.name}`} onClick={(event) => { event.stopPropagation(); void deleteTemplate(template) }}>×</button>
              </div>)}</div>
              {remote && input && <button onClick={() => openDocument({ ...input, name: `${input.name} · copia` })} disabled={saving}>Crear copia como borrador</button>}
            </section>
          </>}
          {tab === 'layers' && <section className="ae-section"><div className="ae-section-title"><h2>Capas</h2><span className="ae-badge">{document?.layers.length ?? 0}</span></div>
           <p className="ae-hint">Arrastra una capa encima o debajo de otra del mismo grupo, o usa ↑ y ↓. En capas libres cambia frente/fondo; en grupos flow cambia el orden del contenido.</p>
            <div className="ae-layers">{document?.layers.toReversed().map((layer, index, siblings) => <LayerTreeNode key={layer.id} layer={layer} selectedId={selectedId} onSelect={setSelectedId} onPatch={patchLayer} onReorder={reorder} onMove={moveLayer} siblingIds={siblings.map((item) => item.id)} canMoveUp={index > 0 && layer.id !== 'background'} canMoveDown={index < siblings.length - 1 && siblings[index + 1].id !== 'background' && layer.id !== 'background'} preview={preview} />)}</div>
          </section>}
          {tab === 'data' && <>
            <section className="ae-section"><h2>Datos de prueba</h2><p className="ae-hint">Solo previsualización. No se sustituyen los metatags guardados. Admite claves planas como home.html y objetos anidados. No uses datos sensibles en este entorno abierto.</p>
              <button onClick={() => setSampleData({})}>Limpiar datos de prueba</button>
              <JsonField label="Contexto de marca e inventario" value={sampleData} rows={18} onApply={(value) => setSampleData(parseTemplateData(value))} />
            </section>
            <section className="ae-section"><h3>Metatags de esta plantilla</h3><div className="ae-tag-list">{tags.map((tag) => <code key={tag}>{`{{${tag}}}`}</code>)}</div></section>
            <section className="ae-section"><details><summary>Variables disponibles</summary><div className="ae-tag-list">{tagCatalog.map((tag) => <code key={tag}>{`{{${tag}}}`}</code>)}</div></details></section>
          </>}
        </div>
      </aside>
      <section className="ae-workspace-column">
        <div className="ae-canvas-top"><span>{document ? `${document.width} × ${document.height} px` : 'Sin documento'} <span className="ae-top-divider">/</span> {preview ? 'Vista previa' : 'Lienzo de trabajo'}</span><button disabled={!document} className={preview ? 'is-active' : ''} onClick={() => setPreview(!preview)}>{preview ? 'Volver a editar' : 'Vista previa'}</button></div>
        {(error || notice) && <div className={`ae-notice ${error ? 'ae-notice-error' : ''}`} role={error ? 'alert' : 'status'}><span>{error || notice}</span><button aria-label="Cerrar aviso" onClick={() => { setError(''); setNotice('') }}>×</button></div>}
        <div className="ae-workspace" ref={workspaceRef}>
          {document ? <div className="ae-artboard-wrap"><div className="ae-artboard-caption">{name}</div><div className="ae-artboard"><EditorCanvas document={document} sampleData={configuredSampleData} selectedId={selectedId} onSelect={setSelectedId} onPatch={patchLayer} stageRef={stageRef} scale={scale} preview={preview} /></div></div>
            : <div className="ae-empty"><span className="ae-empty-symbol">{'{ }'}</span><h1>Una plantilla.<br />Muchas posibilidades.</h1><p>Importa tu JSON inicial para comenzar.</p><button className="ae-primary" onClick={() => setImportOpen(true)}>Cargar documento</button></div>}
        </div>
        <div className="ae-bottom"><div className="ae-tools" aria-label="Agregar capa">
          {([['text', 'T', 'Texto'], ['rect', '□', 'Rectángulo'], ['circle', '○', 'Círculo'], ['image', '▧', 'Imagen'], ['repeat', '☷', 'Listado']] as const).map(([type, icon, label]) => <button key={type} disabled={!document || preview} title={`Agregar ${label.toLowerCase()}`} onClick={() => addLayer(type)}><span>{icon}</span><small>{label}</small></button>)}
        </div><div className="ae-tools ae-history"><button title="Deshacer (Ctrl/⌘ Z)" disabled={!history.canUndo || preview} onClick={undo}>↶</button><button title="Rehacer (Ctrl/⌘ Shift Z)" disabled={!history.canRedo || preview} onClick={redo}>↷</button></div>
          <div className="ae-tools ae-zoom"><button aria-label="Alejar" onClick={() => setZoom(Math.max(0.02, scale / 1.2))}>−</button><span>{Math.round(scale * 100)}%</span><button aria-label="Acercar" onClick={() => setZoom(Math.min(3, scale * 1.2))}>+</button><button onClick={() => setZoom(null)}>Ajustar</button></div>
        </div>
        <footer className="ae-footer">Flechas: mover · Shift: 10 px · Ctrl/⌘ D: duplicar · Supr: eliminar<span>Borrador local de recuperación</span></footer>
      </section>
      <aside className="ae-sidebar ae-right"><div className="ae-panel-scroll">
        {preview ? <PreviewDataPanel data={configuredSampleData} onChange={setSampleData} fonts={fonts} searchFonts={searchFonts} hasInventory={hasInventory} inventoryLoading={Boolean(categoryId) && (inventoryCatalog.key !== inventoryKey || inventoryCatalog.loading)} inventoryError={inventoryCatalog.key === inventoryKey ? inventoryCatalog.error : ''} canLoadInventory={Boolean(categoryId)} onReloadInventory={() => setInventoryReload((value) => value + 1)} hasFooterTextureLayer={document ? hasFooterTextureLayer(document.layers) : false} onCreateFooterTexture={createFooterTexture} />
          : selected && document ? <LayerInspector key={selected.id} layer={selected} document={document} onPatch={(patch) => patchLayer(selected.id, patch)} onDelete={removeSelected} onDuplicate={duplicateSelected} onAlign={alignSelected} onImageUpload={(file) => void uploadImage(file)} />
          : <section className="ae-section ae-selection-empty"><span>↖</span><h2>{preview ? 'Vista previa' : 'Hazlo tuyo'}</h2><p>{preview ? 'Los metatags se resuelven con los datos de prueba. La plantilla original permanece intacta.' : 'Selecciona una capa en el lienzo o en el panel para editar sus propiedades.'}</p><div className="ae-shortcuts"><strong>Un editor para crear bases.</strong><p>Texto, imágenes, formas y listados. La cuenta del cliente podrá completar la marca y el inventario más adelante.</p></div></section>}
        {document && <section className="ae-section"><details><summary>Documento JSON</summary><p className="ae-hint">Edición completa del documento. Aplicar crea un paso en el historial.</p><JsonField label="Geometría y capas" value={document} onApply={(value) => { commit(parseTemplateDocument(value)); setSelectedId(null) }} /></details></section>}
      </div></aside>
    </div>
    {importOpen && <div className="ae-modal-backdrop"><section className="ae-modal" role="dialog" aria-modal="true" aria-labelledby="ae-import-title">
      <div className="ae-modal-heading"><div><span className="ae-kicker">PUNTO DE PARTIDA</span><h1 id="ae-import-title">Comienza con tu JSON</h1></div>{document && <button aria-label="Cerrar importación" onClick={() => setImportOpen(false)}>×</button>}</div>
      <p>Usa el formato de <code>home.html</code>: <code>{'{ width, height, layers }'}</code>, o importa una plantilla exportada. Los metatags se conservan editables.</p>
      <div className="ae-import-actions"><label className="ae-upload">Abrir archivo .json<input type="file" accept=".json,application/json" onChange={async (event) => {
        const file = event.target.files?.[0]; event.target.value = ''
        if (!file) return
        if (file.size > 10 * 1024 * 1024) { setImportError('Máximo 10 MB por JSON.'); return }
        try { setImportText(await file.text()); setImportError('') } catch (cause) { setImportError(messageOf(cause)) }
      }} /></label><button onClick={() => { setImportText(JSON.stringify({ ...exampleDocument, sampleData: exampleData }, null, 2)); setImportError('') }}>Usar JSON de ejemplo</button>{recovery && <button onClick={recoverDraft}>Recuperar borrador local</button>}</div>
      <label className="ae-field"><span>JSON inicial</span><textarea autoFocus spellCheck={false} className="ae-import-text" placeholder={'{\n  "width": 1080,\n  "height": 1920,\n  "layers": [...]\n}'} value={importText} onChange={(event) => setImportText(event.target.value)} /></label>
      {importError && <p role="alert" className="ae-error">{importError}</p>}
      <div className="ae-modal-footer"><span>Se admiten text, rect, circle, image, group y repeat.</span><button className="ae-primary" disabled={!importText.trim()} onClick={applyImport}>Crear desde JSON →</button></div>
      <details className="ae-open-existing"><summary>Abrir una plantilla guardada ({catalog.length})</summary>{catalogError && <p className="ae-error">{catalogError}</p>}<div className="ae-catalog">{catalog.map((template) => <button key={template.id} onClick={() => {
        try { if (confirmReplace()) openDocument({ ...template, document: parseTemplateDocument(template.document) }, { id: template.id, revision: template.revision }, fingerprint(template)) }
        catch (cause) { setImportError(messageOf(cause)) }
      }}>{template.name} · rev. {template.revision}</button>)}</div></details>
    </section></div>}
  </main>
}

function LayerTreeNode({ layer, selectedId, onSelect, onPatch, onReorder, onMove, siblingIds, canMoveUp, canMoveDown, preview, depth = 0, parentLocked = false, flowParent = false }: {
  layer: TemplateLayer
  selectedId: string | null
  onSelect: (id: string) => void
  onPatch: (id: string, patch: Partial<TemplateLayer>) => void
  onReorder: (id: string, delta: 1 | -1) => void
  onMove: (id: string, targetId: string, placement: 'above' | 'below') => void
  siblingIds: string[]
  canMoveUp: boolean
  canMoveDown: boolean
  preview: boolean
  depth?: number
  parentLocked?: boolean
  flowParent?: boolean
}) {
  const [expanded, setExpanded] = useState(true)
  const [dropPlacement, setDropPlacement] = useState<'above' | 'below' | null>(null)
  const movable = !preview && !parentLocked && !layer.locked && !(depth === 0 && layer.id === 'background')
  const children = layer.children ?? []
  const orderedChildren = layer.layout === 'flow' ? children : children.toReversed()
  const icon = layer.type === 'text' ? 'T' : layer.type === 'image' ? '▧' : ['repeat', 'list'].includes(layer.type) ? '☷' : layer.type === 'group' ? '◇' : layer.type === 'line' ? '╱' : '□'
  return <div className="ae-layer-tree-node">
    <div className={`ae-layer-row ${selectedId === layer.id ? 'is-active' : ''} ${dropPlacement ? `is-drop-${dropPlacement}` : ''}`} style={{ marginLeft: depth * 12 }}
      draggable={movable}
      onDragStart={(event) => {
        if (!movable) { event.preventDefault(); return }
        event.dataTransfer.setData('application/x-admin-editor-layer', layer.id)
        event.dataTransfer.effectAllowed = 'move'
        onSelect(layer.id)
      }}
      onDragOver={(event) => {
        if (preview || parentLocked || !selectedId || selectedId === layer.id || !siblingIds.includes(selectedId) || !event.dataTransfer.types.includes('application/x-admin-editor-layer')) return
        const placement = event.clientY < event.currentTarget.getBoundingClientRect().top + event.currentTarget.offsetHeight / 2 ? 'above' : 'below'
        if (depth === 0 && layer.id === 'background' && placement === 'below') return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setDropPlacement(placement)
      }}
      onDragLeave={(event) => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropPlacement(null) }}
      onDragEnd={() => setDropPlacement(null)}
      onDrop={(event) => {
        setDropPlacement(null)
        if (preview || parentLocked) return
        const source = event.dataTransfer.getData('application/x-admin-editor-layer')
        if (!source || !siblingIds.includes(source)) return
        event.preventDefault()
        const placement = event.clientY < event.currentTarget.getBoundingClientRect().top + event.currentTarget.offsetHeight / 2 ? 'above' : 'below'
        onMove(source, layer.id, flowParent ? placement === 'above' ? 'below' : 'above' : placement)
      }}>
      {children.length > 0
        ? <button className="ae-layer-expand" aria-label={expanded ? 'Colapsar capa' : 'Expandir capa'} onClick={() => setExpanded((value) => !value)}>{expanded ? '⌄' : '›'}</button>
        : <span className="ae-layer-expand-spacer" />}
      <button className="ae-layer-name" onClick={() => onSelect(layer.id)}><span>{icon}</span><span><strong>{layer.name ?? layer.id}</strong><small>{layer.type}{children.length > 0 ? ` · ${children.length} hijas` : ''}{layer.locked ? ' · bloqueada' : ''}</small></span></button>
      <div className="ae-layer-actions"><button title={layer.visible === false ? 'Mostrar capa' : 'Ocultar capa'} disabled={preview} onClick={() => onPatch(layer.id, { visible: layer.visible === false })}>{layer.visible === false ? '○' : '●'}</button><button title="Subir capa un nivel" aria-label={`Subir ${layer.name ?? layer.id}`} disabled={!movable || !canMoveUp} onClick={() => onReorder(layer.id, flowParent ? -1 : 1)}>↑</button><button title="Bajar capa un nivel" aria-label={`Bajar ${layer.name ?? layer.id}`} disabled={!movable || !canMoveDown} onClick={() => onReorder(layer.id, flowParent ? 1 : -1)}>↓</button></div>
    </div>
    {expanded && orderedChildren.map((child, index, siblings) => <LayerTreeNode key={child.id} layer={child} selectedId={selectedId} onSelect={onSelect} onPatch={onPatch} onReorder={onReorder} onMove={onMove} siblingIds={siblings.map((item) => item.id)} canMoveUp={index > 0} canMoveDown={index < siblings.length - 1} preview={preview} depth={depth + 1} parentLocked={parentLocked || layer.locked} flowParent={layer.layout === 'flow'} />)}
  </div>
}
