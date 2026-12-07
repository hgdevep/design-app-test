import { useMemo, useState } from 'react'
import html2canvas from 'html2canvas'
import { ArrowLeft2, ArrowRight, CheckCircle, CloseCircle, Copy, DocumentText, Download, Element, Image as ImageIcon, Printer, RecordCircle, RecordSquare, RowVertical, Shapes } from 'reicon-react'
import type { Design } from '@/data/entities/Design'
import type { DesignExportConfiguration, DesignExportOption, ImageExportFormat, LabelExportConfiguration, LabelSheetTemplateId, MenuExportConfiguration, MenuOrientation, SocialExportConfiguration, SocialProfileId } from '@/data/entities/DesignExport'
import type { Item } from '@/data/entities/Item'
import type { BusinessFont, BusinessTypography } from '@/data/entities/BusinessFont'
import { buildDesignDocument } from '@/helpers/designDocument'
import { formatMillimeters, formatPixels, getDesignExportOptions, getLabelGrid, getLabelSheetTemplate, getMenuPaperFormat, LABEL_SHEET_TEMPLATES, loadDesignExportConfiguration, MENU_PAPER_FORMATS, saveDesignExportConfiguration, SOCIAL_PROFILES } from '@/helpers/designExport'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import whatsappLogo from '@/assets/social/whatsapp.svg'
import instagramLogo from '@/assets/social/instagram.svg'
import facebookLogo from '@/assets/social/facebook.svg'
import tiktokLogo from '@/assets/social/tiktok.svg'

type DesignExportPageProps = {
  design: Design
  products: Item[]
  fonts: BusinessFont[]
  typography: BusinessTypography
  onBack: () => void
  onViewPreview: (configuration: DesignExportConfiguration) => void
  onExportComplete: (configuration: DesignExportConfiguration) => void
}

export function DesignExportPage({ design, products, fonts, typography, onBack, onViewPreview, onExportComplete }: DesignExportPageProps) {
  const options = useMemo(() => getDesignExportOptions(design), [design])
  const storedConfiguration = loadDesignExportConfiguration(design.id)
  const storedOption = options.find((option) => option.target === storedConfiguration?.target && option.composition === storedConfiguration?.composition)
  const [step, setStep] = useState<1 | 2 | 3>(() => new URLSearchParams(window.location.search).get('step') === '2' ? 2 : 1)
  const [selectedOptionId, setSelectedOptionId] = useState(storedOption?.id ?? options[0]?.id ?? '')
  const [configuration, setConfiguration] = useState<DesignExportConfiguration>(() => storedConfiguration ?? createInitialConfiguration(design, options[0]))
  const [isPreparingPdf, setIsPreparingPdf] = useState(false)
  const [transitionDirection, setTransitionDirection] = useState<'forward' | 'backward'>('forward')
  const isConfigurationValid = validateExportConfiguration(configuration)
  const selectedOption = options.find((option) => option.id === selectedOptionId) ?? options[0]
  const isMenu = design.categorySlug === 'menus'
  const isLabel = design.categorySlug === 'etiquetas'

  const selectOption = (option: DesignExportOption) => {
    setTransitionDirection('forward')
    setSelectedOptionId(option.id)
    setConfiguration((current) => createConfigurationForOption(design, option, current))
    setStep(2)
  }

  const updateConfiguration = (next: DesignExportConfiguration) => {
    setConfiguration(next)
  }

  const downloadPdf = async () => {
    if (!isConfigurationValid) return
    setIsPreparingPdf(true)
    if (configuration.target === 'IMAGE' || configuration.target === 'SOCIAL') {
      await downloadImage(design, products, configuration)
    } else {
      const opened = await openPdfPrintWindow(design, products, fonts, typography, configuration)
      if (!opened) {
        setIsPreparingPdf(false)
        return
      }
    }
    setIsPreparingPdf(false)
    saveDesignExportConfiguration(design.id, configuration)
    onExportComplete(configuration)
  }

  const goBack = () => {
    if (step === 1) {
      onBack()
      return
    }
    setTransitionDirection('backward')
    setStep(step === 3 ? 2 : 1)
  }

  const goForward = () => {
    setTransitionDirection('forward')
    setStep(3)
  }

  return (
    <main className="min-h-screen bg-paper px-4 pb-32 pt-5 text-ink sm:px-8 sm:py-8">
      <div className="screen-transition-forward mx-auto max-w-5xl">
        <header className="flex items-center gap-4">
          <button type="button" onClick={goBack} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 transition hover:bg-ink/5">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm text-muted">{design.categoryName}</p>
            <h1 className="truncate text-2xl font-bold tracking-[-0.04em] sm:text-3xl">Exportar diseño</h1>
          </div>
        </header>

        <div key={step} className={transitionDirection === 'forward' ? 'screen-transition-forward' : 'screen-transition-backward'}>
        <section className="mt-8">
          <p className="text-sm font-semibold text-creative-purple">{step === 1 ? 'Una salida para cada uso' : step === 2 ? 'Configura tu salida' : 'Revisa antes de continuar'}</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em] sm:text-4xl">{step === 1 ? '¿Cómo quieres usarlo?' : step === 2 ? selectedOption?.title : 'Vista previa'}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{step === 1 ? 'Elige una opción para continuar.' : step === 2 ? 'Ajusta las medidas y preferencias de esta exportación.' : 'Confirma el tamaño y la composición antes de preparar el archivo.'}</p>
        </section>

        {step === 1 && (
          <div className="mt-8 grid gap-3">
            {options.map((option) => <ExportOptionCard key={option.id} option={option} selected={false} onSelect={() => selectOption(option)} />)}
          </div>
        )}

        {step === 2 && (
          <div className="mt-8">
            {isMenu && selectedOption?.target !== 'SOCIAL' && <MenuConfiguration configuration={configuration as MenuExportConfiguration} onChange={updateConfiguration} />}
            {isLabel && <LabelConfiguration configuration={configuration as LabelExportConfiguration} onChange={updateConfiguration} />}
            {selectedOption?.target === 'SOCIAL' && <SocialConfiguration configuration={configuration as SocialExportConfiguration} onChange={updateConfiguration} />}
            {!isMenu && !isLabel && selectedOption?.target !== 'SOCIAL' && <BasicConfiguration configuration={configuration as MenuExportConfiguration} onChange={updateConfiguration} />}
          </div>
        )}

        {step === 3 && <ExportSummary configuration={configuration} />}

        </div>
      </div>

      {step > 1 && <div className="fixed inset-x-0 bottom-0 z-20 bg-paper p-0 shadow-[0_-4px_16px_rgba(17,17,17,0.08)]" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
        <div className="mx-auto max-w-5xl">
          <div className="flex items-stretch">
            <button type="button" disabled={!isConfigurationValid} onClick={() => step === 2 ? goForward() : downloadPdf()} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-2 bg-ink px-5 text-sm font-bold text-paper transition hover:bg-ink/85 focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-40">
              {step === 2 ? 'Continuar' : <><span className="flex h-6 w-6 items-center justify-center rounded-full bg-acid-green text-ink"><Download size={16} weight="Filled" aria-hidden /></span>{configuration.target === 'PRINT_PDF' ? 'Descargar PDF' : 'Descargar imagen'}</>}
            </button>
            {step === 2 && <button type="button" disabled={!isConfigurationValid} onClick={() => onViewPreview(configuration)} className="no-focus-ring flex h-14 w-24 shrink-0 items-center justify-center gap-1.5 border-l border-border bg-paper px-3 text-sm font-medium text-ink underline underline-offset-4 transition hover:bg-neutral focus:outline-none focus:ring-2 focus:ring-creative-purple focus:ring-inset disabled:cursor-not-allowed disabled:opacity-40">Ver <ArrowRight size={16} weight="Outline" aria-hidden /></button>}
          </div>
        </div>
      </div>}
      {isPreparingPdf && <LoadingBackdrop label={configuration.target === 'PRINT_PDF' ? 'Preparando PDF' : 'Preparando imagen'} />}
    </main>
  )
}

