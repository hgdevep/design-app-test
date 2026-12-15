import { useEffect, useRef, useState } from 'react'
import { ArrowLeft2, ArrowRight, CheckCircle, Download, Image as ImageIcon, Printer, Share } from 'reicon-react'
import { FacebookIcon, WhatsappIcon } from 'react-share'
import instagramLogo from '@/assets/social/instagram.svg'
import type { Design } from '@/data/entities/Design'
import type { DesignExportConfiguration } from '@/data/entities/DesignExport'
import type { ExportSizeOptions, TemplateExportConfiguration } from '@/data/entities/TemplateExportConfiguration'
import type { Item } from '@/data/entities/Item'
import type { PublicDesignBranding } from '@/data/repositories/DesignRepository'
import { createExportConfiguration, formatMillimeters, getDesignExportOptions, getExportCapabilities, getExportDimensions, getExportGrid, loadDesignExportConfiguration, saveDesignExportConfiguration, SOCIAL_PROFILES, validateExportConfiguration } from '@/helpers/designExport'
import { exportDesignInBrowser } from '@/helpers/browserDesignExport'
import { getExportRenderBlocker } from '@/helpers/designExportDocument'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import { useExportPages } from '@/ui/hooks/useExportPages'
import { ExportPagePreview } from './ExportPagePreview'
import { selectExportPages, getExportFitWarning } from '@/helpers/designExportDocument'
import { getPrintSheetLayout } from '@/helpers/printImposition'
import { canShareExportImages, downloadExportFile, shareExportImages } from '@/helpers/imageExportDelivery'
import { tableTentGeometry } from '@/helpers/tableTentGeometry'
import { flatPrintGeometry } from '@/helpers/flatPrintGeometry'

type Props = {
  design: Design
  products: Item[]
  branding: PublicDesignBranding
  onBack: () => void
  onViewPreview: (configuration: DesignExportConfiguration) => void
  onExportComplete: (configuration: DesignExportConfiguration) => void
  isLoadingConfiguration?: boolean
  configurationError?: Error | null
  onRetryConfiguration?: () => void
}
const fieldClass = 'h-12 w-full min-w-0 rounded-xl border border-border bg-paper px-3 text-sm outline-none focus:ring-2 focus:ring-creative-purple'
const buttonClass = 'rounded-xl border border-border px-4 py-3 text-left text-sm font-semibold hover:border-ink'

export function DesignExportPage(props: Props) {
  // The request resolves after the first render. Reinitialize the form when its
  // capabilities change, including a direct /export?step=2 or return from preview.
  const capabilitiesKey = JSON.stringify(getExportCapabilities(props.design))
  return <DesignExportContent key={`${props.design.id}:${capabilitiesKey}`} {...props} />
}

