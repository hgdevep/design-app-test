import { useMemo, useRef, useState } from 'react'
import { ArrowLeft2, Export, Eye, Image, Maximize7, MoreH, Package, Palette, Qr, Settings2, Share, Text, X } from 'reicon-react'
import type { BusinessProfile } from '@/data/entities/BusinessProfile'
import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import type { TemplateData, TemplateDocument, TemplateInventoryItem } from '@/data/entities/DesignTemplate'
import { buildDesignArtwork, buildGoogleFontStylesheetUrl } from '@/helpers/designDocument'
import { resetDesignColors, resetDesignImage, resetDesignLogo, resetDesignTextColors, resetDesignTextScales, resetDesignTypography, updateDesignBranding } from '@/helpers/designBranding'
import { isRecord, templateValue } from '@/helpers/templateDocument'
import { applyCategoryInventory } from '@/helpers/templatePublication'
import { useBasicEditorDocument } from './useBasicEditorDocument'
import { BrandColorSheet } from './BrandColorSheet'
import { TextSettingsSheet } from './TextSettingsSheet'
import { getEditableDesignImages, ImageSettingsSheet } from './ImageSettingsSheet'
import { PositionSheet } from './PositionSheet'
import { InventorySheet } from './InventorySheet'
import { ShareSheet } from './ShareSheet'
import { SettingsSheet } from './SettingsSheet'
import { QrSheet } from './QrSheet'
import { EditorCanvas } from '@/ui/pages/AdminEditor/components/EditorCanvas'
import type Konva from 'konva'
import './BasicEditor.css'

type Props = {
  design: Design & { document: TemplateDocument }
  business: BusinessProfile
  products: Item[]
  inventoryItems: Item[]
  onSave: (document: TemplateDocument) => Promise<void>
  onSaveInventory: (items: Item[]) => Promise<void>
  onSavePaymentMethodsVisibility: (visible: boolean) => Promise<void>
  onBack: () => void
  onPreview: () => void
  onExport: () => void
}