function ExportSummary({ configuration }: { configuration: DesignExportConfiguration }) {
  const items: Array<{ label: string; value: string }> = []

  if ('templateId' in configuration) {
    const isRepeated = configuration.composition !== 'SINGLE_PAGE'
    const grid = isRepeated ? getLabelGrid(configuration) : null
    items.push(
      { label: 'Salida', value: isRepeated ? 'Repetible' : 'Único' },
      { label: 'Sticker', value: `${formatMillimeters(configuration.labelWidthMm)} × ${formatMillimeters(configuration.labelHeightMm)}` },
      { label: 'Sangrado', value: `${configuration.bleedMm} mm por lado` },
    )
    if (grid) items.push({ label: 'Hoja', value: `${grid.columns} × ${grid.rows} · ${grid.labelsPerPage} stickers` })
  } else if ('paperFormat' in configuration) {
    const format = getConfiguredMenuFormat(configuration)
    items.push(
      { label: 'Formato', value: format.name },
      { label: 'Tamaño', value: `${format.widthMm} × ${format.heightMm} mm` },
      { label: 'Sangrado', value: `${configuration.bleedMm} mm por lado` },
    )
  } else {
    const profile = SOCIAL_PROFILES.find((item) => item.id === configuration.socialProfileId)
    if (profile) items.push({ label: 'Destino', value: profile.name }, { label: 'Lienzo', value: `${formatPixels(profile.widthPx)} × ${formatPixels(profile.heightPx)}` })
  }

  return <section className="mt-8 rounded-3xl border border-border p-5 sm:p-6"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Se preparará</p><dl className="mt-5 grid grid-cols-2 gap-4 text-sm">{items.map((item) => <div key={item.label}><dt className="text-xs text-muted">{item.label}</dt><dd className="mt-1 font-semibold">{item.value}</dd></div>)}</dl></section>
}