function DesignExportContent({ design, products, branding, onBack, onViewPreview, onExportComplete, isLoadingConfiguration = false, configurationError, onRetryConfiguration }: Props) {
  const capabilities = getExportCapabilities(design)
  const options = getDesignExportOptions(design)
  const [step, setStep] = useState(() => new URLSearchParams(window.location.search).get('step') === '2' ? 2 : 1)
  const [configuration, setStoredConfiguration] = useState<DesignExportConfiguration | null>(() => {
    if (!capabilities || !options[0]) return null
    const stored = loadDesignExportConfiguration(design.id)
    return stored && validateExportConfiguration(stored, capabilities) ? stored : createExportConfiguration(capabilities, options[0].target)
  })
  const [busy, setBusy] = useState(false)
  const [preparedImages, setPreparedImages] = useState<File[] | null>(null)
  const [downloadedImages, setDownloadedImages] = useState<number[]>([])
  const [sharing, setSharing] = useState(false)
  const setConfiguration = (value: DesignExportConfiguration) => {
    setStoredConfiguration(value)
    setPreparedImages(null)
    setDownloadedImages([])
  }
  const [progress, setProgress] = useState('Preparando exportación')
  const activeExport = useRef<AbortController | null>(null)
  useEffect(() => () => { activeExport.current?.abort() }, [])
  const [error, setError] = useState('')
  const transitionToStep = (nextStep: number) => {
    const viewTransitionDocument = document as Document & {
      startViewTransition?: (callback: () => void) => unknown
    }
    if (viewTransitionDocument.startViewTransition) viewTransitionDocument.startViewTransition(() => setStep(nextStep))
    else setStep(nextStep)
  }
  const valid = Boolean(configuration && capabilities && validateExportConfiguration(configuration, capabilities))
  const composition = useExportPages(design, products, configuration, branding, valid && !isLoadingConfiguration && !configurationError)
  let selectionError: string | null = null
  if (configuration && composition.pages.length) {
    try { selectExportPages(composition.pages, configuration) }
    catch (error) { selectionError = error instanceof Error ? error.message : 'Selecciona las páginas de nuevo.' }
  }
  const blocker = composition.error ?? selectionError ?? (configuration && valid ? getExportRenderBlocker(design, configuration) : null)
  const fitWarning = configuration ? getExportFitWarning(composition.pages, configuration) : null
  const selectedOption = options.find((option) => option.target === configuration?.target)
  const canShareImages = Boolean(preparedImages && canShareExportImages(preparedImages))
  const nextImage = preparedImages?.findIndex((_, index) => !downloadedImages.includes(index)) ?? -1

  const complete = () => {
    if (!configuration) return
    saveDesignExportConfiguration(design.id, configuration)
    onExportComplete(configuration)
  }
  const downloadImage = (index: number) => {
    if (!preparedImages || busy) return
    downloadExportFile(preparedImages[index])
    const downloaded = [...new Set([...downloadedImages, index])]
    setDownloadedImages(downloaded)
    if (downloaded.length === preparedImages.length) complete()
  }
  const shareImages = async () => {
    if (!preparedImages || busy || activeExport.current) return
    const controller = new AbortController()
    activeExport.current = controller
    setBusy(true); setSharing(true); setError('')
    setProgress('Abriendo opciones del dispositivo')
    try {
      const result = await shareExportImages(preparedImages)
      controller.signal.throwIfAborted()
      if (result === 'SHARED') complete()
      else if (result === 'UNSUPPORTED') setError('Este navegador no permite compartir estas imágenes juntas. Descárgalas individualmente.')
      // Cancelling the native sheet keeps prepared files for retry, without downloading or success.
    } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'No se pudo compartir.') }
    finally { activeExport.current = null; setBusy(false); setSharing(false) }
  }

  const download = async () => {
    if (!configuration || !valid || blocker || busy || activeExport.current) return
    if (preparedImages) {
      if (canShareImages) await shareImages()
      else if (nextImage >= 0) downloadImage(nextImage)
      return
    }
    const controller = new AbortController()
    activeExport.current = controller
    setProgress('Preparando exportación')
    setBusy(true); setError('')
    try {
      const result = await exportDesignInBrowser(design, products, configuration, branding, { signal: controller.signal, onProgress: setProgress })
      controller.signal.throwIfAborted()
      if (result === 'DOWNLOADED') complete()
      else { setPreparedImages(result.files); setDownloadedImages([]) }
    } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'No se pudo preparar el archivo.') }
    finally { activeExport.current = null; setBusy(false) }
  }

  return <main className="min-h-screen bg-paper px-4 pb-32 pt-5 text-ink sm:px-8 sm:pt-8">
    <div className="mx-auto max-w-5xl">
      <header className="flex items-center gap-4">
         <button type="button" aria-label="Volver" onClick={() => step === 1 ? onBack() : transitionToStep(step - 1)} className="rounded-xl border border-border p-3"><ArrowLeft2 size={18} aria-hidden /></button>
        <div><p className="text-sm text-muted">{design.name}</p><h1 className="font-display text-2xl font-bold">Exportar diseño</h1></div>
      </header>
      <section className="mt-8">
        <h2 className="font-display text-3xl font-bold tracking-tight">{step === 1 ? '¿Cómo quieres usarlo?' : step === 2 ? selectedOption?.title ?? 'Configura tu salida' : 'Revisa tu salida'}</h2>
        <p className="mt-2 text-sm leading-6 text-muted">Opciones de exportación definidas para esta plantilla.</p>
      </section>
      {error && <p role="alert" className="mt-5 rounded-xl border border-ink p-4 text-sm">{error}</p>}
      <div key={`${step}-${configuration?.target ?? 'none'}`} className="screen-transition-forward">
      {isLoadingConfiguration ? <ExportLoadingSkeleton /> : configurationError ? <section className="mt-8 rounded-2xl border border-border p-5" role="alert"><h3 className="font-semibold">No se pudo consultar la configuración</h3><p className="mt-2 text-sm leading-6 text-muted">{configurationError.message}</p>{onRetryConfiguration && <button type="button" onClick={onRetryConfiguration} className={`${buttonClass} mt-3`}>Reintentar consulta</button>}</section> : options.length === 0 ? <section className="mt-8 rounded-2xl border border-border p-5">
        <h3 className="font-semibold">No hay salidas de exportación habilitadas</h3>
        <p className="mt-2 text-sm leading-6 text-muted">Revisa las opciones de exportación de esta plantilla en /admin/editor. No se adivinan tamaños ni capacidades por categoría.</p>
        {onRetryConfiguration && <button type="button" onClick={onRetryConfiguration} className={`${buttonClass} mt-3`}>Volver a consultar</button>}
      </section> : step === 1 ? <div className="mt-8 grid gap-3">{options.map((option) => <button type="button" key={option.id} onClick={() => {
         setConfiguration(createExportConfiguration(capabilities!, option.target)); transitionToStep(2); setError('')
      }} className="flex min-h-28 items-center gap-4 rounded-2xl border border-border p-4 text-left hover:border-ink">
        <span className="rounded-xl bg-purple-soft p-4">{option.target === 'PRINT_PDF' ? <Printer size={22} aria-hidden /> : <ImageIcon size={22} aria-hidden />}</span>
        <span className="flex-1"><strong className="block">{option.title}</strong><span className="mt-2 block text-xs leading-5 text-muted">{option.description}</span></span><ArrowRight size={20} aria-hidden />
      </button>)}</div> : configuration && capabilities && <>
        {step === 2 && <ConfigurationFields configuration={configuration} capabilities={capabilities} onChange={setConfiguration} />}
          {step === 3 && <ExportSummary configuration={configuration} capabilities={capabilities} pageCount={configuration.pages?.length ?? composition.pages.length} />}
         {step === 3 && preparedImages && <section className="mt-6 rounded-2xl border border-border p-5" aria-labelledby="prepared-images-title">
           <h3 id="prepared-images-title" className="font-semibold">{preparedImages.length === 1 ? 'Imagen lista' : `${preparedImages.length} imágenes listas`}</h3>
             {canShareImages && <p className="mt-2 text-sm leading-6 text-muted">Pulsa «Guardar o compartir» y elige la opción de guardar disponible en tu teléfono.</p>}
           <ul className="mt-4 divide-y divide-border">{preparedImages.map((file, index) => <li key={file.name} className="flex items-center justify-between gap-3 py-3 text-sm">
             <span className="min-w-0 break-words">{file.name}{downloadedImages.includes(index) && <span className="block text-xs text-muted">Descarga iniciada</span>}</span>
             <button type="button" disabled={busy} onClick={() => downloadImage(index)} aria-label={`Descargar ${file.name}`} className="shrink-0 rounded-xl border border-border p-3 hover:bg-neutral disabled:opacity-40"><Download size={18} aria-hidden /></button>
           </li>)}</ul>
         </section>}
          {configuration.composition === 'PAGINATED' && composition.pages.length > 0 && <section className="mt-6">
            <h3 className="text-sm font-semibold">{composition.pages.length} {composition.pages.length === 1 ? 'página' : 'páginas'}</h3>
            <p className="mt-2 text-sm text-muted">{configuration.target === 'PRINT_PDF' ? 'Selecciona las páginas que quieres incluir en el PDF.' : 'Selecciona las imágenes que quieres guardar o compartir.'}</p>
            <div className="mt-3 text-sm">
              <span aria-live="polite">{configuration.pages?.length ?? composition.pages.length} de {composition.pages.length} seleccionadas</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{composition.pages.map((page) => {
              const selected = !configuration.pages || configuration.pages.includes(page.index)
              const isLastSelected = selected && (configuration.pages?.length ?? composition.pages.length) === 1
              return <div key={page.index} className={`relative overflow-hidden rounded-xl border p-3 ${selected ? 'border-ink' : 'border-border'}`}>
                <ExportPagePreview page={page} isPrint={configuration.target === 'PRINT_PDF'} title={`Miniatura de página ${page.index + 1}`} />
                <span className="mt-3 flex min-h-6 w-full items-center justify-between gap-2 text-sm">
                  Página {page.index + 1}
                  {selected ? <CheckCircle size={21} weight="Filled" aria-hidden /> : <span className="h-5 w-5 rounded-full border border-border" aria-hidden />}
                </span>
                <button type="button" aria-pressed={selected} aria-label={`Página ${page.index + 1}`} disabled={busy || isLastSelected} title={isLastSelected ? 'Debe quedar al menos una página seleccionada' : undefined} className="absolute inset-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-creative-purple" onClick={() => {
                  const current = configuration.pages ?? composition.pages.map((entry) => entry.index)
                  const pages = selected ? current.filter((index) => index !== page.index) : [...current, page.index].sort((a, b) => a - b)
                  if (pages.length) setConfiguration({ ...configuration, pages })
                }} />
              </div>
           })}</div>
         </section>}
        {!valid && <p role="alert" className="mt-4 text-sm">Las medidas, forma o composición no son válidas. En una hoja repetible debe caber al menos una pieza (máximo 1.000).</p>}
         {blocker && <p className="mt-5 rounded-xl bg-neutral p-4 text-sm leading-6">{blocker}</p>}
         {fitWarning && <p className="mt-5 rounded-xl bg-neutral p-4 text-sm leading-6">{fitWarning}</p>}
      </>}
      </div>
      {!isLoadingConfiguration && !configurationError && step > 1 && configuration && <div className="fixed inset-x-0 bottom-0 z-20 bg-paper p-0 shadow-[0_-4px_16px_rgba(17,17,17,0.08)]" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
        <div className="mx-auto flex max-w-5xl overflow-hidden">
          <button type="button" disabled={!valid || busy || (step === 3 && (Boolean(blocker) || Boolean(preparedImages && !canShareImages && nextImage < 0)))} onClick={() => step === 2 ? transitionToStep(3) : void download()} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-2 bg-ink px-3 text-sm font-bold text-paper transition hover:bg-ink/85 disabled:opacity-40 sm:px-5">
             {step === 2 ? 'Continuar' : <><span className="flex h-6 w-6 items-center justify-center rounded-full bg-acid-green text-ink">{canShareImages ? <Share size={16} aria-hidden /> : <Download size={16} aria-hidden />}</span>{configuration.target === 'PRINT_PDF' || !preparedImages ? 'Descargar' : canShareImages ? 'Guardar o compartir' : nextImage < 0 ? 'Descargas iniciadas' : preparedImages.length === 1 ? 'Descargar imagen' : `Descargar ${nextImage + 1} de ${preparedImages.length}`}</>}
          </button>
          <button type="button" disabled={!valid || busy || Boolean(composition.error || selectionError)} onClick={() => onViewPreview(configuration)} className="flex h-14 w-28 shrink-0 items-center justify-center gap-1.5 border-0 bg-paper px-2 text-sm font-medium text-ink underline underline-offset-4 transition hover:bg-neutral disabled:opacity-40 sm:w-32"><span>Ver</span><ArrowRight size={17} aria-hidden /></button>
        </div>
      </div>}
       {busy && <LoadingBackdrop label={progress} onCancel={sharing ? undefined : () => activeExport.current?.abort()} />}
    </div>
  </main>
}