export function BasicEditor({ design, business, products, inventoryItems, onSave, onSaveInventory, onSavePaymentMethodsVisibility, onBack, onPreview, onExport }: Props) {
  const editor = useBasicEditorDocument(design.document, onSave)
  const [panel, setPanel] = useState<'brand' | 'text' | 'images' | 'position' | 'inventory' | 'more' | 'share' | 'settings' | 'qr' | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [selectedPositionId, setSelectedPositionId] = useState<string | null>(null)
  const positionStageRef = useRef<Konva.Stage>(null)
  const businessColors = useMemo(() => [...business.visualIdentity.colors].sort((a, b) => a.order - b.order).map((color) => color.value), [business.visualIdentity.colors])
  const sampleBrand = isRecord(design.previewDocument?.sampleData?.brand) ? design.previewDocument.sampleData.brand : null
  const sampleBackground = sampleBrand && typeof sampleBrand.color0 === 'string' ? sampleBrand.color0 : null
  const backgroundLayer = editor.document.layers.find((layer) => layer.id === 'background' && layer.type === 'rect')
  const layerBackground = typeof backgroundLayer?.fill === 'string' ? backgroundLayer.fill : ''
  const templateBackground = /^#[\da-f]{6}$/i.test(layerBackground)
    ? layerBackground
    : /^#[\da-f]{6}$/i.test(editor.document.background.trim())
    ? editor.document.background
    : (/^#[\da-f]{6}$/i.test(sampleBackground ?? '') ? sampleBackground! : (businessColors[0] ?? '#111111'))
  const baseColors = [templateBackground, ...businessColors]
  const storedColors = editor.document.brandOverrides?.colors ?? []
  const storedPalette = storedColors.length === 4 ? storedColors.slice(1) : storedColors
  const storedBackground = editor.document.brandOverrides?.backgroundColor ?? (storedColors.length === 4 ? storedColors[0] : undefined)
  const colors = [
    storedBackground ?? baseColors[0] ?? '#111111',
    ...(storedPalette.length ? storedPalette : businessColors),
  ].slice(0, 4)
  const textFontIds = editor.document.brandOverrides?.typography ?? {}
  const textScales = editor.document.brandOverrides?.textScales ?? {}
  const defaultTextColors = getTextColorDefaults(editor.document, businessColors)
  const textColors = { ...defaultTextColors, ...editor.document.brandOverrides?.textColors }
  const editableImages = useMemo(() => getEditableDesignImages(editor.document.layers).map((image) => {
    const override = editor.document.brandOverrides?.imageOverrides?.[image.id]
    const binding = image.url.match(/\{\{\s*([^{}]+?)\s*\}\}/)?.[1]
    const resolved = binding ? templateValue(design.previewDocument?.sampleData ?? {}, binding) : undefined
    return { ...image, url: override?.url ?? (typeof resolved === 'string' ? resolved : image.url) }
  }), [editor.document, design.previewDocument])
  const logoUrl = editor.document.brandOverrides?.logoUrl !== undefined ? editor.document.brandOverrides.logoUrl : business.visualIdentity.logoUrl
  const logos = useMemo(() => business.resources.filter((resource) => resource.type === 'LOGO' && resource.status === 'ACTIVE').sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.order - b.order), [business.resources])
  const fontsUrl = buildGoogleFontStylesheetUrl(business.availableFonts)
  const artwork = useMemo(() => {
    const current = { ...design, document: editor.document }
    const options = {
      products, fonts: business.availableFonts, typography: business.visualIdentity.typography,
      colors: businessColors, businessName: business.name, logoUrl: business.visualIdentity.logoUrl,
      useBusinessBranding: true,
    }
    return {
      reference: buildDesignArtwork(current, { ...options, svgIdPrefix: 'basic-reference' }),
       mobile: buildDesignArtwork(current, { ...options, fontScale: 1.5, logoScale: 1.1, mobileResponsive: true, svgIdPrefix: 'basic-mobile' }),
    }
  }, [design, editor.document, products, business, businessColors])
  const positionDocument = useMemo(() => applyImageOverrides(editor.document), [editor.document])
  const positionSampleData = useMemo(() => {
    let data = structuredClone(design.previewDocument?.sampleData ?? {}) as TemplateData
    const currentBrand = isRecord(data.brand) ? data.brand : {}
    const logoUrl = editor.document.brandOverrides?.logoUrl !== undefined ? editor.document.brandOverrides.logoUrl : business.visualIdentity.logoUrl
    const palette = editor.document.brandOverrides?.colors ?? businessColors
    const brand: TemplateData = {
      ...currentBrand, name: business.name, logo: logoUrl ?? '', logoUrl: logoUrl ?? '',
      color0: palette[0] ?? '#111111', color1: palette[1] ?? '#FFFFFF', color2: palette[2] ?? '#FFFFFF',
      primaryColor: palette[0] ?? '#111111', secondaryColor: palette[1] ?? '#FFFFFF', textColor: palette[2] ?? '#111111',
    }
    for (const [role, id] of Object.entries(business.visualIdentity.typography)) {
      const font = business.availableFonts.find((entry) => entry.id === id)
      if (font) brand[`${role.replace('FontId', '')}Font`] = font.cssFamily
    }
    for (const [role, id] of Object.entries(editor.document.brandOverrides?.typography ?? {})) {
      const font = business.availableFonts.find((entry) => entry.id === id)
      if (font) brand[`${role}Font`] = font.cssFamily
    }
    const textColors = editor.document.brandOverrides?.textColors
    if (textColors?.title) brand.color1 = textColors.title
    if (textColors?.subtitle) brand.color0 = textColors.subtitle
    if (textColors?.body) { brand.color2 = textColors.body; brand.textColor = textColors.body }
    data.brand = brand
    if (products.length) {
      const items: TemplateInventoryItem[] = products.map((item, index) => ({
        id: item.id, designCategoryId: design.categoryId, type: item.tipo === 'SERVICE' ? 'SERVICIO' : 'PRODUCTO',
        category: item.categoria, name: item.name, price: item.price, currency: item.currency,
        characteristics: item.characteristics.map((entry) => entry.text), images: item.images.map((entry) => entry.url), order: index,
      }))
      data = applyCategoryInventory(data, items, design)
    }
    return data
  }, [business, businessColors, design, editor.document, products])
  const leave = async (action: () => void) => {
    setLeaving(true)
    try { await editor.flush(); action() }
    catch { setLeaving(false) }
  }
  const hasConfiguredInventory = design.hasInventory || design.previewDocument?.configuration.hasInventory === true
  const showInventory = hasConfiguredInventory && !design.uniqueProductService
  const isDigital = design.modality === 'DIGITAL' || design.modality === 'BOTH'
  return (
    <main className="be-root">
      {fontsUrl && <link rel="stylesheet" href={fontsUrl} />}
      <header className={`be-editor-chrome pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-3 ${controlsVisible ? '' : 'be-editor-chrome-hidden'}`}>
        <button type="button" disabled={leaving} onClick={() => void leave(onBack)} aria-label="Volver al diseño" className="pointer-events-auto rounded-xl border border-border bg-paper p-3 text-ink shadow-sm disabled:opacity-50"><ArrowLeft2 size={18} weight="Outline" /></button>
        {editor.error && <button type="button" onClick={() => void editor.retry().catch(() => undefined)} className="pointer-events-auto rounded-xl border border-border bg-paper px-3 py-2 text-xs font-semibold shadow-sm">Reintentar guardado</button>}
      </header>
      <section aria-label="Diseño editable" tabIndex={0} onClick={() => { if (panel !== 'position') setControlsVisible((visible) => !visible) }} className="be-canvas-scroll" style={{ backgroundColor: colors[0], paddingBottom: panel ? '50dvh' : undefined }}>
        {panel === 'position'
          ? <div className="be-konva-canvas"><EditorCanvas document={positionDocument} sampleData={positionSampleData} selectedId={selectedPositionId} onSelect={setSelectedPositionId} onPatch={(id, patch) => editor.change(updateLayer(editor.document, id, patch))} stageRef={positionStageRef} scale={Math.min(1, 390 / editor.document.width)} preview={false} resolveMedia /></div>
          : <><div className="be-artwork-reference" dangerouslySetInnerHTML={{ __html: artwork.reference }} /><div className="be-artwork-mobile" dangerouslySetInnerHTML={{ __html: artwork.mobile }} /></>}
      </section>
      {editor.error && <p className="be-error" role="alert">{editor.error}</p>}
      {panel === 'brand' && <BrandColorSheet logos={logos} logoUrl={logoUrl} logoScale={editor.document.brandOverrides?.logoScale ?? 1} colors={colors} onResetLogo={() => editor.change(resetDesignLogo(editor.document))} onResetColors={() => editor.change(resetDesignColors(editor.document, design.previewDocument?.templateDocument ?? design.document))} onLogoScale={(scale) => editor.change(updateDesignBranding(editor.document, { logoScale: scale }))} onClose={() => setPanel(null)}
        onLogo={(url) => editor.change(updateDesignBranding(editor.document, { logoUrl: url }))}
        onColor={(index, color) => editor.change(updateDesignBranding(editor.document, index === 0
          ? { backgroundColor: color }
          : { colors: colors.slice(1).map((value, position) => position === index - 1 ? color : value) }))} />}
      {panel === 'text' && <TextSettingsSheet
        fonts={business.availableFonts}
        fontIds={textFontIds}
        scales={textScales}
        colors={textColors}
        onFont={(role, id) => editor.change(updateDesignBranding(editor.document, { typography: { ...editor.document.brandOverrides?.typography, [role]: id } }))}
        onScale={(role, value) => editor.change(updateDesignBranding(editor.document, { textScales: { ...editor.document.brandOverrides?.textScales, [role]: value } }))}
        onColor={(role, value) => editor.change(updateDesignBranding(editor.document, { textColors: { ...editor.document.brandOverrides?.textColors, [role]: value } }))}
        onResetTypography={() => editor.change(resetDesignTypography(editor.document))}
        onResetScales={() => editor.change(resetDesignTextScales(editor.document))}
        onResetColors={() => editor.change(resetDesignTextColors(editor.document))}
        onClose={() => setPanel(null)}
      />}
      {panel === 'images' && <ImageSettingsSheet
        images={editableImages}
        overrides={editor.document.brandOverrides?.imageOverrides ?? {}}
        onImage={(layerId, url) => editor.change(updateDesignBranding(editor.document, { imageOverrides: { ...editor.document.brandOverrides?.imageOverrides, [layerId]: { url, scale: editor.document.brandOverrides?.imageOverrides?.[layerId]?.scale ?? 1 } } }))}
         onScale={(layerId, scale) => {
           const current = editor.document.brandOverrides?.imageOverrides?.[layerId]
           const source = editableImages.find((image) => image.id === layerId)
           if (current || source) editor.change(updateDesignBranding(editor.document, { imageOverrides: { ...editor.document.brandOverrides?.imageOverrides, [layerId]: { url: current?.url ?? source?.url ?? '', scale } } }))
         }}
        onReset={(layerId) => editor.change(resetDesignImage(editor.document, layerId))}
        onClose={() => setPanel(null)}
      />}
      {panel === 'position' && <PositionSheet onReset={() => editor.change(resetPositions(editor.document, design.previewDocument?.templateDocument ?? design.document))} onClose={() => { setSelectedPositionId(null); setPanel(null) }} />}
      {panel === 'inventory' && <InventorySheet design={design} items={inventoryItems} selectedItemIds={products.map((item) => item.id)} onSave={onSaveInventory} onBack={() => setPanel('more')} onClose={() => setPanel(null)} />}
      {panel === 'share' && isDigital && design.publicCode && <ShareSheet url={`${window.location.origin}/v/${design.publicCode}?shared=true`} onBack={() => setPanel('more')} onClose={() => setPanel(null)} />}
      {panel === 'qr' && isDigital && design.publicCode && <QrSheet url={`${window.location.origin}/v/${design.publicCode}?shared=true`} onBack={() => setPanel('more')} onClose={() => setPanel(null)} />}
      {panel === 'settings' && <SettingsSheet showPaymentMethods={design.showPaymentMethods === true} onPaymentMethods={(visible) => void onSavePaymentMethodsVisibility(visible)} onBack={() => setPanel('more')} onClose={() => setPanel(null)} />}
      {panel === 'more' && (
        <section role="dialog" aria-modal="false" aria-labelledby="basic-more-title" className="be-sheet be-more-sheet">
           <header className="flex items-center justify-between px-5 py-3"><h2 id="basic-more-title" className="font-display text-lg font-semibold">Más opciones</h2><button type="button" onClick={() => setPanel(null)} aria-label="Cerrar Más opciones" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button></header>
           <div className="divide-y divide-border px-5">
              {showInventory && <button type="button" onClick={() => setPanel('inventory')} className="be-more-option">Inventario <Package size={18} weight="Outline" /></button>}
              <button type="button" disabled={leaving} onClick={() => void leave(onExport)} className="be-more-option">Exportar <Export size={18} weight="Outline" /></button>
              <button type="button" disabled={leaving || !design.publicCode} onClick={() => void leave(onPreview)} className="be-more-option">Vista previa <Eye size={18} weight="Outline" /></button>
             {isDigital && <button type="button" disabled={leaving || !design.publicCode} onClick={() => setPanel('share')} className="be-more-option">Compartir <Share size={18} weight="Outline" /></button>}
             {isDigital && <button type="button" disabled={leaving || !design.publicCode} onClick={() => setPanel('qr')} className="be-more-option">QR <Qr size={18} weight="Outline" /></button>}
             <button type="button" onClick={() => setPanel('settings')} className="be-more-option">Configuración <Settings2 size={18} weight="Outline" /></button>
          </div>
        </section>
      )}
      <nav aria-label="Herramientas del editor básico" className={`be-toolbar be-editor-chrome ${controlsVisible ? '' : 'be-editor-chrome-hidden'}`} style={{ gridTemplateColumns: `repeat(${showInventory ? 5 : 4}, minmax(0, 1fr))` }}>
        <button type="button" disabled={leaving} aria-expanded={panel === 'brand'} aria-controls="basic-brand-sheet" onClick={() => setPanel(panel === 'brand' ? null : 'brand')} className={panel === 'brand' ? 'be-tool-active' : ''}><Palette size={22} weight="Outline" /><span>Marca y color</span></button>
         <button type="button" disabled={leaving} aria-expanded={panel === 'text'} aria-controls="basic-text-sheet" onClick={() => setPanel(panel === 'text' ? null : 'text')} className={panel === 'text' ? 'be-tool-active' : ''}><Text size={22} weight="Outline" /><span>Textos</span></button>
         <button type="button" disabled={leaving} aria-expanded={panel === 'images'} aria-controls="basic-image-sheet" onClick={() => setPanel(panel === 'images' ? null : 'images')} className={panel === 'images' ? 'be-tool-active' : ''}><Image size={22} weight="Outline" /><span>Imágenes</span></button>
         {showInventory && <button type="button" disabled={leaving} aria-expanded={panel === 'position'} aria-controls="basic-position-sheet" onClick={() => setPanel(panel === 'position' ? null : 'position')} className={panel === 'position' ? 'be-tool-active' : ''}><Maximize7 size={22} weight="Outline" /><span>Posición</span></button>}
        <button type="button" disabled={leaving} aria-expanded={panel === 'more'} onClick={() => setPanel(panel === 'more' ? null : 'more')} className={panel === 'more' ? 'be-tool-active' : ''}><MoreH size={22} weight="Outline" /><span>Más</span></button>
      </nav>
    </main>
  )
}