function ExportOptionCard({ option, selected, onSelect }: { option: DesignExportOption; selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" onClick={onSelect} className={`flex min-h-28 items-center gap-4 rounded-2xl border p-4 text-left transition ${selected ? 'border-ink bg-ink text-paper' : 'border-border bg-paper hover:border-ink/50'}`}>
      <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ${selected ? 'bg-acid-green text-ink' : 'bg-purple-soft text-ink'}`}>
        <ExportOptionIcon option={option} />
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block text-base">{option.title}</strong>
        <span className={`mt-2 block text-xs leading-5 ${selected ? 'text-paper/70' : 'text-muted'}`}>{option.description}</span>
      </span>
      <ArrowRight className="shrink-0" size={20} weight="Outline" aria-hidden />
    </button>
  )
}

function ExportOptionIcon({ option }: { option: DesignExportOption }) {
  if (option.target === 'IMAGE') return <ImageIcon size={22} weight="Outline" aria-hidden />
  if (option.target === 'SOCIAL') return <span className="text-xs font-bold">9:16</span>
  if (option.composition === 'PAGINATED') return <DocumentText size={22} weight="Outline" aria-hidden />
  if (option.composition === 'REPEATED_GRID') return <Copy size={22} weight="Outline" aria-hidden />
  if (option.composition === 'COLLECTION_GRID') return <RowVertical size={22} weight="Outline" aria-hidden />
  return <Printer size={22} weight="Outline" aria-hidden />
}

function MenuConfiguration({ configuration, onChange }: { configuration: MenuExportConfiguration; onChange: (configuration: DesignExportConfiguration) => void }) {
  const update = (change: Partial<MenuExportConfiguration>) => onChange({ ...configuration, ...change })
  const isImage = configuration.target === 'IMAGE'
  const selectedFormat = getConfiguredMenuFormat(configuration)
  const imageWidth = configuration.imageWidthPx ?? 1600

  return (
    <div className="mt-8">
      <h3 className="font-display text-xl font-bold">{isImage ? 'Tamaño de imagen' : 'Tamaño final'}</h3>
      <p className="mt-1 text-sm leading-6 text-muted">{isImage ? 'La imagen conserva la proporción del formato elegido.' : 'Elige el tamaño después del corte. El sangrado se agrega automáticamente al PDF.'}</p>
      {isImage && <div className="mt-5"><ImageFormatSelector value={configuration.imageFormat ?? 'PNG'} onChange={(imageFormat) => update({ imageFormat })} /></div>}

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {MENU_PAPER_FORMATS.map((format) => <button key={format.id} type="button" onClick={() => update({ paperFormat: format.id })} className={`relative rounded-2xl border px-4 py-3 text-left transition ${configuration.paperFormat === format.id ? 'border-ink' : 'border-border hover:border-ink/50'}`}><strong className="block text-sm">{format.name}</strong><span className="mt-1 block text-xs text-muted">{format.widthMm} × {format.heightMm} mm · {format.description}</span>{configuration.paperFormat === format.id && <CheckCircle size={17} weight="Filled" className="absolute right-3 top-3" aria-label="Seleccionado" />}</button>)}
        <button type="button" onClick={() => update({ paperFormat: 'CUSTOM' })} className={`relative rounded-2xl border px-4 py-3 text-left transition ${configuration.paperFormat === 'CUSTOM' ? 'border-ink' : 'border-border hover:border-ink/50'}`}><strong className="block text-sm">Personalizado</strong><span className="mt-1 block text-xs text-muted">Define tus propias medidas en mm.</span>{configuration.paperFormat === 'CUSTOM' && <CheckCircle size={17} weight="Filled" className="absolute right-3 top-3" aria-label="Seleccionado" />}</button>
      </div>
      {configuration.paperFormat === 'CUSTOM' && <div className="mt-3 grid grid-cols-2 gap-3"><NumberField label="Ancho (mm)" value={configuration.customWidthMm ?? 210} onChange={(value) => update({ customWidthMm: value })} /><NumberField label="Alto (mm)" value={configuration.customHeightMm ?? 297} onChange={(value) => update({ customHeightMm: value })} /></div>}

      {!isImage && (
        <>
          <div className="mt-5">
            <p className="text-sm font-semibold">Orientación</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <OrientationButton value="PORTRAIT" selected={configuration.orientation === 'PORTRAIT'} label="Vertical" onSelect={(orientation) => update({ orientation })} />
              <OrientationButton value="LANDSCAPE" selected={configuration.orientation === 'LANDSCAPE'} label="Horizontal" onSelect={(orientation) => update({ orientation })} />
            </div>
          </div>
        </>
      )}

      {isImage && (
        <div className="mt-5">
          <p className="text-sm font-semibold">Calidad de imagen</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[1080, 1600, 2160].map((width) => <button key={width} type="button" onClick={() => update({ imageWidthPx: width })} className={`rounded-xl border px-3 py-3 text-sm font-semibold transition ${imageWidth === width ? 'border-ink bg-ink text-paper' : 'border-border hover:border-ink/50'}`}>{width.toLocaleString('es-ES')} px<span className="mt-1 block text-[11px] font-normal opacity-70">{Math.round(width * selectedFormat.heightMm / selectedFormat.widthMm).toLocaleString('es-ES')} alto</span></button>)}
          </div>
          <p className="mt-3 text-xs text-muted">Imagen sin sangrado.</p>
        </div>
      )}
    </div>
  )
}

function LabelConfiguration({ configuration, onChange }: { configuration: LabelExportConfiguration; onChange: (configuration: DesignExportConfiguration) => void }) {
  const update = (change: Partial<LabelExportConfiguration>) => onChange({ ...configuration, ...change })
  const isImage = configuration.target === 'IMAGE'
  const isSheet = !isImage && configuration.composition !== 'SINGLE_PAGE'
  const grid = isSheet ? getLabelGrid(configuration) : null
  const selectedTemplate = getLabelSheetTemplate(configuration.templateId)
  const isCustomSize = !selectedTemplate.fixedGeometry && !([30, 40, 50].includes(configuration.labelWidthMm) && configuration.labelWidthMm === configuration.labelHeightMm)

  return (
    <div className="mt-8">
      {isImage && <ImageFormatSelector value={configuration.imageFormat ?? 'PNG'} onChange={(imageFormat) => update({ imageFormat })} />}
      {!isImage && <div>
        <p className="text-sm font-semibold">¿Cómo quieres prepararla?</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <ChoiceButton selected={configuration.composition === 'SINGLE_PAGE'} label="Único" icon={<DocumentText size={19} weight="Outline" aria-hidden />} onSelect={() => update({ composition: 'SINGLE_PAGE' })} />
          <ChoiceButton selected={configuration.composition === 'REPEATED_GRID'} label="Repetible" icon={<Copy size={19} weight="Outline" aria-hidden />} onSelect={() => update({ composition: 'REPEATED_GRID' })} />
        </div>
        <p className="mt-2 text-xs leading-5 text-muted">{isSheet ? 'Se repetirá en una sola hoja según el espacio disponible.' : 'Se exportará un solo diseño a tamaño real.'}</p>
      </div>}

      <div className="mt-5">
        <p className="text-sm font-semibold">Tamaño final del sticker</p>
        {selectedTemplate.fixedGeometry
          ? <p className="mt-2 rounded-xl bg-neutral px-4 py-3 text-sm leading-6 text-muted">La plantilla <strong className="text-ink">{selectedTemplate.name}</strong> fija el tamaño final en {selectedTemplate.labelWidthMm} × {selectedTemplate.labelHeightMm} mm.</p>
          : <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[30, 40, 50].map((size) => <button key={size} type="button" onClick={() => update({ labelWidthMm: size, labelHeightMm: size })} className={`relative flex min-h-[72px] items-center justify-center rounded-xl border px-3 py-3 text-sm font-semibold transition ${configuration.labelWidthMm === size && configuration.labelHeightMm === size ? 'border-ink' : 'border-border hover:border-ink/50'}`}>{configuration.labelWidthMm === size && configuration.labelHeightMm === size && <CheckCircle size={17} weight="Filled" className="absolute right-2.5 top-2.5" aria-label="Seleccionado" />}{size} × {size} mm</button>)}
              <button type="button" onClick={() => update({ labelWidthMm: 50, labelHeightMm: 30 })} className={`relative flex min-h-[72px] items-center justify-center rounded-xl border px-3 py-3 text-sm font-semibold transition ${isCustomSize ? 'border-ink' : 'border-border hover:border-ink/50'}`}>{isCustomSize && <CheckCircle size={17} weight="Filled" className="absolute right-2.5 top-2.5" aria-label="Seleccionado" />}Personalizado</button>
            </div>}
        {isCustomSize && <div className="mt-3 grid max-w-sm grid-cols-2 gap-3">
          <NumberField label="Ancho (mm)" value={configuration.labelWidthMm} onChange={(value) => update({ labelWidthMm: value })} />
          <NumberField label="Alto (mm)" value={configuration.labelHeightMm} onChange={(value) => update({ labelHeightMm: value })} />
        </div>}
      </div>

      <div className="mt-5">
        <p className="text-sm font-semibold">Forma</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {[
            { value: 'SQUARE' as const, label: 'Cuadrada', icon: <RecordSquare size={19} weight="Outline" aria-hidden /> },
            { value: 'RECTANGLE' as const, label: 'Rectangular', icon: <Element size={19} weight="Outline" aria-hidden /> },
            { value: 'CIRCLE' as const, label: 'Circular', icon: <RecordCircle size={19} weight="Outline" aria-hidden /> },
            { value: 'ROUNDED' as const, label: 'Redondeada', icon: <Shapes size={19} weight="Outline" aria-hidden /> },
          ].map((shape) => <ChoiceButton key={shape.value} selected={configuration.shape === shape.value} label={shape.label} icon={shape.icon} onSelect={() => update({ shape: shape.value })} />)}
        </div>
      </div>

      {!isImage && <div className="mt-5">
        <p className="text-sm font-semibold">Sangrado</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {[2, 3].map((bleed) => <button key={bleed} type="button" onClick={() => update({ bleedMm: bleed })} className={`relative flex min-h-[54px] items-center justify-between rounded-xl border px-3 py-3 text-left text-sm font-semibold transition ${configuration.bleedMm === bleed ? 'border-ink' : 'border-border hover:border-ink/50'}`}>{bleed} mm por lado{configuration.bleedMm === bleed && <CheckCircle size={17} weight="Filled" aria-label="Seleccionado" />}</button>)}
        </div>
        <p className="mt-2 text-xs leading-5 text-muted">El color o fondo se extiende fuera del borde de corte para evitar filos blancos.</p>
      </div>}

      {!isImage && (
        <>
          {isSheet && <div className="mt-5">
            <p className="text-sm font-semibold">Plantilla de hoja</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {LABEL_SHEET_TEMPLATES.map((template) => <button key={template.id} type="button" onClick={() => updateTemplate(template.id, configuration, onChange)} className={`flex min-h-[86px] items-start gap-3 rounded-xl border px-3 py-3 text-left transition ${configuration.templateId === template.id ? 'border-ink' : 'border-border hover:border-ink/50'}`}><span className="min-w-0 flex-1"><strong className="block text-sm">{template.name}</strong><span className="mt-1 block text-xs leading-5 text-muted">{template.description}</span></span>{configuration.templateId === template.id && <CheckCircle size={18} weight="Filled" className="mt-0.5 shrink-0" aria-label="Seleccionada" />}</button>)}
            </div>
          </div>}
          {isSheet && <p className="mt-4 rounded-2xl bg-neutral px-4 py-3 text-sm leading-6 text-muted">{selectedTemplate.fixedGeometry ? 'La plantilla del fabricante conserva sus márgenes y pitch exactos.' : 'La grilla automática utiliza márgenes de 5 mm y separación de 3 mm.'}</p>}
        </>
      )}

      {!isImage && isSheet && grid && <p className="mt-4 text-sm font-semibold">Resultado: {grid.columns} × {grid.rows} = {grid.labelsPerPage} etiquetas en 1 hoja</p>}
    </div>
  )
}

function ImageFormatSelector({ value, onChange }: { value: ImageExportFormat; onChange: (value: ImageExportFormat) => void }) {
  return <div><p className="text-sm font-semibold">Tipo de imagen</p><div className="mt-2 grid grid-cols-3 gap-2">{(['PNG', 'JPG', 'WEBP'] as ImageExportFormat[]).map((format) => <button key={format} type="button" onClick={() => onChange(format)} className={`relative flex items-center justify-center rounded-xl border px-3 py-3 text-sm font-semibold transition ${value === format ? 'border-ink bg-paper text-ink' : 'border-border hover:border-ink/50'}`}>{format}{value === format && <CheckCircle size={17} weight="Filled" className="absolute right-2.5 top-2.5 text-ink" aria-label="Seleccionado" />}</button>)}</div></div>
}

function SocialConfiguration({ configuration, onChange }: { configuration: SocialExportConfiguration; onChange: (configuration: DesignExportConfiguration) => void }) {
  const selectedProfile = SOCIAL_PROFILES.find((profile) => profile.id === configuration.socialProfileId) ?? SOCIAL_PROFILES[0]
  const selectedNetwork = selectedProfile.id.startsWith('WHATSAPP') ? 'WHATSAPP' : selectedProfile.id.startsWith('INSTAGRAM') ? 'INSTAGRAM' : selectedProfile.id.startsWith('FACEBOOK') ? 'FACEBOOK' : 'TIKTOK'
  const selectedPlacement = selectedProfile.id.endsWith('STORY') || selectedProfile.id === 'WHATSAPP_STATUS' ? 'STORY' : 'POST'
  const availablePlacement = selectedNetwork === 'WHATSAPP' || selectedNetwork === 'TIKTOK' ? 'STORY' : selectedPlacement
  const selectSocialFormat = (network: 'WHATSAPP' | 'INSTAGRAM' | 'FACEBOOK' | 'TIKTOK', placement: 'STORY' | 'POST') => {
    const profileId = network === 'WHATSAPP'
      ? 'WHATSAPP_STATUS'
      : network === 'TIKTOK'
        ? 'TIKTOK_STORY'
      : `${network}_${placement}` as SocialProfileId
    onChange({ ...configuration, socialProfileId: profileId })
  }

  return (
    <div className="mt-8">
      <h3 className="font-display text-xl font-bold">Elige red y formato</h3>
      <p className="mt-1 text-sm leading-6 text-muted">Selecciona la red social y el tipo de publicación.</p>
      <p className="mt-5 text-sm font-semibold">Red social</p>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([
          ['WHATSAPP', 'WhatsApp', whatsappLogo],
          ['INSTAGRAM', 'Instagram', instagramLogo],
          ['FACEBOOK', 'Facebook', facebookLogo],
          ['TIKTOK', 'TikTok', tiktokLogo],
        ] as const).map(([network, label, icon]) => <ChoiceButton key={network} selected={selectedNetwork === network} label={label} icon={<img src={icon} alt="" className="h-5 w-5 object-contain" />} onSelect={() => selectSocialFormat(network, network === 'WHATSAPP' || network === 'TIKTOK' ? 'STORY' : availablePlacement)} />)}
      </div>
      {selectedNetwork !== 'WHATSAPP' && selectedNetwork !== 'TIKTOK' && <>
        <p className="mt-5 text-sm font-semibold">Tipo de publicación</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <ChoiceButton selected={availablePlacement === 'STORY'} label="Historia" icon={<DocumentText size={19} weight="Outline" aria-hidden />} onSelect={() => selectSocialFormat(selectedNetwork, 'STORY')} />
          <ChoiceButton selected={availablePlacement === 'POST'} label="Publicación" icon={<ImageIcon size={19} weight="Outline" aria-hidden />} onSelect={() => selectSocialFormat(selectedNetwork, 'POST')} />
        </div>
      </>}
    </div>
  )
}

function BasicConfiguration({ configuration, onChange }: { configuration: MenuExportConfiguration; onChange: (configuration: DesignExportConfiguration) => void }) {
  const update = (change: Partial<MenuExportConfiguration>) => onChange({ ...configuration, ...change })
  const isImage = configuration.target === 'IMAGE'
  const selectedFormat = getConfiguredMenuFormat(configuration)

  return (
    <section className="mt-6 rounded-3xl border border-border p-5 sm:p-6">
      <p className="text-sm font-semibold text-creative-purple">Configuración de la página</p>
      <h3 className="mt-1 font-display text-xl font-bold">{isImage ? 'Tamaño de imagen' : 'Formato de impresión'}</h3>
      <p className="mt-1 text-sm leading-6 text-muted">La salida conservará el tamaño y la proporción del diseño seleccionado.</p>
      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        {MENU_PAPER_FORMATS.map((format) => <button key={format.id} type="button" onClick={() => update({ paperFormat: format.id })} className={`relative rounded-2xl border px-4 py-3 text-left transition ${configuration.paperFormat === format.id ? 'border-ink' : 'border-border hover:border-ink/50'}`}><strong className="block text-sm">{format.name}</strong><span className="mt-1 block text-xs text-muted">{format.widthMm} × {format.heightMm} mm · {format.description}</span>{configuration.paperFormat === format.id && <CheckCircle size={17} weight="Filled" className="absolute right-3 top-3" aria-label="Seleccionado" />}</button>)}
        <button type="button" onClick={() => update({ paperFormat: 'CUSTOM' })} className={`relative rounded-2xl border px-4 py-3 text-left transition ${configuration.paperFormat === 'CUSTOM' ? 'border-ink' : 'border-border hover:border-ink/50'}`}><strong className="block text-sm">Personalizado</strong><span className="mt-1 block text-xs text-muted">Define tus propias medidas.</span>{configuration.paperFormat === 'CUSTOM' && <CheckCircle size={17} weight="Filled" className="absolute right-3 top-3" aria-label="Seleccionado" />}</button>
      </div>
      {configuration.paperFormat === 'CUSTOM' && <div className="mt-3 grid grid-cols-2 gap-3"><NumberField label="Ancho (mm)" value={configuration.customWidthMm ?? 210} onChange={(value) => update({ customWidthMm: value })} /><NumberField label="Alto (mm)" value={configuration.customHeightMm ?? 297} onChange={(value) => update({ customHeightMm: value })} /></div>}
      {!isImage && <div className="mt-5"><p className="text-sm font-semibold">Orientación</p><div className="mt-2 grid grid-cols-2 gap-2"><OrientationButton value="PORTRAIT" selected={configuration.orientation === 'PORTRAIT'} label="Vertical" onSelect={(orientation) => update({ orientation })} /><OrientationButton value="LANDSCAPE" selected={configuration.orientation === 'LANDSCAPE'} label="Horizontal" onSelect={(orientation) => update({ orientation })} /></div></div>}
      {isImage && <p className="mt-4 text-xs text-muted">Imagen sRGB a 1.600 px de ancho, ajustada a la proporción de {selectedFormat.name}.</p>}
    </section>
  )
}

function getConfiguredMenuFormat(configuration: MenuExportConfiguration) {
  if (configuration.paperFormat === 'CUSTOM') {
    return {
      id: 'CUSTOM' as const,
      name: 'Personalizado',
      widthMm: configuration.customWidthMm ?? 210,
      heightMm: configuration.customHeightMm ?? 297,
      description: 'Medida definida por el usuario',
    }
  }
  return getMenuPaperFormat(configuration.paperFormat)
}

function ChoiceButton({ selected, label, icon, onSelect }: { selected: boolean; label: string; icon: React.ReactNode; onSelect: () => void }) {
  return <button type="button" onClick={onSelect} className={`relative flex min-h-[58px] items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left text-sm font-semibold transition ${selected ? 'border-ink' : 'border-border hover:border-ink/50'}`}><span className="flex items-center gap-2.5">{icon}<span>{label}</span></span>{selected && <CheckCircle size={17} weight="Filled" aria-label="Seleccionada" />}</button>
}

function OrientationButton({ value, selected, label, onSelect }: { value: MenuOrientation; selected: boolean; label: string; onSelect: (value: MenuOrientation) => void }) {
  return <button type="button" onClick={() => onSelect(value)} className={`relative flex min-h-[54px] items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-semibold transition ${selected ? 'border-ink' : 'border-border hover:border-ink/50'}`}>{label}{selected && <CheckCircle size={17} weight="Filled" aria-label="Seleccionada" />}</button>
}

function NumberField({ label, value, min = 1, disabled = false, onChange }: { label: string; value: number; min?: number; disabled?: boolean; onChange: (value: number) => void }) {
  const invalid = value < min
  return <label className="grid min-w-0 gap-2 text-sm font-semibold">{label}<span className="relative z-10 block"><input type="number" min={min} disabled={disabled} value={value === 0 ? '' : value} aria-invalid={invalid} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()} onFocus={(event) => event.currentTarget.select()} onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))} className={`h-12 w-full min-w-0 rounded-xl border bg-paper px-3 pr-10 font-normal outline-none transition focus:ring-2 focus:ring-acid-green disabled:cursor-not-allowed disabled:bg-neutral disabled:text-muted ${invalid ? 'border-red-500 text-red-600 focus:border-red-500' : 'border-border focus:border-ink'}`} />{invalid && <CloseCircle size={19} weight="Filled" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-red-500" aria-label="Valor inválido" />}</span>{invalid && <span className="text-xs font-medium text-red-500">Ingresa un valor válido.</span>}</label>
}

function validateExportConfiguration(configuration: DesignExportConfiguration): boolean {
  if ('templateId' in configuration) {
    return configuration.labelWidthMm >= 1
      && configuration.labelHeightMm >= 1
      && configuration.bleedMm >= 0
      && configuration.safeZoneMm >= 0
  }

  if ('paperFormat' in configuration) {
    return (configuration.paperFormat !== 'CUSTOM' || ((configuration.customWidthMm ?? 0) >= 1 && (configuration.customHeightMm ?? 0) >= 1))
      && configuration.bleedMm >= 0
      && configuration.safeZoneMm >= 0
  }

  return Boolean(configuration.socialProfileId)
}

async function downloadImage(design: Design, products: Item[], configuration: DesignExportConfiguration): Promise<void> {
  const socialProfile = configuration.target === 'SOCIAL' ? SOCIAL_PROFILES.find((profile) => profile.id === configuration.socialProfileId) ?? SOCIAL_PROFILES[0] : null
  const widthPx = socialProfile?.widthPx ?? ('imageWidthPx' in configuration ? configuration.imageWidthPx ?? 1600 : 1600)
  const format = 'imageFormat' in configuration ? configuration.imageFormat ?? 'PNG' : 'PNG'
  const aspectRatio = socialProfile
    ? socialProfile.widthPx / socialProfile.heightPx
    : 'templateId' in configuration
    ? configuration.labelWidthMm / configuration.labelHeightMm
    : getConfiguredMenuFormat(configuration as MenuExportConfiguration).widthMm / getConfiguredMenuFormat(configuration as MenuExportConfiguration).heightMm
  const heightPx = Math.max(1, Math.round(widthPx / aspectRatio))
  const html = scopeInlineHtml((design.htmlContent ?? '').replaceAll('{{products}}', renderInlineProducts(products)))
  const css = scopeInlineCss(design.cssContent ?? '')
  const renderWidth = 360
  const renderHeight = Math.max(1, Math.round(renderWidth / aspectRatio))
  const root = document.createElement('div')
  root.style.cssText = `position:fixed;left:-100000px;top:0;width:${renderWidth}px;height:${renderHeight}px;overflow:hidden;background:#fff;`
  root.innerHTML = `<style>${css}</style><div class="design-inline-content">${html}</div>`
  document.body.appendChild(root)

  try {
    await document.fonts.ready
    await Promise.all(Array.from(root.querySelectorAll('img')).map((image) => image.decode ? image.decode().catch(() => undefined) : Promise.resolve()))
    const canvas = await html2canvas(root, {
      backgroundColor: '#ffffff',
      width: renderWidth,
      height: renderHeight,
      windowWidth: renderWidth,
      windowHeight: renderHeight,
      scale: widthPx / renderWidth,
      useCORS: true,
      logging: false,
    })
    const mime = format === 'JPG' ? 'image/jpeg' : format === 'WEBP' ? 'image/webp' : 'image/png'
    await new Promise<void>((resolve) => {
      canvas.toBlob((blob) => {
        if (blob) triggerDownload(blob, `${design.name}.${format.toLowerCase()}`)
        resolve()
      }, mime)
    })
  } catch (error) {
    console.error('No se pudo generar la imagen', error)
    await downloadThumbnailFallback(design, format, widthPx, heightPx)
  } finally {
    root.remove()
  }
}

async function downloadThumbnailFallback(design: Design, format: ImageExportFormat, widthPx: number, heightPx: number): Promise<void> {
  if (!design.thumbnailUrl) return
  try {
    const response = await fetch(design.thumbnailUrl)
    const sourceBlob = await response.blob()
    const sourceUrl = URL.createObjectURL(sourceBlob)
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = widthPx
      canvas.height = heightPx
      canvas.getContext('2d')?.drawImage(image, 0, 0, widthPx, heightPx)
      const mime = format === 'JPG' ? 'image/jpeg' : format === 'WEBP' ? 'image/webp' : 'image/png'
      canvas.toBlob((blob) => {
        if (blob) triggerDownload(blob, `${design.name}.${format.toLowerCase()}`)
        else triggerDownload(sourceBlob, `${design.name}.${format.toLowerCase()}`)
      }, mime)
      URL.revokeObjectURL(sourceUrl)
    }
    image.onerror = () => {
      triggerDownload(sourceBlob, `${design.name}.${format.toLowerCase()}`)
      URL.revokeObjectURL(sourceUrl)
    }
    image.src = sourceUrl
  } catch (error) {
    console.error('No se pudo descargar la imagen de respaldo', error)
    triggerUrlDownload(design.thumbnailUrl, `${design.name}.${format.toLowerCase()}`)
  }
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function triggerUrlDownload(url: string, filename: string): void {
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.target = '_blank'
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
}

function openPdfPrintWindow(design: Design, products: Item[], fonts: BusinessFont[], typography: BusinessTypography, configuration: DesignExportConfiguration): Promise<boolean> {
  const previewWindow = window.open('', '_blank')
  if (!previewWindow) return Promise.resolve(false)

  const documentContent = buildPdfDocument(design, products, fonts, typography, configuration)
  previewWindow.document.open()
  previewWindow.document.write(documentContent)
  previewWindow.document.close()
  previewWindow.document.title = `${design.name} - PDF`
  return new Promise((resolve) => {
    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      window.clearInterval(closeWatcher)
      if (!previewWindow.closed) previewWindow.close()
      window.focus()
      resolve(true)
    }
    const closeWatcher = window.setInterval(() => {
      if (previewWindow.closed) finish()
    }, 250)
    previewWindow.addEventListener('afterprint', finish)
    previewWindow.focus()
    if (!('templateId' in configuration)) previewWindow.setTimeout(() => previewWindow.print(), 500)
  })
}