function ExportLoadingSkeleton() {
  return <section className="mt-8 grid gap-6" aria-busy="true" aria-label="Cargando opciones de exportación">
    <div className="h-4 w-36 animate-pulse rounded bg-neutral" />
    {[1, 2, 3].map((item) => <div key={item} className="flex min-h-28 items-center gap-4 rounded-2xl border border-border p-4">
      <div className="h-14 w-14 animate-pulse rounded-xl bg-neutral" />
      <div className="grid flex-1 gap-3"><div className="h-4 w-40 animate-pulse rounded bg-neutral" /><div className="h-3 w-64 max-w-full animate-pulse rounded bg-neutral" /></div>
      <div className="h-5 w-5 animate-pulse rounded-full bg-neutral" />
    </div>)}
  </section>
}

function ConfigurationFields({ configuration: config, capabilities, onChange }: { configuration: DesignExportConfiguration; capabilities: TemplateExportConfiguration; onChange: (value: DesignExportConfiguration) => void }) {
  const update = (change: Partial<DesignExportConfiguration>) => onChange({ ...config, ...change,
    ...(change.composition && change.composition !== 'REPEATED_GRID' ? { quantity: undefined } : {}),
    pages: change.pagesPerSheet !== undefined ? config.pages : undefined,
    ...(change.composition ? { pagesPerSheet: change.composition === 'PAGINATED' ? config.pagesPerSheet : 1 as const,
      printTextLayout: config.target === 'PRINT_PDF' && change.composition === 'PAGINATED' ? config.printTextLayout ?? 'ORIGINAL' : undefined } : {}),
    ...(change.composition === 'PAGINATED' ? { shape: 'RECTANGLE' as const } : {}),
    ...(change.composition === 'TABLE_TENT' && capabilities.print?.tableTent ? {
      orientation: 'ORIGINAL' as const, shape: 'RECTANGLE' as const,
      tableTent: config.tableTent ?? { baseMm: capabilities.print.tableTent.base.value, glueTabMm: capabilities.print.tableTent.glueTab.value,
        foldMarks: capabilities.print.tableTent.foldMarks !== 'OFF', fillSheet: false },
    } : {}) })
  const print = capabilities.print
  if (config.target === 'SOCIAL') return <section className="mt-8">
    {capabilities.pagination?.social && <DigitalLayout value={config.composition} onChange={(composition) => update({ composition })} />}
    <h3 className="mb-3 font-semibold">Red y formato</h3>
    <div className="grid gap-3 sm:grid-cols-2">{SOCIAL_PROFILES.filter((profile) => profile.id !== 'TIKTOK_STORY' && capabilities.social[profile.placement]).map((profile) => {
      const selected = config.socialProfileId === profile.id
      return <button type="button" key={profile.id} aria-pressed={selected} onClick={() => update({ socialProfileId: profile.id })} className={`flex items-center gap-3 rounded-xl border bg-paper p-4 text-left transition ${selected ? 'border-ink' : 'border-border hover:border-ink'}`}>
        <SocialIcon profileId={profile.id} />
        <span className="min-w-0 flex-1"><span className="block text-sm font-medium">{profile.name}</span><span className="mt-1 block text-xs text-muted">{profile.widthPx} × {profile.heightPx} px</span></span>
        {selected && <CheckCircle size={21} weight="Filled" className="shrink-0 text-ink" aria-label="Seleccionado" />}
      </button>
    })}</div>
  </section>
  const sizes = config.target === 'PRINT_PDF' ? print!.sizes : capabilities.image!.sizes
  return <section className="mt-8 grid gap-6">
    {config.target === 'PRINT_PDF' && print && <>
      {print.layouts.length > 1 && <OptionCards label="Composición" value={config.composition} onChange={(composition) => update({ composition: composition as typeof config.composition })} options={print.layouts.map((layout) => [layout, layout === 'TABLE_TENT' ? 'Hablador triangular · dos caras iguales' : layout === 'SINGLE_PAGE' ? 'Pieza única · un diseño en el PDF' : layout === 'PAGINATED' ? 'Documento paginado' : print.flatArtwork ? 'Pliegos · cantidad exacta' : 'Repetible · llenar una hoja'])} />}
      {config.composition === 'PAGINATED' && <div className="grid gap-3">
        <OptionCards label="Distribución del texto" value={config.printTextLayout ?? 'ORIGINAL'} onChange={(printTextLayout) => update({ printTextLayout: printTextLayout as 'COMPACT' | 'ORIGINAL' })} options={[['ORIGINAL', 'Original · conservar espacios'], ['COMPACT', 'Compacto · ahorrar papel']]} />
      </div>}
      {config.composition === 'PAGINATED' && <OptionCards label="Páginas por hoja" value={String(config.pagesPerSheet ?? 1)} onChange={(count) => update({ pagesPerSheet: Number(count) as 1 | 2 | 4 })} options={[['1', '1 página por hoja'], ['2', '2 páginas por hoja'], ['4', '4 páginas por hoja']]} />}
      {print.orientations.length > 1 && config.composition !== 'TABLE_TENT' && config.width !== config.height && <OptionCards label="Orientación" value={config.orientation} onChange={(orientation) => update({ orientation: orientation as typeof config.orientation })} options={print.orientations.map((orientation) => [orientation, { ORIGINAL: 'Conservar medidas', PORTRAIT: 'Vertical', LANDSCAPE: 'Horizontal' }[orientation]])} />}
      {!['PAGINATED', 'TABLE_TENT'].includes(config.composition) && print.shapes.length > 1 && <OptionCards label="Forma" value={config.shape} onChange={(shape) => update({ shape: shape as typeof config.shape })} options={print.shapes.map((shape) => [shape, { RECTANGLE: 'Rectangular', SQUARE: 'Cuadrada', CIRCLE: 'Circular', ROUNDED: 'Redondeada' }[shape]])} />}
    </>}
    {config.target === 'IMAGE' && <>
      {capabilities.pagination?.image && <DigitalLayout value={config.composition} onChange={(composition) => update({ composition })} />}
      <OptionCards label="Tipo de imagen" value={config.imageFormat} onChange={(imageFormat) => update({ imageFormat: imageFormat as typeof config.imageFormat })} options={capabilities.image!.formats.map((format) => [format, format])} />
    </>}
    <SizeFields configuration={config} sizes={sizes} unit={config.target === 'PRINT_PDF' ? 'mm' : 'px'} onChange={onChange} />
    {config.target === 'PRINT_PDF' && config.composition === 'TABLE_TENT' && print?.tableTent && config.tableTent && <>
      <p className="text-sm leading-6 text-muted">Las medidas anteriores son de una cara. El PDF construye ambas caras iguales, base y pestaña sin impresión a escala 1:1.</p>
      {([['base', 'baseMm', 'Base de apoyo'], ['glueTab', 'glueTabMm', 'Pestaña de pegado']] as const).map(([setting, field, label]) => <label key={field} className="grid gap-2 text-sm font-semibold">{label} (mm)
        <input className={fieldClass} type="number" step={0.1} disabled={!print.tableTent![setting].allowCustom}
          min={print.tableTent![setting].min} max={print.tableTent![setting].max} value={config.tableTent![field]}
          onChange={(event) => update({ tableTent: { ...config.tableTent!, [field]: Number(event.target.value) } })} />
      </label>)}
      <OptionCards label="Papel de impresión" value={config.sheetSizeId} onChange={(sheetSizeId) => update({ sheetSizeId })} options={print.sheet.sizes.map((size) => [size.id, `${size.name} · ${size.width} × ${size.height} mm`])} />
      {print.tableTent.foldMarks === 'OPTIONAL' && <label className="flex gap-3 text-sm"><input type="checkbox" checked={config.tableTent.foldMarks} onChange={(event) => update({ tableTent: { ...config.tableTent!, foldMarks: event.target.checked } })} />Incluir marcas exteriores de hendido</label>}
      <div className="flex items-center justify-between gap-4 border-t border-border py-4">
        <div><p className="text-sm font-semibold">Llenar el papel con copias del hablador</p><p className="mt-1 text-xs text-muted">Sin reducir su tamaño.</p></div>
        <button type="button" role="switch" aria-checked={config.tableTent.fillSheet} aria-label="Llenar el papel con copias del hablador" onClick={() => update({ tableTent: { ...config.tableTent!, fillSheet: !config.tableTent!.fillSheet } })}
          className={`relative h-6 w-11 shrink-0 rounded-full p-0.5 transition ${config.tableTent.fillSheet ? 'bg-creative-purple' : 'bg-border'}`}>
          <span className={`block h-5 w-5 rounded-full bg-paper shadow-sm transition-transform ${config.tableTent.fillSheet ? 'translate-x-5' : ''}`} />
        </button>
      </div>
    </>}
    {config.target === 'PRINT_PDF' && print && <>
      {print.cropMarks === 'OPTIONAL' && <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={config.cropMarks} onChange={(event) => update({ cropMarks: event.target.checked })} />Incluir marcas exteriores de corte</label>}
      <p className="text-sm text-muted">Sangrado: {formatMillimeters(print.bleedMm)} por lado · Zona segura: {formatMillimeters(print.safeZoneMm)} · Objetivo: {print.rasterDpi} ppp</p>
      {config.composition === 'REPEATED_GRID' && <>
        <OptionCards label="Hoja de repetición" value={config.sheetSizeId} onChange={(sheetSizeId) => update({ sheetSizeId })} options={print.sheet.sizes.map((size) => [size.id, `${size.name} · ${size.width} × ${size.height} mm`])} />
        <p className="text-sm font-semibold">{getExportGrid(config, capabilities).count} piezas por hoja · Margen {print.sheet.marginMm} mm · Separación {print.sheet.gapMm} mm</p>
        {print.flatArtwork && <label className="grid gap-2 text-sm font-semibold">Cantidad exacta de piezas
          <input className={fieldClass} type="number" min={1} max={10000} step={1} value={config.quantity ?? getExportGrid(config, capabilities).count}
            onChange={(event) => update({ quantity: Number(event.target.value) })} />
          <span className="text-xs font-normal text-muted">La última hoja deja espacios vacíos; no añade copias sobrantes. Máximo 100 hojas.</span>
        </label>}
      </>}
      {print.flatArtwork && <>
        <OptionCards label="Acabado solicitado a la imprenta" value={config.finish ?? print.flatArtwork.finishes[0]} onChange={(finish) => update({ finish: finish as typeof config.finish })}
          options={print.flatArtwork.finishes.map((finish) => [finish, finish === 'KISS_CUT' ? 'Medio corte · conserva el soporte' : 'Corte completo · piezas individuales'])} />
      </>}
    </>}
  </section>
}