function updateLayer(document: TemplateDocument, id: string, patch: Partial<TemplateDocument['layers'][number]>): TemplateDocument {
  const update = (layers: TemplateDocument['layers']): TemplateDocument['layers'] => layers.map((layer) => layer.id === id
    ? { ...layer, ...patch }
    : layer.children ? { ...layer, children: update(layer.children) } : layer)
  return { ...document, layers: update(document.layers) }
}

function resetPositions(document: TemplateDocument, template: TemplateDocument): TemplateDocument {
  const originals = new Map<string, TemplateDocument['layers'][number]>()
  const collect = (layers: TemplateDocument['layers']) => layers.forEach((layer) => { originals.set(layer.id, layer); if (layer.children) collect(layer.children) })
  collect(template.layers)
  const restore = (layers: TemplateDocument['layers']): TemplateDocument['layers'] => layers.map((layer) => {
    const original = originals.get(layer.id)
    const restored = original ? { ...layer, x: original.x, y: original.y } : layer
    if (original) {
      for (const key of ['rotation', 'scaleX', 'scaleY'] as const) {
        if (original[key] === undefined) delete restored[key]
        else restored[key] = original[key]
      }
    }
    return restored.children ? { ...restored, children: restore(restored.children) } : restored
  })
  return { ...document, layers: restore(document.layers) }
}