function buildPdfDocument(design: Design, products: Item[], fonts: BusinessFont[], typography: BusinessTypography, configuration: DesignExportConfiguration): string {
  if (!('templateId' in configuration)) {
    const documentContent = buildDesignDocument(design, { products, fonts, typography, hideScroll: true })
    const menuPrintStyles = design.categorySlug === 'menus' ? 'body>div,body>main,body>section,body>article{width:100%!important;max-width:none!important;margin-left:0!important;margin-right:0!important}' : ''
    const printStyles = `<style>@page{margin:0}html,body{margin:0;width:100%;min-height:100%;print-color-adjust:exact;-webkit-print-color-adjust:exact}body{overflow:visible}${menuPrintStyles}@media print{html,body{width:100%;min-height:100%;print-color-adjust:exact;-webkit-print-color-adjust:exact}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style>`
    return documentContent.replace('</head>', `${printStyles}</head>`)
  }

  const isSingle = configuration.composition === 'SINGLE_PAGE'
  const grid = isSingle
    ? { paperWidthMm: configuration.labelWidthMm + configuration.bleedMm * 2, paperHeightMm: configuration.labelHeightMm + configuration.bleedMm * 2, columns: 1, rows: 1, labelsPerPage: 1, pages: 1, labelWidthMm: configuration.labelWidthMm, labelHeightMm: configuration.labelHeightMm, gapXmm: 0, gapYmm: 0 }
    : getLabelGrid(configuration)
  const template = isSingle
    ? { marginXmm: configuration.bleedMm, marginYmm: configuration.bleedMm, gapXmm: 0, gapYmm: 0 }
    : getLabelSheetTemplate(configuration.templateId)
  const designHtml = scopeInlineHtml((design.htmlContent ?? '').replaceAll('{{products}}', renderInlineProducts(products)))
  const designCss = scopeInlineCss(design.cssContent ?? '')
  const stickersPerPage = grid.labelsPerPage
  const pages = Array.from({ length: grid.pages }, (_, pageIndex) => {
    const firstSticker = pageIndex * stickersPerPage
    const cells = Array.from({ length: stickersPerPage }, (_, cellIndex) => {
      const stickerNumber = firstSticker + cellIndex
      const column = cellIndex % grid.columns
      const row = Math.floor(cellIndex / grid.columns)
      const leftMm = (template.marginXmm ?? 0) + column * (grid.labelWidthMm + grid.gapXmm)
      const topMm = (template.marginYmm ?? 0) + row * (grid.labelHeightMm + grid.gapYmm)
      const position = `left:${leftMm}mm;top:${topMm}mm;width:${grid.labelWidthMm}mm;height:${grid.labelHeightMm}mm;border-radius:${getShapeRadius(configuration.shape)}`
      if (configuration.composition === 'COLLECTION_GRID' && stickerNumber >= configuration.quantity) return `<div class="export-sheet__cell export-sheet__cell--empty" style="${position}"></div>`
      return `<div class="export-sheet__cell" data-sticker-index="${stickerNumber}" style="${position}"></div>`
    }).join('')

    return `<section class="export-sheet">${cells}</section>`
  }).join('')

  const payload = JSON.stringify({ html: designHtml, css: designCss, shape: configuration.shape, safeZoneMm: configuration.safeZoneMm }).replaceAll('<', '\\u003c')

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
    @page{size:${grid.paperWidthMm}mm ${grid.paperHeightMm}mm;margin:0}
    *{box-sizing:border-box}
    html,body{margin:0;padding:0;background:#fff}
    .export-sheet{position:relative;width:${grid.paperWidthMm}mm;height:${grid.paperHeightMm}mm;display:block;box-sizing:border-box;break-after:page;overflow:hidden}
    .export-sheet:last-child{page-break-after:auto}
    .export-sheet__cell{position:absolute;min-width:0;min-height:0;overflow:hidden;border:0 solid transparent;print-color-adjust:exact;-webkit-print-color-adjust:exact}
    .export-sheet__cell::after{content:"";position:absolute;inset:0;border:.25mm dashed #000;border-radius:inherit;pointer-events:none;z-index:20}
    .export-sheet__image{display:block;width:100%;height:100%;object-fit:contain}
    .export-sheet__cell--empty{visibility:hidden}
    .export-inline-design{position:relative;width:100%;height:100%;overflow:hidden;isolation:isolate}
    .design-inline-content{position:relative;display:block;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;box-sizing:border-box}
    .design-inline-content>*,.design-inline-content img{max-width:100%;max-height:100%;box-sizing:border-box}
  </style></head><body>${pages}<script type="application/json" id="export-payload">${payload}</script><script>
    (async function () {
      const payload = JSON.parse(document.getElementById('export-payload').textContent)
      let sharedStyles = null
      try {
        sharedStyles = new CSSStyleSheet()
        sharedStyles.replaceSync(payload.css)
      } catch (error) {
        console.error('No se pudo compartir el CSS del sticker', error)
      }
      const cells = document.querySelectorAll('[data-sticker-index]')
      const imagePromises = []

      cells.forEach((cell) => {
        const root = cell.attachShadow({ mode: 'open' })
        if (sharedStyles) root.adoptedStyleSheets = [sharedStyles]
        root.innerHTML = '<div class="export-canvas"><div class="design-inline-content">' + payload.html + '</div></div>'
        const canvasStyle = document.createElement('style')
        canvasStyle.textContent = ':host{display:block;position:relative;overflow:hidden}.export-canvas{position:absolute;left:50%;top:50%;width:360px;height:360px;transform-origin:center;transform:translate(-50%,-50%) scale(var(--export-scale));overflow:hidden}.design-inline-content{position:relative;width:360px;height:360px;overflow:hidden;box-sizing:border-box}.sticker-stage{width:360px!important;height:360px!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;position:relative!important;display:grid!important;place-items:center!important;transform:none!important}'
        root.append(canvasStyle)
        if (!sharedStyles) {
          const style = document.createElement('style')
          style.textContent = payload.css
          root.prepend(style)
        }
        root.querySelectorAll('img').forEach((image) => {
          imagePromises.push(image.decode ? image.decode().catch(() => undefined) : Promise.resolve())
        })
      })

      await document.fonts.ready
      await Promise.all(imagePromises)
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      cells.forEach((cell) => {
        const rect = cell.getBoundingClientRect()
        const safeZonePx = payload.safeZoneMm * 96 / 25.4
        const printableSize = Math.max(1, Math.min(rect.width, rect.height) - safeZonePx * 2)
        cell.style.setProperty('--export-scale', String(printableSize / 360))
      })
      window.__exportReady = true
      window.print()
    })()
  </script></body></html>`
}

function renderInlineProducts(products: Item[]): string {
  if (products.length === 0) return '<div class="product"><div class="product-info"><h3>Sin productos publicados</h3><p>Los productos del negocio aparecerán aquí.</p></div></div>'
  return products.map((product) => `<article class="product"><div class="product-info"><h3>${escapeInlineHtml(product.name)}</h3><p>${escapeInlineHtml(product.characteristics.map((characteristic) => characteristic.text).join(', ') || product.categoria)}</p></div><strong>${escapeInlineHtml(String(product.price))}</strong></article>`).join('')
}

function escapeInlineHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character)
}

function scopeInlineHtml(html: string): string {
  return html.replace(/<style([^>]*)>([\s\S]*?)<\/style>/gi, (_match, attributes: string, styles: string) => `<style${attributes}>${scopeInlineCss(styles)}</style>`)
}

function scopeInlineCss(css: string): string {
  const scoped = css
    .replace(/\b(html|body)\b/g, '.design-inline-content')
    .replace(/:root/g, '.design-inline-content')
    .replace(/\bposition\s*:\s*fixed\b/g, 'position:absolute')
    .replace(/(-?(?:\d+\.?\d*|\.\d+))(?:vw|vh|vmin|vmax)\b/gi, (_match, value: string) => `${Number(value) * 3.6}px`)

  return `.design-inline-content{position:relative;display:block;width:100%;height:100%;min-width:0;min-height:0;overflow:visible;box-sizing:border-box}${scoped}`
}

function getShapeRadius(shape: LabelExportConfiguration['shape']): string {
  if (shape === 'CIRCLE') return '50%'
  if (shape === 'ROUNDED') return '18%'
  return shape === 'RECTANGLE' ? '8%' : '0'
}

function updateTemplate(templateId: LabelSheetTemplateId, configuration: LabelExportConfiguration, onChange: (configuration: DesignExportConfiguration) => void) {
  const template = getLabelSheetTemplate(templateId)
  onChange({ ...configuration, templateId, labelWidthMm: template.fixedGeometry ? template.labelWidthMm ?? configuration.labelWidthMm : configuration.labelWidthMm, labelHeightMm: template.fixedGeometry ? template.labelHeightMm ?? configuration.labelHeightMm : configuration.labelHeightMm })
}

function createInitialConfiguration(design: Design, option?: DesignExportOption): DesignExportConfiguration {
  if (design.categorySlug === 'etiquetas') return { target: option?.target === 'IMAGE' ? 'IMAGE' : 'PRINT_PDF', composition: option?.composition === 'COLLECTION_GRID' ? 'COLLECTION_GRID' : option?.composition === 'SINGLE_PAGE' ? 'SINGLE_PAGE' : 'REPEATED_GRID', templateId: 'AUTO_A4', labelWidthMm: 30, labelHeightMm: 30, shape: 'SQUARE', quantity: option?.composition === 'SINGLE_PAGE' ? 1 : 12, bleedMm: 2, safeZoneMm: 2, imageFormat: 'PNG' }
  if (option?.target === 'SOCIAL') return { target: 'SOCIAL', composition: 'SINGLE_PAGE', socialProfileId: 'WHATSAPP_STATUS' }
  return { target: option?.target === 'IMAGE' ? 'IMAGE' : 'PRINT_PDF', composition: option?.composition === 'PAGINATED' ? 'PAGINATED' : 'SINGLE_PAGE', paperFormat: 'A4', orientation: 'PORTRAIT', bleedMm: 3, safeZoneMm: 3, imageWidthPx: 1600, imageFormat: 'PNG' }
}

function createConfigurationForOption(design: Design, option: DesignExportOption, current: DesignExportConfiguration): DesignExportConfiguration {
  if (design.categorySlug === 'etiquetas') {
    const labelConfiguration = current as LabelExportConfiguration
    return { ...labelConfiguration, target: option.target === 'IMAGE' ? 'IMAGE' : 'PRINT_PDF', composition: option.composition === 'COLLECTION_GRID' ? 'COLLECTION_GRID' : option.composition === 'SINGLE_PAGE' ? 'SINGLE_PAGE' : 'REPEATED_GRID' }
  }
  if (option.target === 'SOCIAL') return { target: 'SOCIAL', composition: 'SINGLE_PAGE', socialProfileId: 'WHATSAPP_STATUS' }
  const menuConfiguration: MenuExportConfiguration = 'paperFormat' in current
    ? current
    : { target: 'PRINT_PDF', composition: 'PAGINATED', paperFormat: 'A4', orientation: 'PORTRAIT', bleedMm: 3, safeZoneMm: 3 }
  return { ...menuConfiguration, target: option.target, composition: option.composition === 'PAGINATED' ? 'PAGINATED' : 'SINGLE_PAGE', paperFormat: 'A4', orientation: 'PORTRAIT' }
}