function SizeFields({ configuration: config, sizes, unit, onChange }: { configuration: DesignExportConfiguration; sizes: ExportSizeOptions; unit: string; onChange: (value: DesignExportConfiguration) => void }) {
  return <div className="grid gap-3">
    <OptionCards label={unit === 'mm' ? 'Tamaño terminado de la pieza' : 'Tamaño del lienzo'} value={config.sizeId} options={[...sizes.presets.map((size): [string, string] => [size.id, `${size.name} · ${size.width} × ${size.height} ${unit}`]), ...(sizes.allowCustom ? [['CUSTOM', 'Personalizado'] as [string, string]] : [])]} onChange={(sizeId) => {
      const size = sizes.presets.find((entry) => entry.id === sizeId)
      onChange({ ...config, sizeId, width: size?.width ?? config.width, height: size?.height ?? config.height, pages: undefined })
    }} />
    {config.sizeId === 'CUSTOM' && <div className="grid grid-cols-2 gap-3">
      {(['width', 'height'] as const).map((key) => <label key={key} className="grid gap-2 text-sm font-semibold">{key === 'width' ? 'Ancho' : 'Alto'} ({unit})
        <input className={fieldClass} type="number" step={unit === 'px' ? 1 : 0.1} min={sizes.min} max={sizes.max} value={config[key] || ''} onChange={(event) => onChange({ ...config, [key]: Number(event.target.value), pages: undefined })} />
      </label>)}
    </div>}
  </div>
}