function applyImageOverrides(document: TemplateDocument): TemplateDocument {
  const overrides = document.brandOverrides?.imageOverrides
  const logoScale = document.brandOverrides?.logoScale ?? 1
  const textScales = document.brandOverrides?.textScales ?? {}
  const update = (layers: TemplateDocument['layers']): TemplateDocument['layers'] => layers.map((layer) => {
    const override = overrides?.[layer.id]
    const isLogo = layer.type === 'image' && (layer.isLogo === true || /\{\{\s*brand\.(logo|logoUrl)\s*\}\}/.test(layer.src ?? ''))
    const role = layer.fontRole === 'title' || layer.fontRole === 'subtitle' || layer.fontRole === 'body'
      ? layer.fontRole
      : layer.fontFamily?.match(/\{\{\s*brand\.(title|subtitle|body)Font\s*\}\}/)?.[1] as 'title' | 'subtitle' | 'body' | undefined
    const textScale = layer.type === 'text' && role ? textScales[role] ?? 1 : 1
    const updated = override && layer.type === 'image' ? { ...layer, src: override.url } : layer
    const imageScale = override?.scale ?? 1
    const scaled = isLogo || override ? { ...updated, scaleX: (updated.scaleX ?? 1) * (isLogo ? logoScale : imageScale), scaleY: (updated.scaleY ?? 1) * (isLogo ? logoScale : imageScale) } : updated
    const textScaled = textScale !== 1 && scaled.type === 'text' ? { ...scaled, fontSize: (scaled.fontSize ?? 32) * textScale } : scaled
    return textScaled.children ? { ...textScaled, children: update(textScaled.children) } : textScaled
  })
  return { ...document, layers: update(document.layers) }
}

