import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft2, Export, Eye, Image, Maximize7, MoreH, Package, Palette, Qr, Settings2, Share, Text, X } from 'reicon-react'
import type { BusinessProfile } from '@/data/entities/BusinessProfile'
import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import type { TemplateDocument, TemplateImageOverride } from '@/data/entities/DesignTemplate'
import type { BusinessFont } from '@/data/entities/BusinessFont'
import type { LoadFontPage } from '@/ui/components/FontSelectionSheet'
import { buildDesignArtwork, buildGoogleFontStylesheetUrl, mobileDesignArtworkOptions } from '@/helpers/designDocument'
import { resetDesignColors, resetDesignImage, resetDesignLogo, resetDesignTextColors, resetDesignTextLineHeights, resetDesignTextScales, resetDesignTypography, updateDesignBranding } from '@/helpers/designBranding'
import { changeDesignTextFont, changeDesignTextVariant, getDesignTextFont, getDesignTextLineHeights, hasDesignPriceBindings, mergeDesignFonts } from '@/helpers/designText'
import { isRecord } from '@/helpers/templateDocument'
import { designBackgroundColor } from '@/helpers/designBackground'
import { contrastTextColor } from '@/helpers/imageTone'
import { getEditableDesignImages, isSvgImage } from '@/helpers/designImages'
import { getEditableDesignTexts, updateDesignTextValue } from '@/helpers/designTextContent'
import { useBasicEditorDocument } from './useBasicEditorDocument'
import { useExchangeRate } from '@/ui/hooks/useExchangeRate'
import { BrandColorSheet } from './BrandColorSheet'
import { TextSettingsSheet } from './TextSettingsSheet'
import { ImageSettingsSheet } from './ImageSettingsSheet'
import { PositionSheet } from './PositionSheet'
import { PositionArtwork } from './PositionArtwork'
import { InventorySheet } from './InventorySheet'
import { ShareSheet } from './ShareSheet'
import { SettingsSheet, type LoadDesignSettings } from './SettingsSheet'
import { QrSheet } from './QrSheet'
import { QrTargetSheet, type LoadQrTargets } from './QrTargetSheet'
import { hasDesignQrCode, publicDesignUrl } from '@/helpers/designQrCode'
import { withPublicDesignSource } from '@/helpers/publicDesignSource'
import { usesReferenceArtwork } from '@/helpers/designArtworkMode'
import { getInventoryListLayout } from '@/helpers/designInventoryOrder'
import './BasicEditor.css'

type Props = {
  design: Design & { document: TemplateDocument }
  business: BusinessProfile
  products: Item[]
  inventoryItems: Item[]
  loadFonts?: LoadFontPage
  onSave: (document: TemplateDocument, fonts?: BusinessFont[]) => Promise<void>
  onSaveInventory: (items: Item[]) => Promise<void>
  onSavePaymentMethodsVisibility: (visible: boolean) => Promise<void>
  onSaveOrderRequests: (enabled: boolean) => Promise<void>
  onBack: () => void
   onPreview?: () => void
  onExport: () => void
  loadQrTargets?: LoadQrTargets
  onSaveQrTarget?: (id: string, externalUrl?: string) => Promise<void>
  onLoadQrUrl?: () => Promise<string>
  loadSettings?: LoadDesignSettings
  loadQrTargetDesign?: (id: string) => Promise<Design | null>
}