function DigitalLayout({ value, onChange }: { value: string; onChange: (value: 'PAGINATED' | 'SINGLE_PAGE') => void }) {
  return <div className="mb-6"><OptionCards label="Composición" value={value} options={[['PAGINATED', 'Por páginas'], ['SINGLE_PAGE', 'Imagen completa · ajustar al lienzo']]} onChange={(next) => onChange(next as 'PAGINATED' | 'SINGLE_PAGE')} /></div>
}

function OptionCards({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return <fieldset className="grid gap-4">
    <legend className="text-sm font-semibold">{label}</legend>
    <div className="mt-1 grid gap-3">
      {options.map(([id, text]) => {
        const selected = value === id
        return <button key={id} type="button" aria-pressed={selected} onClick={() => onChange(id)} className={`flex min-h-12 items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${selected ? 'border-ink bg-neutral font-semibold' : 'border-border bg-paper hover:border-ink'}`}>
          <span>{text}</span>
          {selected && <CheckCircle size={21} weight="Filled" className="shrink-0 text-ink" aria-label="Seleccionado" />}
        </button>
      })}
    </div>
  </fieldset>
}

function SocialIcon({ profileId }: { profileId: string }) {
  if (profileId.startsWith('WHATSAPP')) return <WhatsappIcon size={32} aria-hidden />
  if (profileId.startsWith('FACEBOOK')) return <FacebookIcon size={32} aria-hidden />
  if (profileId.startsWith('INSTAGRAM')) return <img src={instagramLogo} alt="" aria-hidden className="h-8 w-8" />
  return null
}

export function ExportSummary({ configuration: config, capabilities, pageCount }: { configuration: DesignExportConfiguration; capabilities: TemplateExportConfiguration; pageCount?: number }) {
  if (config.target === 'PRINT_PDF' && capabilities.print?.flatArtwork) {
    if (!validateExportConfiguration(config, capabilities)) return <p role="alert" className="mt-8 text-sm">Revisa las medidas y cantidad. La pieza debe caber a escala 1:1.</p>
    const print = capabilities.print, g = flatPrintGeometry(config.width, config.height, config.shape, print.bleedMm, print.safeZoneMm, print.flatArtwork!.cornerRadiusMm)
    const grid = config.composition === 'REPEATED_GRID' ? getExportGrid(config, capabilities) : null
    const quantity = grid ? config.quantity ?? grid.count : 1
    return <section className="mt-8 rounded-2xl border border-border p-5">
      <h3 className="font-semibold">Resumen de impresión a tamaño real</h3>
      <p className="mt-3 text-sm">Corte: {config.shape === 'CIRCLE' ? `Ø ${config.width}` : `${config.width} × ${config.height}`} mm{config.shape === 'ROUNDED' ? ` · Radio ${print.flatArtwork!.cornerRadiusMm} mm` : ''}</p>
      <p className="mt-2 text-sm">Arte con sangrado: {g.bleed.width} × {g.bleed.height} mm · Sangrado {print.bleedMm} mm por lado</p>
      <p className="mt-2 text-sm">{quantity} {quantity === 1 ? 'pieza' : 'piezas'}{grid ? ` · ${Math.ceil(quantity / grid.count)} hojas de ${grid.width} × ${grid.height} mm · Hasta ${grid.count} por hoja` : ' · PDF individual para imprenta'}</p>
      <p className="mt-2 text-sm">{(config.finish ?? print.flatArtwork!.finishes[0]) === 'KISS_CUT' ? 'Medio corte' : 'Corte completo'} · Borde de corte negro discontinuo{config.cropMarks ? ' · Marcas exteriores' : ''}</p>
    </section>
  }
  if (config.target === 'PRINT_PDF' && config.composition === 'TABLE_TENT') {
    if (!validateExportConfiguration(config, capabilities)) return <p role="alert" className="mt-8 text-sm">Revisa las medidas, base, pestaña y papel del hablador. Debe caber completo a escala 1:1.</p>
    const g = tableTentGeometry(config, capabilities)
    return <section className="mt-8 rounded-2xl border border-border p-5"><h3 className="font-semibold">Resumen del hablador triangular</h3>
      <p className="mt-3 text-sm">Cara: {g.width} × {g.faceHeight} mm · Molde al corte: {g.width} × {g.height} mm</p>
      <p className="mt-2 text-sm">Papel: {g.sheet.width} × {g.sheet.height} mm · {g.count} {g.count === 1 ? 'hablador' : 'habladores'} · Escala 1:1</p>
      <p className="mt-2 text-xs text-muted">Base {g.base} mm · Pestaña sin impresión {g.tab} mm · Sangrado {capabilities.print!.bleedMm} mm · {config.tableTent?.foldMarks ? 'Con hendido exterior' : 'Sin marcas de hendido'}</p>
    </section>
  }
  const size = getExportDimensions(config)
  const count = config.target === 'PRINT_PDF' ? config.pagesPerSheet ?? 1 : 1
  const padding = config.target === 'PRINT_PDF' ? capabilities.print!.bleedMm + (config.cropMarks ? 5 : 0) : 0
  const sheet = count > 1 ? getPrintSheetLayout(size.width + 2 * padding, size.height + 2 * padding, count) : null
  return <section className="mt-8 rounded-2xl border border-border p-5">
    <h3 className="font-semibold">Resumen de salida</h3>
    <p className="mt-3 text-sm">{sheet ? `${sheet.width} × ${sheet.height} mm por hoja` : `${size.width} × ${size.height} ${config.target === 'PRINT_PDF' ? 'mm terminados' : 'px'}`} · {config.target === 'PRINT_PDF' ? 'Descarga directa de PDF' : config.imageFormat}</p>
    {config.target === 'PRINT_PDF' && <p className="mt-2 text-sm text-muted">{config.composition === 'REPEATED_GRID' ? `${getExportGrid(config, capabilities).count} piezas en una hoja` : config.composition === 'PAGINATED' ? 'Documento multipágina' : 'Una pieza en una página'} · {config.cropMarks ? 'Con marcas de corte' : 'Sin marcas de corte'}</p>}
    {sheet && <>
      <p className="mt-2 text-sm">{pageCount !== undefined ? `${pageCount} ${pageCount === 1 ? 'página seleccionada' : 'páginas seleccionadas'} · ${Math.ceil(pageCount / count)} ${Math.ceil(pageCount / count) === 1 ? 'hoja' : 'hojas'} · ` : ''}{count} páginas por hoja</p>
    </>}
  </section>
}