function getTextColorDefaults(document: TemplateDocument, businessColors: string[]): Record<'title' | 'subtitle' | 'body' | 'price', string> {
  const result = {
    title: businessColors[0] ?? '#111111',
    subtitle: businessColors[1] ?? '#111111',
    body: businessColors[2] ?? '#111111',
    price: businessColors[0] ?? '#111111',
  }
  const mappedRoles = new Set<'title' | 'subtitle' | 'body' | 'price'>()
  const visit = (layers: TemplateDocument['layers']) => {
    for (const layer of layers) {
      const isPrice = /\b(price|precio|cost|valor)\b/.test(`${layer.id} ${layer.name ?? ''}`.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
      const role = isPrice ? 'price' : layer.fontRole === 'title' || layer.fontRole === 'subtitle' || layer.fontRole === 'body'
        ? layer.fontRole
        : layer.fontFamily?.match(/\{\{\s*brand\.(title|subtitle|body)Font\s*\}\}/)?.[1] as 'title' | 'subtitle' | 'body' | undefined
      const token = typeof layer.fill === 'string' ? layer.fill.match(/\{\{\s*brand\.(color[012]|primaryColor|secondaryColor|textColor)\s*\}\}/)?.[1] : undefined
      if (role && token && !mappedRoles.has(role)) {
        const index = token === 'color0' || token === 'primaryColor' ? 0 : token === 'color1' || token === 'secondaryColor' ? 1 : 2
        result[role] = businessColors[index] ?? result[role]
        mappedRoles.add(role)
      }
      if (layer.children) visit(layer.children)
    }
  }
  visit(document.layers)
  return result
}