export function BasicEditor({ design, business, products, inventoryItems, loadFonts, onSave, onSaveInventory, onSavePaymentMethodsVisibility, onSaveOrderRequests, onBack, onPreview, onExport, loadQrTargets, onSaveQrTarget, onLoadQrUrl, loadSettings, loadQrTargetDesign }: Props) {
  const exchangeRate = useExchangeRate()
  const [panel, setPanel] = useState<'brand' | 'text' | 'images' | 'position' | 'inventory' | 'more' | 'share' | 'settings' | 'qr' | 'qrTarget' | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [controlsVisible, setControlsVisible] = useState(true)
  const [selectedPositionId, setSelectedPositionId] = useState<string | null>(null)
  const [chosenFonts, setChosenFonts] = useState<BusinessFont[]>([])
  const [inventoryPreview, setInventoryPreview] = useState<Item[] | null>(null)
  const [inventoryBusy, setInventoryBusy] = useState(false)
  const currentProducts = inventoryPreview ?? products
  const locked = leaving || inventoryBusy
  // The catalog can still be loading/capped; never drop already selected rows on save.
  const availableInventoryItems = useMemo(() => [...new Map([...products, ...inventoryItems].map((item) => [item.id, item])).values()], [products, inventoryItems])
  const fonts = useMemo(() => mergeDesignFonts(business.availableFonts, design.fonts ?? [], chosenFonts), [business.availableFonts, design.fonts, chosenFonts])
  const editor = useBasicEditorDocument(design.document, (document) => onSave(document, fonts))
  const businessColors = useMemo(() => [...business.visualIdentity.colors].sort((a, b) => a.order - b.order).map((color) => color.value), [business.visualIdentity.colors])
  const sampleBrand = isRecord(design.previewDocument?.sampleData?.brand) ? design.previewDocument.sampleData.brand : null
  const templateBackground = designBackgroundColor({ ...design, document: editor.document }, businessColors)
  const baseColors = [templateBackground, ...businessColors]
  const storedColors = editor.document.brandOverrides?.colors ?? []
  const storedPalette = storedColors.length === 4 ? storedColors.slice(1) : storedColors
  const storedBackground = editor.document.brandOverrides?.backgroundColor ?? (storedColors.length === 4 ? storedColors[0] : undefined)
  const colors = [
    storedBackground ?? baseColors[0] ?? '#111111',
    ...(storedPalette.length ? storedPalette : businessColors),
  ].slice(0, 4)
  const textFontIds = {
    title: getDesignTextFont(editor.document, fonts, business.visualIdentity.typography, 'title')?.id,
    subtitle: getDesignTextFont(editor.document, fonts, business.visualIdentity.typography, 'subtitle')?.id,
    body: getDesignTextFont(editor.document, fonts, business.visualIdentity.typography, 'body')?.id,
  }
  const textScales = editor.document.brandOverrides?.textScales ?? {}
  const defaultTextColors = getTextColorDefaults(editor.document, businessColors)
  const textColors = { ...defaultTextColors, ...editor.document.brandOverrides?.textColors }
  const imagePalette = storedPalette.length ? storedPalette : businessColors
  const editableImages = getEditableDesignImages(editor.document, {
    ...design.previewDocument?.sampleData,
    brand: {
      ...sampleBrand, ...Object.fromEntries(imagePalette.map((color, index) => [`color${index}`, color])),
      color0: imagePalette[0] ?? '#111111',
      color1: imagePalette[1] ?? (imagePalette.length ? '#111111' : '#FFFFFF'),
      color2: imagePalette[2] ?? (imagePalette.length ? contrastTextColor(imagePalette[1] ?? '#111111') : '#FFFFFF'),
      primaryColor: imagePalette[0] ?? '#111111', secondaryColor: imagePalette[1] ?? (imagePalette.length ? '#111111' : '#FFFFFF'),
      textColor: imagePalette[2] ?? (imagePalette.length ? contrastTextColor(imagePalette[1] ?? '#111111') : '#111111'),
    },
  })
  const changeImage = (layerId: string, patch: TemplateImageOverride) => {
    const image = editableImages.find((entry) => entry.id === layerId)
    if (!image || (patch.url !== undefined && !image.replaceable) || (patch.tint !== undefined && !image.isSvg)) return
    const override = { ...editor.document.brandOverrides?.imageOverrides?.[layerId], ...patch }
    if (patch.url !== undefined && !isSvgImage(patch.url)) delete override.tint
    editor.change(updateDesignBranding(editor.document, {
      imageOverrides: { ...editor.document.brandOverrides?.imageOverrides, [layerId]: override },
    }))
  }
  const logoUrl = editor.document.brandOverrides?.logoUrl !== undefined ? editor.document.brandOverrides.logoUrl : business.visualIdentity.logoUrl
  const logos = useMemo(() => business.resources.filter((resource) => resource.type === 'LOGO' && resource.status === 'ACTIVE').sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.order - b.order), [business.resources])
  const fontsUrl = buildGoogleFontStylesheetUrl(fonts)
  const artwork = useMemo(() => {
    const current = { ...design, document: editor.document, hasInventory: inventoryPreview !== null ? currentProducts.length > 0 : design.hasInventory }
    const options = {
      products: currentProducts, exchangeRate, fonts, typography: business.visualIdentity.typography,
      colors: businessColors, businessName: business.name, logoUrl: business.visualIdentity.logoUrl,
      useBusinessBranding: true,
      fitInventoryToContainer: true,
      includeLayerMetadata: true,
    }
    return {
      reference: buildDesignArtwork(current, { ...options, svgIdPrefix: 'basic-reference' }),
      mobile: buildDesignArtwork(current, { ...options, ...(usesReferenceArtwork(design) ? {} : mobileDesignArtworkOptions), svgIdPrefix: 'basic-mobile' }),
    }
  }, [design, editor.document, currentProducts, inventoryPreview, exchangeRate, business, businessColors, fonts])
  const leave = async (action: () => void) => {
    setLeaving(true)
    try { await editor.flush(); action() }
    catch { setLeaving(false) }
  }
  const showInventory = getInventoryListLayout({ ...design, document: editor.document }).hasList
  const isDigital = design.modality === 'DIGITAL' || design.modality === 'BOTH'
  const publicUrl = publicDesignUrl(design.publicCode, business.slug)
  const preview = async () => {
    if (!publicUrl) {
      setPreviewError('No se pudo generar el enlace. Comprueba el slug del negocio y VITE_LIVE_PUBLIC_APP_URL.')
      return
    }
    // Reserve the tab during the gesture, before awaiting the save (popup blockers).
    const tab = window.open('about:blank', '_blank')
    if (!tab) {
      setPreviewError('Permite abrir pestañas emergentes para ver el diseño.')
      return
    }
    tab.opener = null
    setLeaving(true)
    setPreviewError(null)
    try {
      await editor.flush(false)
      tab.location.replace(publicUrl)
      onPreview?.()
    } catch {
      tab.close()
    } finally {
      setLeaving(false)
    }
  }
  const flatArtwork = Boolean((design.publishedTemplateExportConfiguration ?? design.previewDocument?.configuration?.exportConfiguration)?.print?.flatArtwork)
  const canvasBackground = flatArtwork ? 'var(--color-neutral)' : colors[0]
  useEffect(() => {
    const previous = document.body.style.backgroundColor
    document.body.style.backgroundColor = canvasBackground
    return () => { document.body.style.backgroundColor = previous }
  }, [canvasBackground])
  return (
    <main className={`be-root${flatArtwork ? ' be-flat-artwork' : ''}`} style={{ backgroundColor: canvasBackground }}>
      {fontsUrl && <link rel="stylesheet" href={fontsUrl} />}
      <header className={`be-editor-chrome pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-3 ${controlsVisible ? '' : 'be-editor-chrome-hidden'}`}>
        <button type="button" disabled={locked} onClick={() => void leave(onBack)} aria-label="Volver al diseño" className="pointer-events-auto rounded-xl border border-border bg-paper p-3 text-ink shadow-sm disabled:opacity-50"><ArrowLeft2 size={18} weight="Outline" /></button>
        {editor.error && <button type="button" onClick={() => void editor.retry().catch(() => undefined)} className="pointer-events-auto rounded-xl border border-border bg-paper px-3 py-2 text-xs font-semibold shadow-sm">Reintentar guardado</button>}
      </header>
      <section aria-label="Diseño editable" tabIndex={0} onClick={(event) => {
        if (event.target instanceof Element && event.target.closest('[data-qr-code], [data-qr-placeholder]') && loadQrTargets && onSaveQrTarget && panel !== 'position') {
          setPanel('qrTarget'); setControlsVisible(true); return
        }
        if (panel !== 'position') setControlsVisible((visible) => !visible)
      }} className="be-canvas-scroll" style={{ backgroundColor: canvasBackground, paddingBottom: panel ? '50dvh' : undefined }}>
        <PositionArtwork document={editor.document} artwork={artwork} active={panel === 'position'} selectedId={selectedPositionId} onSelect={setSelectedPositionId} onPatch={(id, patch) => editor.change(updateLayer(editor.document, id, patch))} />
      </section>
      {editor.error && <p className="be-error" role="alert">{editor.error}</p>}
      {previewError && <p className="be-error" role="alert">{previewError}</p>}
      {panel === 'brand' && <BrandColorSheet logos={logos} logoUrl={logoUrl} logoScale={editor.document.brandOverrides?.logoScale ?? 1} colors={colors} onResetLogo={() => editor.change(resetDesignLogo(editor.document))} onResetColors={() => editor.change(resetDesignColors(editor.document, design.previewDocument?.templateDocument ?? design.document))} onLogoScale={(scale) => editor.change(updateDesignBranding(editor.document, { logoScale: scale }))} onClose={() => setPanel(null)}
        onLogo={(url) => editor.change(updateDesignBranding(editor.document, { logoUrl: url }))}
        onColor={(index, color) => editor.change(updateDesignBranding(editor.document, index === 0
          ? { backgroundColor: color }
          : { colors: colors.slice(1).map((value, position) => position === index - 1 ? color : value) }))} />}
      {panel === 'text' && <TextSettingsSheet
        texts={getEditableDesignTexts(editor.document, design.previewDocument?.sampleData)}
        onText={(path, value) => editor.change(updateDesignTextValue(editor.document, path, value))}
        fonts={fonts}
        loadFonts={loadFonts}
        fontIds={textFontIds}
        scales={textScales}
        weights={editor.document.brandOverrides?.textWeights ?? {}}
        variantIds={editor.document.brandOverrides?.textVariants ?? {}}
        lineHeights={getDesignTextLineHeights(editor.document)}
        colors={textColors}
        hasPriceBindings={hasDesignPriceBindings(editor.document)}
        onFont={(role, font) => {
          if (font) setChosenFonts((current) => mergeDesignFonts(current, [font]))
          editor.change(changeDesignTextFont(editor.document, role, font))
        }}
        onScale={(role, value) => editor.change(updateDesignBranding(editor.document, { textScales: { ...editor.document.brandOverrides?.textScales, [role]: value } }))}
        onVariant={(role, id) => editor.change(changeDesignTextVariant(editor.document, role, getDesignTextFont(editor.document, fonts, business.visualIdentity.typography, role), id))}
        onLineHeight={(role, value) => editor.change(updateDesignBranding(editor.document, { textLineHeights: { ...editor.document.brandOverrides?.textLineHeights, [role]: value } }))}
        onColor={(role, value) => editor.change(updateDesignBranding(editor.document, { textColors: { ...editor.document.brandOverrides?.textColors, [role]: value } }))}
        onResetTypography={() => editor.change(resetDesignTypography(editor.document))}
        onResetScales={() => editor.change(resetDesignTextScales(editor.document))}
        onResetLineHeights={() => editor.change(resetDesignTextLineHeights(editor.document))}
        onResetColors={() => editor.change(resetDesignTextColors(editor.document))}
        onClose={() => setPanel(null)}
      />}
      {panel === 'images' && <ImageSettingsSheet
        images={editableImages}
        overrides={editor.document.brandOverrides?.imageOverrides ?? {}}
        onImage={(layerId, url) => changeImage(layerId, { url })}
        onScale={(layerId, scale) => changeImage(layerId, { scale })}
        onTint={(layerId, tint) => changeImage(layerId, { tint })}
        onReset={(layerId) => editor.change(resetDesignImage(editor.document, layerId))}
        onClose={() => setPanel(null)}
      />}
      {panel === 'position' && <PositionSheet onReset={() => editor.change(resetPositions(editor.document, design.previewDocument?.templateDocument ?? design.document))} onClose={() => { setSelectedPositionId(null); setPanel(null) }} />}
      {panel === 'inventory' && showInventory && <InventorySheet design={{ ...design, document: editor.document }} items={availableInventoryItems} selectedItemIds={currentProducts.map((item) => item.id)} onSave={onSaveInventory} onPreview={setInventoryPreview} onBusyChange={setInventoryBusy} onBack={() => setPanel('more')} onClose={() => setPanel(null)} />}
      {panel === 'share' && isDigital && publicUrl && <ShareSheet url={withPublicDesignSource(publicUrl, 'app')} onBack={() => setPanel('more')} onClose={() => setPanel(null)} />}
      {panel === 'qr' && isDigital && onLoadQrUrl && <QrSheet loadUrl={onLoadQrUrl} onBack={() => setPanel('more')} onClose={() => setPanel(null)} />}
      {panel === 'qrTarget' && loadQrTargets && onSaveQrTarget && <QrTargetSheet binding={design.qrCode ?? null} loadTargets={loadQrTargets} loadDesign={loadQrTargetDesign} business={business} onBack={() => setPanel('more')}
        onSave={async (id, externalUrl) => { await editor.flush(false); await onSaveQrTarget(id, externalUrl) }} onClose={() => setPanel(null)} />}
      {panel === 'settings' && <SettingsSheet categoryId={design.categoryId} loadSettings={loadSettings} showPaymentMethods={design.showPaymentMethods === true} allowOrderRequests={design.allowOrderRequests === true} showExchangeRate={editor.document.showExchangeRate !== false} onExchangeRate={(visible) => editor.change({ ...editor.document, showExchangeRate: visible })} onPaymentMethods={onSavePaymentMethodsVisibility} onOrderRequests={onSaveOrderRequests} onBack={() => setPanel('more')} onClose={() => setPanel(null)} />}
      {panel === 'more' && (
        <section role="dialog" aria-modal="false" aria-labelledby="basic-more-title" className="be-sheet be-more-sheet">
           <header className="flex items-center justify-between px-5 py-3"><h2 id="basic-more-title" className="font-display text-lg font-semibold">Más opciones</h2><button type="button" onClick={() => setPanel(null)} aria-label="Cerrar Más opciones" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button></header>
           <div className="divide-y divide-border px-5">
              {showInventory && <button type="button" onClick={() => setPanel('inventory')} className="be-more-option">Inventario <Package size={18} weight="Outline" /></button>}
              <button type="button" disabled={leaving} onClick={() => void leave(onExport)} className="be-more-option">Exportar <Export size={18} weight="Outline" /></button>
              {hasDesignQrCode(editor.document) && loadQrTargets && onSaveQrTarget && <button type="button" onClick={() => setPanel('qrTarget')} className="be-more-option">Vinculación QR <Qr size={18} weight="Outline" /></button>}
               {isDigital && <button type="button" disabled={leaving || !design.publicCode} onClick={() => void preview()} className="be-more-option">Vista previa <Eye size={18} weight="Outline" /></button>}
              {isDigital && <button type="button" disabled={leaving || !publicUrl} onClick={() => setPanel('share')} className="be-more-option">Compartir <Share size={18} weight="Outline" /></button>}
               {isDigital && <button type="button" disabled={leaving || !publicUrl || !onLoadQrUrl} onClick={() => setPanel('qr')} className="be-more-option">QR <Qr size={18} weight="Outline" /></button>}
             <button type="button" onClick={() => setPanel('settings')} className="be-more-option">Configuración <Settings2 size={18} weight="Outline" /></button>
          </div>
        </section>
      )}
       <nav aria-label="Herramientas del editor básico" className={`be-toolbar be-editor-chrome ${controlsVisible ? '' : 'be-editor-chrome-hidden'}`} style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
        <button type="button" disabled={locked} aria-expanded={panel === 'brand'} aria-controls="basic-brand-sheet" onClick={() => setPanel(panel === 'brand' ? null : 'brand')} className={panel === 'brand' ? 'be-tool-active' : ''}><Palette size={22} weight="Outline" /><span>Marca y color</span></button>
         <button type="button" disabled={locked} aria-expanded={panel === 'text'} aria-controls="basic-text-sheet" onClick={() => setPanel(panel === 'text' ? null : 'text')} className={panel === 'text' ? 'be-tool-active' : ''}><Text size={22} weight="Outline" /><span>Textos</span></button>
         <button type="button" disabled={locked} aria-expanded={panel === 'images'} aria-controls="basic-image-sheet" onClick={() => setPanel(panel === 'images' ? null : 'images')} className={panel === 'images' ? 'be-tool-active' : ''}><Image size={22} weight="Outline" /><span>Imágenes</span></button>
          <button type="button" disabled={locked} aria-expanded={panel === 'position'} aria-controls="basic-position-sheet" onClick={() => setPanel(panel === 'position' ? null : 'position')} className={panel === 'position' ? 'be-tool-active' : ''}><Maximize7 size={22} weight="Outline" /><span>Posición</span></button>
        <button type="button" disabled={locked} aria-expanded={panel === 'more'} onClick={() => setPanel(panel === 'more' ? null : 'more')} className={panel === 'more' ? 'be-tool-active' : ''}><MoreH size={22} weight="Outline" /><span>Más</span></button>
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
      for (const key of ['rotation', 'scaleX', 'scaleY', 'positionOffsetX', 'positionOffsetY'] as const) {
        if (original[key] === undefined) delete restored[key]
        else restored[key] = original[key]
      }
    }
    return restored.children ? { ...restored, children: restore(restored.children) } : restored
  })
  return { ...document, layers: restore(document.layers) }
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
