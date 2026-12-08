import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft2, ArrowRight, At, CheckCircle, ChevronDown, Globe, ImagePlus, Phone, Search, Store, Trash } from 'reicon-react'
import { HexColorInput, HexColorPicker } from 'react-colorful'
import { BusinessMode } from '@/data/enums/BusinessMode'
import type { BusinessColor, BusinessProfile, BusinessProfileDraft, BusinessSchedule, BusinessVisualResource } from '@/data/entities/BusinessProfile'
import type { BusinessFont } from '@/data/entities/BusinessFont'
import type { FontPage } from '@/data/repositories/FontRepository'
import type { BusinessType } from '@/data/entities/BusinessType'
import { contrastTextColor } from '@/helpers/imageTone'
import { extractLogoColors } from '@/helpers/logoColors'
import { buildGoogleFontStylesheetUrl } from '@/helpers/designDocument'
import { Button } from '@/ui/components/Button'
import { FullSheetMenu } from '@/ui/components/FullSheetMenu'
import { Input } from '@/ui/components/Input'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import { ValidatedInput } from '@/ui/components/ValidatedInput'
import { useDebounce } from '@/ui/hooks/useDebounce'
import { useImageTone } from '@/ui/hooks/useImageTone'
import { useKeyboardInset } from '@/ui/hooks/useKeyboardInset'
import facebookLogo from '@/assets/social/facebook.svg'
import instagramLogo from '@/assets/social/instagram.svg'
import tiktokLogo from '@/assets/social/tiktok.svg'
import whatsappLogo from '@/assets/social/whatsapp.svg'

type Step = 1 | 2 | 3
type SaveBusinessProfile = (draft: BusinessProfileDraft) => Promise<BusinessProfile>
type DeleteBusinessLogo = (resourceId: string) => Promise<BusinessProfile>
type LoadFonts = (search: string, page: number, pageSize: number) => Promise<FontPage>

const steps = ['Información', 'Identidad visual', 'Contacto y ubicación']
const dayNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const timeOptions = ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00']
const defaultColors = ['#A3F52B', '#111111', '#FFFFFF']

function createDraft(profile: BusinessProfile): BusinessProfileDraft {
  const colors = [...profile.visualIdentity.colors].sort((left, right) => left.order - right.order)
  const requiredColors: BusinessColor[] = defaultColors.map((fallback, index) => colors[index] ?? {
    id: `default-color-${index}`,
    value: fallback,
    isPrimary: index === 0,
    order: index,
  })
  const extraColors = colors.slice(defaultColors.length).map((color, index) => ({ ...color, order: index + defaultColors.length }))

  return {
    name: profile.name,
    activity: profile.activity,
    slogan: profile.slogan,
    description: profile.description,
    businessMode: profile.businessMode,
    whatsapp: profile.whatsapp,
    instagram: profile.instagram,
    facebook: profile.facebook,
    tiktok: profile.tiktok,
    phone: profile.phone,
    email: profile.email,
    website: profile.website,
    address: profile.address,
    schedules: profile.schedules,
    visualIdentity: {
      colors: [...requiredColors, ...extraColors],
        logoUrl: profile.visualIdentity.logoUrl,
       typography: profile.visualIdentity.typography,
       logoFiles: [],
      logoResources: profile.resources.filter((resource) => resource.type === 'LOGO'),
    },
  }
}

function updateSchedule(schedules: BusinessSchedule[], dayOfWeek: number, changes: Partial<BusinessSchedule>): BusinessSchedule[] {
  return schedules.map((schedule) => schedule.dayOfWeek === dayOfWeek ? { ...schedule, ...changes } : schedule)
}

export function BusinessProfileEditPage({ profile, loadFonts, businessTypes, isBusinessTypesLoading, onBack, onComplete, onSave, onDeleteLogo }: { profile: BusinessProfile; loadFonts: LoadFonts; businessTypes: BusinessType[]; isBusinessTypesLoading: boolean; onBack: () => void; onComplete: () => void; onSave: SaveBusinessProfile; onDeleteLogo: DeleteBusinessLogo }) {
  useKeyboardInset()
  const [draft, setDraft] = useState(() => createDraft(profile))
  const [step, setStep] = useState<Step>(1)
  const [showSummary, setShowSummary] = useState(false)
  const [previewFonts, setPreviewFonts] = useState(profile.availableFonts)
  const [showActivitySheet, setShowActivitySheet] = useState(false)
  const [showScheduleSheet, setShowScheduleSheet] = useState<number | null>(null)
  const [showBusinessModeSheet, setShowBusinessModeSheet] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [transitionDirection, setTransitionDirection] = useState<'forward' | 'backward'>('forward')
  const hasChanges = useRef(false)
  const isFinalizing = useRef(false)
  const onSaveRef = useRef(onSave)
  const debouncedDraft = useDebounce(draft, 700)
  useEffect(() => {
    onSaveRef.current = onSave
  }, [onSave])

  const updateDraft = (changes: Partial<BusinessProfileDraft>) => {
    hasChanges.current = true
    setDraft((current) => ({ ...current, ...changes }))
  }
  const updateVisual = (changes: Partial<BusinessProfileDraft['visualIdentity']>) => {
    hasChanges.current = true
    setDraft((current) => ({ ...current, visualIdentity: { ...current.visualIdentity, ...changes } }))
  }

  useEffect(() => {
    if (!hasChanges.current || isFinalizing.current) return
    setIsSaving(true)
    setSaveError(null)
    void onSaveRef.current(debouncedDraft)
      .then((savedProfile) => {
        if (debouncedDraft.visualIdentity.logoFiles.length > 0) {
          setDraft((current) => ({
            ...current,
            visualIdentity: {
              ...current.visualIdentity,
              logoUrl: savedProfile.visualIdentity.logoUrl,
              logoFiles: [],
              logoResources: savedProfile.resources.filter((resource) => resource.type === 'LOGO'),
            },
          }))
        }
      })
      .catch((error: unknown) => setSaveError(error instanceof Error ? error.message : 'No se pudieron guardar los cambios'))
      .finally(() => setIsSaving(false))
  }, [debouncedDraft])

  const goBack = () => {
    if (showSummary) {
      setTransitionDirection('backward')
      setShowSummary(false)
      setStep(3)
    } else if (step > 1) {
      setTransitionDirection('backward')
      setStep((current) => (current - 1) as Step)
    } else {
      if (!hasChanges.current) {
        onBack()
        return
      }
      isFinalizing.current = true
      setIsSaving(true)
      void onSave(draft)
        .then((savedProfile) => {
          hasChanges.current = false
          setDraft((current) => ({
            ...current,
            visualIdentity: {
              ...current.visualIdentity,
              logoUrl: savedProfile.visualIdentity.logoUrl,
              logoFiles: [],
              logoResources: savedProfile.resources.filter((resource) => resource.type === 'LOGO'),
            },
          }))
          onBack()
        })
        .catch((error: unknown) => {
          isFinalizing.current = false
          setSaveError(error instanceof Error ? error.message : 'No se pudieron guardar los cambios')
        })
        .finally(() => setIsSaving(false))
    }
  }
  const continueStep = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    if (step < 3) {
      setTransitionDirection('forward')
      setStep((current) => (current + 1) as Step)
    } else {
      setTransitionDirection('forward')
      setShowSummary(true)
    }
  }
  const finishSummary = () => {
    isFinalizing.current = true
    setIsUpdating(true)
    setSaveError(null)
    void onSave(draft)
      .then((savedProfile) => {
        hasChanges.current = false
        setDraft((current) => ({
          ...current,
          visualIdentity: {
            ...current.visualIdentity,
            logoUrl: savedProfile.visualIdentity.logoUrl,
            logoFiles: [],
            logoResources: savedProfile.resources.filter((resource) => resource.type === 'LOGO'),
          },
        }))
        onComplete()
      })
      .catch((error: unknown) => {
        isFinalizing.current = false
        setSaveError(error instanceof Error ? error.message : 'No se pudieron guardar los cambios')
      })
      .finally(() => setIsUpdating(false))
  }
  return (
    <>
      <main className="min-h-screen bg-paper px-4 pb-36 pt-5 text-ink sm:px-8 sm:pt-8">
        {isUpdating && <LoadingBackdrop label="Actualizando negocio" />}
        <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between">
          <button type="button" onClick={goBack} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5">
            <ArrowLeft2 size={20} weight="Outline" aria-hidden />
          </button>
          {!showSummary && <span className="text-sm text-muted">Paso {step} de 3</span>}
          {showSummary && <span className="text-sm text-muted">Resumen</span>}
          <span className="sr-only" role="status" aria-live="polite">{isSaving ? 'Guardando cambios' : ''}</span>
        </header>
        {!showSummary && <Progress current={step} />}
        <div key={showSummary ? 'summary' : `step-${step}`} className={transitionDirection === 'forward' ? 'screen-transition-forward' : 'screen-transition-backward'}>
          {showSummary ? (
            <>
               <Summary draft={draft} fonts={previewFonts} onEdit={(targetStep) => { setTransitionDirection('backward'); setShowSummary(false); setStep(targetStep) }} />
              {saveError && <p className="mt-4 text-sm text-red-700" role="alert">{saveError}</p>}
            </>
          ) : (
            <>
               {step === 1 && <BusinessDetails draft={draft} businessTypes={businessTypes} onChange={updateDraft} onActivityClick={() => setShowActivitySheet(true)} />}
                {step === 2 && <VisualIdentity draft={draft} fonts={previewFonts} loadFonts={loadFonts} onFontsChange={setPreviewFonts} onChange={updateVisual} onDeleteLogo={onDeleteLogo} />}
              {step === 3 && <ContactDetails draft={draft} onChange={updateDraft} onBusinessModeClick={() => setShowBusinessModeSheet(true)} onScheduleClick={(day) => setShowScheduleSheet(day)} />}
            </>
          )}
        </div>
        </div>
        {!showSummary && (
          <div className="fixed inset-x-0 z-20 m-0 bg-paper p-0 shadow-[0_-4px_16px_rgba(17,17,17,0.08)]" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
            <div className="mx-auto max-w-3xl m-0 p-0">
              <div className="flex items-stretch">
                <Button type="button" onClick={continueStep} className="no-focus-ring m-0 flex-1 rounded-none py-3.5" style={{ borderRadius: 0 }}>Continuar</Button>
                {(step === 2 || step === 3) && <Button type="button" variant="ghost" onClick={continueStep} className="no-focus-ring m-0 w-28 rounded-none py-3.5 underline underline-offset-4" style={{ borderRadius: 0 }}><span className="flex items-center justify-center gap-1.5">Omitir <ArrowRight size={16} weight="Outline" aria-hidden /></span></Button>}
              </div>
            </div>
          </div>
        )}
        {showSummary && (
          <div className="fixed inset-x-0 z-20 m-0 bg-paper p-0 shadow-[0_-4px_16px_rgba(17,17,17,0.08)]" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
            <div className="mx-auto max-w-3xl m-0 p-0">
               <Button type="button" onClick={finishSummary} disabled={isUpdating || isSaving} className="no-focus-ring m-0 w-full rounded-none py-3.5" style={{ borderRadius: 0 }}>
                 {isSaving ? 'Guardando cambios...' : 'Actualizar negocio'}
              </Button>
            </div>
          </div>
        )}
         {showActivitySheet && <ActivitySheet activities={businessTypes} isLoading={isBusinessTypesLoading} selected={draft.activity} onClose={() => setShowActivitySheet(false)} onSelect={(value) => { updateDraft({ activity: value }); setShowActivitySheet(false) }} />}
        {showScheduleSheet !== null && <ScheduleSheet schedule={draft.schedules.find((item) => item.dayOfWeek === showScheduleSheet) ?? draft.schedules[0]} onClose={() => setShowScheduleSheet(null)} onSave={(openTime, closeTime) => { updateDraft({ schedules: updateSchedule(draft.schedules, showScheduleSheet, { openTime, closeTime, open: true }) }) }} />}
        {showBusinessModeSheet && <BusinessModeSheet selected={draft.businessMode} onClose={() => setShowBusinessModeSheet(false)} onSelect={(value) => { updateDraft({ businessMode: value }); setShowBusinessModeSheet(false) }} />}
      </main>
    </>
  )
}

export function BusinessSectionEditor({ profile, step, loadFonts, businessTypes, isBusinessTypesLoading, onBack, onSave, onDeleteLogo }: { profile: BusinessProfile; step: Step; loadFonts: LoadFonts; businessTypes: BusinessType[]; isBusinessTypesLoading: boolean; onBack: () => void; onSave: SaveBusinessProfile; onDeleteLogo?: DeleteBusinessLogo }) {
  const [draft, setDraft] = useState(() => createDraft(profile))
  const [showActivitySheet, setShowActivitySheet] = useState(false)
  const [showScheduleSheet, setShowScheduleSheet] = useState<number | null>(null)
  const [showBusinessModeSheet, setShowBusinessModeSheet] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const hasChanges = useRef(false)
  const isFinalizing = useRef(false)
  const onSaveRef = useRef(onSave)
  const debouncedDraft = useDebounce(draft, 700)
  useEffect(() => {
    onSaveRef.current = onSave
  }, [onSave])
  const updateDraft = (changes: Partial<BusinessProfileDraft>) => {
    hasChanges.current = true
    setDraft((current) => ({ ...current, ...changes }))
  }
  const updateVisual = (changes: Partial<BusinessProfileDraft['visualIdentity']>) => {
    hasChanges.current = true
    setDraft((current) => ({ ...current, visualIdentity: { ...current.visualIdentity, ...changes } }))
  }

  useEffect(() => {
    if (!hasChanges.current || isFinalizing.current) return
    setIsSaving(true)
    setSaveError(null)
    void onSaveRef.current(debouncedDraft)
      .then((savedProfile) => {
        if (debouncedDraft.visualIdentity.logoFiles.length > 0) {
          setDraft((current) => ({
            ...current,
            visualIdentity: {
              ...current.visualIdentity,
              logoUrl: savedProfile.visualIdentity.logoUrl,
              logoFiles: [],
              logoResources: savedProfile.resources.filter((resource) => resource.type === 'LOGO'),
            },
          }))
        }
      })
      .catch((error: unknown) => setSaveError(error instanceof Error ? error.message : 'No se pudieron guardar los cambios'))
      .finally(() => setIsSaving(false))
  }, [debouncedDraft])

  const handleBack = () => {
    if (!hasChanges.current) {
      onBack()
      return
    }
    isFinalizing.current = true
    setIsSaving(true)
    void onSave(draft)
      .then((savedProfile) => {
        hasChanges.current = false
        setDraft((current) => ({
          ...current,
          visualIdentity: {
            ...current.visualIdentity,
            logoUrl: savedProfile.visualIdentity.logoUrl,
            logoFiles: [],
            logoResources: savedProfile.resources.filter((resource) => resource.type === 'LOGO'),
          },
        }))
        onBack()
      })
      .catch((error: unknown) => {
        isFinalizing.current = false
        setSaveError(error instanceof Error ? error.message : 'No se pudieron guardar los cambios')
      })
      .finally(() => setIsSaving(false))
  }

  return (
    <>
      <main className="screen-transition-forward min-h-screen bg-paper px-4 pb-8 pt-5 text-ink sm:px-8 sm:pt-8">
        <div className="mx-auto max-w-3xl">
        <header className="flex items-center gap-4">
          <button type="button" onClick={handleBack} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={18} weight="Outline" aria-hidden /></button>
          <h1 className="text-2xl font-bold tracking-[-0.04em]">{step === 1 ? 'Información del negocio' : step === 2 ? 'Identidad visual' : 'Contacto comercial'}</h1>
          <span className="sr-only" role="status" aria-live="polite">{isSaving ? 'Guardando cambios' : ''}</span>
        </header>
        <div className="mt-2">
           {step === 1 && <BusinessDetails draft={draft} businessTypes={businessTypes} onChange={updateDraft} onActivityClick={() => setShowActivitySheet(true)} />}
           {step === 2 && <VisualIdentity draft={draft} fonts={profile.availableFonts} loadFonts={loadFonts} onChange={updateVisual} onDeleteLogo={onDeleteLogo} />}
          {step === 3 && <ContactDetails draft={draft} onChange={updateDraft} onBusinessModeClick={() => setShowBusinessModeSheet(true)} onScheduleClick={(day) => setShowScheduleSheet(day)} />}
        </div>
        {saveError && <p className="mt-4 text-sm text-red-700" role="alert">{saveError}</p>}
        </div>
         {showActivitySheet && <ActivitySheet activities={businessTypes} isLoading={isBusinessTypesLoading} selected={draft.activity} onClose={() => setShowActivitySheet(false)} onSelect={(value) => { updateDraft({ activity: value }); setShowActivitySheet(false) }} />}
        {showScheduleSheet !== null && <ScheduleSheet schedule={draft.schedules.find((item) => item.dayOfWeek === showScheduleSheet) ?? draft.schedules[0]} onClose={() => setShowScheduleSheet(null)} onSave={(openTime, closeTime) => { updateDraft({ schedules: updateSchedule(draft.schedules, showScheduleSheet, { openTime, closeTime, open: true }) }) }} />}
        {showBusinessModeSheet && <BusinessModeSheet selected={draft.businessMode} onClose={() => setShowBusinessModeSheet(false)} onSelect={(value) => { updateDraft({ businessMode: value }); setShowBusinessModeSheet(false) }} />}
      </main>
    </>
  )
}

function Progress({ current }: { current: Step }) {
  return <div className="mt-4 flex gap-1.5" aria-label={`Progreso: paso ${current} de 3`}>{steps.map((label, index) => <span key={label} className={`h-1 flex-1 rounded-full ${index < current ? 'bg-acid-green' : 'bg-border'}`} aria-label={label} />)}</div>
}

function BusinessDetails({ draft, businessTypes, onChange, onActivityClick }: { draft: BusinessProfileDraft; businessTypes: BusinessType[]; onChange: (changes: Partial<BusinessProfileDraft>) => void; onActivityClick: () => void }) {
  const [nameTouched, setNameTouched] = useState(false)
  return (
    <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Hablemos de tu negocio.</h1>
      <p className="mt-2 text-sm leading-6 text-muted">Comencemos con la información que identifica lo que haces.</p>
      <div className="mt-5 space-y-4">
        <Field label="Nombre comercial"><ValidatedInput value={draft.name} onChange={(event) => { setNameTouched(true); onChange({ name: event.target.value }) }} placeholder="Ej. Burger House" required valid={draft.name.trim().length > 0} touched={nameTouched} error="Introduce el nombre comercial." /></Field>
        <div className="min-w-0">
          <ActivityField label="Actividad comercial" value={draft.activity} onClick={onActivityClick} />
           <div className="horizontal-scroll mt-2 flex gap-2 overflow-x-auto pb-1">{businessTypes.slice(0, 4).map((type) => <button key={type.id} type="button" onClick={() => onChange({ activity: type.name })} className={`shrink-0 rounded-full px-3 py-1.5 text-xs transition ${draft.activity === type.name ? 'bg-ink text-paper' : 'bg-neutral text-ink hover:bg-neutral/70'}`}>{type.name}</button>)}</div>
        </div>
        <Field label="Eslogan (opcional)"><Input value={draft.slogan} onChange={(event) => onChange({ slogan: event.target.value })} placeholder="Ej. El verdadero sabor artesanal" /></Field>
        <label className="grid gap-2 text-sm font-semibold">Descripción del negocio (opcional)<textarea value={draft.description} onChange={(event) => onChange({ description: event.target.value })} placeholder="Cuéntanos brevemente sobre tu negocio." className="min-h-24 w-full resize-y rounded-xl border border-border px-4 py-3 text-sm font-normal text-ink outline-none placeholder:text-muted/70 focus:border-ink focus:ring-2 focus:ring-acid-green" /></label>
      </div>
    </section>
  )
}

function VisualIdentity({ draft, fonts, loadFonts, onFontsChange, onChange, onDeleteLogo }: { draft: BusinessProfileDraft; fonts: BusinessFont[]; loadFonts: LoadFonts; onFontsChange?: (fonts: BusinessFont[]) => void; onChange: (changes: Partial<BusinessProfileDraft['visualIdentity']>) => void; onDeleteLogo?: DeleteBusinessLogo }) {
  const [filePreviews, setFilePreviews] = useState<string[]>([])
  const [activeColor, setActiveColor] = useState<string | null>(null)
  const [fontRole, setFontRole] = useState<'title' | 'subtitle' | 'body' | null>(null)
  const [previewFonts, setPreviewFonts] = useState(fonts)
  const [selectedLogo, setSelectedLogo] = useState<BusinessVisualResource | null>(null)
  const [logoToDelete, setLogoToDelete] = useState<BusinessVisualResource | null>(null)
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false)
  const [isDeletingLogo, setIsDeletingLogo] = useState(false)
  const [logoDeleteError, setLogoDeleteError] = useState<string | null>(null)
  const [isDetectingColors, setIsDetectingColors] = useState(false)
  const [colorDetectionError, setColorDetectionError] = useState<string | null>(null)
  const colorDetectionRequest = useRef(0)
  useEffect(() => {
    if (draft.visualIdentity.logoFiles.length === 0) {
      setFilePreviews([])
      return
    }
    const objectUrls = draft.visualIdentity.logoFiles.map((file) => URL.createObjectURL(file))
    setFilePreviews(objectUrls)
    return () => objectUrls.forEach((objectUrl) => URL.revokeObjectURL(objectUrl))
  }, [draft.visualIdentity.logoFiles])

  const hasStoredPrimaryLogo = draft.visualIdentity.logoResources.some((resource) => resource.isPrimary) || Boolean(draft.visualIdentity.logoUrl)
  const hasPrimaryLogo = hasStoredPrimaryLogo || draft.visualIdentity.logoFiles.length > 0
  const logos = [
    ...draft.visualIdentity.logoResources.map((resource) => ({ key: resource.id, url: resource.url, label: resource.isPrimary ? 'Principal' : 'Alternativo' })),
    ...filePreviews.map((url, index) => ({ key: `new-logo-${index}`, url, label: !hasStoredPrimaryLogo && index === 0 ? 'Principal' : 'Alternativo' })),
  ]
  const primaryColor = draft.visualIdentity.colors.find((color) => color.isPrimary) ?? draft.visualIdentity.colors[0]
  const previewPrimaryColor = primaryColor?.value || '#A3F52B'
  const previewSecondaryColor = draft.visualIdentity.colors.find((color) => !color.isPrimary)?.value || '#111111'
  const selectedColor = activeColor ? draft.visualIdentity.colors.find((color) => color.id === activeColor) : null
  const updateColor = (id: string, changes: Partial<BusinessColor>) => onChange({ colors: draft.visualIdentity.colors.map((color) => color.id === id ? { ...color, ...changes } : color) })
  const addColor = () => {
    const color: BusinessColor = { id: crypto.randomUUID(), value: '#FFFFFF', isPrimary: false, order: draft.visualIdentity.colors.length }
    onChange({ colors: [...draft.visualIdentity.colors, color] })
    setActiveColor(color.id)
  }
  const removeColor = (id: string) => {
    if (draft.visualIdentity.colors.length <= 3) return
    const remaining = draft.visualIdentity.colors.filter((color) => color.id !== id)
    onChange({ colors: remaining.map((color, index) => ({ ...color, order: index })) })
    setActiveColor(null)
  }
  const detectPrimaryLogoColors = async (file: File) => {
    const requestId = colorDetectionRequest.current + 1
    colorDetectionRequest.current = requestId
    setIsDetectingColors(true)
    setColorDetectionError(null)
    try {
      const detectedColors = await extractLogoColors(file)
      if (requestId !== colorDetectionRequest.current || detectedColors.length === 0) return

      const currentColors = draft.visualIdentity.colors
      onChange({
        colors: currentColors.map((color, index) => detectedColors[index]
          ? { ...color, value: detectedColors[index], isPrimary: index === 0 }
          : { ...color, isPrimary: index === 0 }),
      })
    } catch {
      if (requestId === colorDetectionRequest.current) setColorDetectionError('No pudimos detectar los colores de este logotipo. Puedes agregarlos manualmente.')
    } finally {
      if (requestId === colorDetectionRequest.current) setIsDetectingColors(false)
    }
  }
  const handleLogoUpload = (files: File[]) => {
    if (files.length === 0) return
    onChange({ logoFiles: [...draft.visualIdentity.logoFiles, ...files] })
    if (!hasPrimaryLogo) void detectPrimaryLogoColors(files[0])
  }
  return (
    <>
      {isDeletingLogo && <LoadingBackdrop label="Eliminando logotipo" />}
      <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Dale personalidad a tu negocio.</h1>
      <p className="mt-2 text-sm text-muted">Utilizaremos tu identidad visual para personalizar tus creaciones.</p>
       <h2 className="mt-6 font-display text-lg font-bold">Logotipos</h2>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {logos.map((logo) => <LogoTile key={logo.key} logo={logo} resources={draft.visualIdentity.logoResources} canDelete={Boolean(onDeleteLogo)} onSelect={(resource) => { setLogoDeleteError(null); setSelectedLogo(resource) }} />)}
        <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-2xl bg-neutral px-3 text-center transition hover:bg-neutral/70">
          <ImagePlus size={29} weight="Outline" aria-hidden />
          <strong className="mt-2 text-sm">Subir logotipo</strong>
          <span className="mt-1 text-xs text-muted">PNG, JPG o SVG</span>
           <input type="file" multiple accept="image/png,image/jpeg,image/svg+xml" className="sr-only" onChange={(event) => { handleLogoUpload(Array.from(event.target.files ?? [])); event.currentTarget.value = '' }} />
         </label>
       </div>
       <h2 className="mt-6 font-display text-lg font-bold">Colores</h2>
       {isDetectingColors && <p className="mt-2 text-sm text-muted" role="status">Detectando los 3 colores del logotipo principal…</p>}
       {colorDetectionError && <p className="mt-2 text-sm text-red-700" role="alert">{colorDetectionError}</p>}
        <div className="mt-3 space-y-3">
           {draft.visualIdentity.colors.map((color, index) => <ColorField key={color.id} label={index === 0 ? 'Color principal' : `Color alternativo ${index}`} value={color.value} onClick={() => setActiveColor(color.id)} />)}
           <button type="button" onClick={addColor} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl border border-ink text-sm font-semibold transition hover:bg-neutral"><span className="text-lg leading-none">+</span>Agregar color</button>
       </div>
       <h2 className="mt-6 font-display text-lg font-bold">Tipografías</h2>
       <div className="mt-3 space-y-3">
         <FontField label="Títulos" value={draft.visualIdentity.typography.titleFontId} fonts={previewFonts} onOpen={() => setFontRole('title')} />
         <FontField label="Subtítulos" value={draft.visualIdentity.typography.subtitleFontId} fonts={previewFonts} onOpen={() => setFontRole('subtitle')} />
         <FontField label="Textos" value={draft.visualIdentity.typography.bodyFontId} fonts={previewFonts} onOpen={() => setFontRole('body')} />
       </div>
       <DesignIdentityPreview draft={draft} logos={logos} fonts={previewFonts} primaryColor={previewPrimaryColor} secondaryColor={previewSecondaryColor} />
      </section>
      {logoDeleteError && <p className="mt-3 text-sm text-red-700" role="alert">{logoDeleteError}</p>}
      {selectedColor && (
        <ColorPickerSheet
            label={selectedColor.isPrimary ? 'Color principal' : `Color alternativo ${selectedColor.order}`}
           color={selectedColor.value}
           onClose={() => setActiveColor(null)}
           onChange={(value) => { if (activeColor) updateColor(activeColor, { value }) }}
           onRemove={selectedColor.order >= 3 ? () => removeColor(selectedColor.id) : undefined}
          />
      )}
      {selectedLogo && (
        <LogoOptionsSheet
          onClose={() => setSelectedLogo(null)}
          onDelete={() => {
            setLogoToDelete(selectedLogo)
            setSelectedLogo(null)
            setShowDeleteConfirmation(true)
          }}
        />
      )}
      {showDeleteConfirmation && logoToDelete && (
        <DeleteLogoConfirmationSheet
          logoName={logoToDelete.name ?? 'este logotipo'}
          isDeleting={isDeletingLogo}
          onClose={() => { setShowDeleteConfirmation(false); setLogoToDelete(null) }}
          onConfirm={() => {
            if (!onDeleteLogo) return
            setIsDeletingLogo(true)
            setLogoDeleteError(null)
            void onDeleteLogo(logoToDelete.id)
              .then((savedProfile) => {
                onChange({
                  logoUrl: savedProfile.visualIdentity.logoUrl,
                  logoResources: savedProfile.resources.filter((item) => item.type === 'LOGO'),
                })
                setShowDeleteConfirmation(false)
                setLogoToDelete(null)
              })
              .catch((error: unknown) => setLogoDeleteError(error instanceof Error ? error.message : 'No se pudo eliminar el logotipo'))
              .finally(() => setIsDeletingLogo(false))
          }}
        />
      )}
      {fontRole && (
        <FontSelectionSheet
          role={fontRole}
          fonts={fonts}
          loadFonts={loadFonts}
          selectedId={fontRole === 'title' ? draft.visualIdentity.typography.titleFontId : fontRole === 'subtitle' ? draft.visualIdentity.typography.subtitleFontId : draft.visualIdentity.typography.bodyFontId}
          onClose={() => setFontRole(null)}
          onSelect={(font) => {
            onChange({
              typography: {
                ...draft.visualIdentity.typography,
                ...(fontRole === 'title' ? { titleFontId: font.id } : fontRole === 'subtitle' ? { subtitleFontId: font.id } : { bodyFontId: font.id }),
              },
            })
            setPreviewFonts((current) => {
              const nextFonts = current.some((item) => item.id === font.id) ? current : [...current, font]
              onFontsChange?.(nextFonts)
              return nextFonts
            })
            setFontRole(null)
          }}
        />
      )}
    </>
  )
}

function FontField({ label, value, fonts, onOpen }: { label: string; value: string | null; fonts: BusinessFont[]; onOpen: () => void }) {
  const font = fonts.find((item) => item.id === value)
  return (
    <div className="grid gap-2 text-sm font-semibold">
      {label}
      <button type="button" onClick={onOpen} className="flex h-14 w-full items-center gap-3 rounded-xl bg-transparent px-0 text-left text-base font-normal text-ink outline-none transition hover:bg-transparent focus:ring-2 focus:ring-acid-green">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-ink text-xl font-normal tracking-[-0.08em] text-paper" style={{ fontFamily: font?.cssFamily ?? 'inherit' }} aria-hidden>Aa</span>
        <span className="min-w-0 flex-1 truncate">{font?.name ?? 'Seleccionar fuente'}</span>
        <ArrowRight size={19} weight="Outline" aria-hidden />
      </button>
    </div>
  )
}

function DesignIdentityPreview({ draft, logos, fonts, primaryColor, secondaryColor }: { draft: BusinessProfileDraft; logos: { key: string; url: string; label: string }[]; fonts: BusinessFont[]; primaryColor: string; secondaryColor: string }) {
  const alternateColors = draft.visualIdentity.colors.filter((color) => !color.isPrimary).sort((left, right) => left.order - right.order)
  const additionalColor = alternateColors[1]?.value || '#FFFFFF'
  const titleFont = fonts.find((font) => font.id === draft.visualIdentity.typography.titleFontId)
  const subtitleFont = fonts.find((font) => font.id === draft.visualIdentity.typography.subtitleFontId)
  const bodyFont = fonts.find((font) => font.id === draft.visualIdentity.typography.bodyFontId)
  const logo = logos[0]?.url ?? null
  const googleFontsUrl = buildGoogleFontStylesheetUrl(fonts)

  useEffect(() => {
    if (!googleFontsUrl) return
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = googleFontsUrl
    link.dataset.designFontPreview = 'true'
    document.head.appendChild(link)
    return () => link.remove()
  }, [googleFontsUrl])

  return (
    <section className="mt-6 border-t border-border pt-5">
      <h2 className="font-display text-lg font-bold">Vista previa de tu diseño</h2>
      <div style={{ backgroundColor: secondaryColor }} className="mt-3 overflow-hidden rounded-2xl p-5 text-paper">
        <div className="flex min-h-12 items-center justify-center">
          {logo
            ? <img src={logo} alt={`Logotipo de ${draft.name}`} className="h-12 max-w-36 rounded-lg object-contain" />
            : <Store style={{ color: primaryColor }} size={28} weight="Outline" aria-hidden />}
        </div>
        <h3 style={{ color: primaryColor, fontFamily: titleFont?.cssFamily }} className="mt-4 text-center text-2xl font-bold">{draft.name}</h3>
        <p style={{ color: additionalColor, fontFamily: bodyFont?.cssFamily }} className="mt-2 text-center text-sm">{draft.slogan || 'La mejor experiencia para tus clientes'}</p>
        <div style={{ backgroundColor: primaryColor, color: contrastTextColor(primaryColor), fontFamily: subtitleFont?.cssFamily }} className="mt-4 rounded-xl py-3 text-center text-sm font-semibold">Conoce nuestro menú</div>
      </div>
    </section>
  )
}

function FontSelectionSheet({ role, fonts: initialFonts, loadFonts, selectedId, onClose, onSelect }: { role: 'title' | 'subtitle' | 'body'; fonts: BusinessFont[]; loadFonts: LoadFonts; selectedId: string | null; onClose: () => void; onSelect: (font: BusinessFont) => void }) {
  const [query, setQuery] = useState('')
  const [fonts, setFonts] = useState<BusinessFont[]>(initialFonts)
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(true)
  const [isLoading, setIsLoading] = useState(false)
  const roleLabel = role === 'title' ? 'Títulos' : role === 'subtitle' ? 'Subtítulos' : 'Textos'
  const debouncedQuery = useDebounce(query, 300)

  useEffect(() => {
    let mounted = true
    setIsLoading(true)
    void loadFonts(debouncedQuery, 0, 40)
      .then((result) => {
        if (!mounted) return
        setFonts(result.items)
        setPage(0)
        setHasMore(result.hasMore)
      })
      .finally(() => {
        if (mounted) setIsLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [debouncedQuery, loadFonts])

  const loadNextPage = () => {
    if (isLoading || !hasMore) return
    const nextPage = page + 1
    setIsLoading(true)
    void loadFonts(debouncedQuery, nextPage, 40)
      .then((result) => {
        setFonts((current) => [...current, ...result.items])
        setPage(nextPage)
        setHasMore(result.hasMore)
      })
      .finally(() => setIsLoading(false))
  }

  return (
    <FullSheetMenu title={`Fuente para ${roleLabel.toLocaleLowerCase()}`} onClose={onClose}>
      <div className="relative mt-5">
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} weight="Outline" aria-hidden />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar fuente" aria-label="Buscar fuente" className="h-11 pl-11 pr-4 text-sm" autoFocus />
      </div>
      <div
        className="inventory-scroll mt-4 min-h-0 flex-1 overflow-y-auto divide-y divide-border border-y border-border"
        onScroll={(event) => {
          const element = event.currentTarget
          if (element.scrollHeight - element.scrollTop - element.clientHeight < 120) loadNextPage()
        }}
      >
        {fonts.map((font) => (
          <button key={font.id} type="button" onClick={() => onSelect(font)} className="flex w-full items-center justify-between gap-4 py-4 text-left transition hover:bg-neutral/60">
            <span>
              <span className={`block text-sm ${font.id === selectedId ? 'font-semibold' : ''}`}>{font.name}</span>
            </span>
            <span className="flex items-center gap-3">
              <span className="text-3xl font-normal tracking-[-0.08em]" style={{ fontFamily: font.cssFamily }} aria-hidden>Aa</span>
              {font.id === selectedId && <CheckCircle size={22} weight="Filled" aria-label="Seleccionada" />}
            </span>
          </button>
        ))}
        {isLoading && <FontOptionsSkeleton />}
        {!isLoading && fonts.length === 0 && <p className="py-8 text-center text-sm text-muted">No encontramos esa fuente.</p>}
      </div>
    </FullSheetMenu>
  )
}

function FontOptionsSkeleton() {
  return (
    <div className="animate-pulse divide-y divide-border" aria-label="Cargando fuentes">
      {[1, 2, 3].map((item) => (
        <div key={item} className="flex items-center justify-between gap-4 py-4">
          <span className="space-y-2">
            <span className="block h-4 w-32 rounded bg-neutral" />
            <span className="block h-3 w-20 rounded bg-neutral" />
          </span>
          <span className="h-9 w-10 rounded bg-ink/15" />
        </div>
      ))}
    </div>
  )
}

function ContactDetails({ draft, onChange, onBusinessModeClick, onScheduleClick }: { draft: BusinessProfileDraft; onChange: (changes: Partial<BusinessProfileDraft>) => void; onBusinessModeClick: () => void; onScheduleClick: (day: number) => void }) {
  return (
    <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Conecta con tus clientes.</h1>
      <p className="mt-2 text-sm text-muted">Agrega los canales por los que pueden contactar a tu negocio.</p>
      <div className="mt-5 space-y-4">
        <IconField label="WhatsApp" value={draft.whatsapp} onChange={(value) => onChange({ whatsapp: value })} icon={<BrandIcon src={whatsappLogo} alt="WhatsApp" />} placeholder="0414 728 3916" />
        <IconField label="Instagram" value={draft.instagram} onChange={(value) => onChange({ instagram: value })} icon={<BrandIcon src={instagramLogo} alt="Instagram" />} placeholder="burgerhouse" />
        <IconField label="Facebook" value={draft.facebook} onChange={(value) => onChange({ facebook: value })} icon={<BrandIcon src={facebookLogo} alt="Facebook" />} placeholder="burgerhouse" />
        <IconField label="TikTok" value={draft.tiktok} onChange={(value) => onChange({ tiktok: value })} icon={<BrandIcon src={tiktokLogo} alt="TikTok" />} placeholder="@burgerhouse" />
        <IconField label="Teléfono" value={draft.phone} onChange={(value) => onChange({ phone: value })} icon={<Phone size={18} weight="Outline" />} placeholder="0414 728 3916" />
        <IconField label="Correo electrónico" value={draft.email} onChange={(value) => onChange({ email: value })} icon={<At size={18} weight="Outline" />} placeholder="tu@ejemplo.com" type="email" />
        <IconField label="Sitio web" value={draft.website} onChange={(value) => onChange({ website: value })} icon={<Globe size={18} weight="Outline" />} placeholder="example.com" />
      </div>
      <div className="mt-7 border-t border-border pt-5"><h2 className="font-display text-lg font-bold">Ubicación</h2><div className="mt-4 space-y-4">
        <ModeField value={draft.businessMode} onClick={onBusinessModeClick} />
        {draft.businessMode !== BusinessMode.VIRTUAL && <Field label="Dirección comercial"><Input value={draft.address} onChange={(event) => onChange({ address: event.target.value })} placeholder="Escribe tu dirección" /></Field>}
        <div className="mt-6"><h3 className="font-display font-bold">Horario comercial</h3><div className="mt-3 divide-y divide-border border-y border-border">{draft.schedules.map((schedule, index) => <div key={schedule.dayOfWeek} className="flex items-center justify-between gap-3 py-3"><span className="truncate text-sm font-medium">{dayNames[index]}</span><span className="flex shrink-0 items-center gap-2"><button type="button" role="switch" aria-checked={schedule.open} aria-label={`${schedule.open ? 'Desactivar' : 'Activar'} ${dayNames[index]}`} onClick={() => onChange({ schedules: updateSchedule(draft.schedules, schedule.dayOfWeek, { open: !schedule.open }) })} className={`relative h-5 w-9 shrink-0 rounded-full p-0.5 transition ${schedule.open ? 'bg-creative-purple' : 'bg-border'}`}><span className={`block h-4 w-4 rounded-full bg-paper shadow-sm transition-transform ${schedule.open ? 'translate-x-4' : 'translate-x-0'}`} /></button><button type="button" disabled={!schedule.open} onClick={() => onScheduleClick(schedule.dayOfWeek)} className="flex shrink-0 items-center rounded-xl border border-border bg-paper px-2.5 py-1.5 text-left text-ink transition hover:border-ink/50 focus:outline-none focus:ring-2 focus:ring-acid-green disabled:cursor-not-allowed disabled:border-border disabled:bg-neutral disabled:text-muted" style={{ fontSize: '12px', lineHeight: '16px' }}><span>{formatTime(schedule.openTime)} - {formatTime(schedule.closeTime)}</span></button></span></div>)}</div></div>
      </div></div>
    </section>
  )
}

function Summary({ draft, fonts, onEdit }: { draft: BusinessProfileDraft; fonts: BusinessFont[]; onEdit: (step: Step) => void }) {
  return <section className="mt-8"><h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Tu negocio está tomando forma.</h1><p className="mt-2 text-sm text-muted">Revisa tu información antes de guardar los cambios.</p><div className="mt-5"><BusinessBrandCard draft={draft} fonts={fonts} /></div><div className="mt-6 divide-y divide-border border-y border-border"><SummaryRow title="Información del negocio" values={[draft.name, draft.activity]} onEdit={() => onEdit(1)} /><SummaryRow title="Identidad visual" values={['Color principal', 'Color secundario', 'Color adicional']} onEdit={() => onEdit(2)} /><SummaryRow title="Contacto comercial" values={[draft.phone || draft.whatsapp, draft.instagram]} onEdit={() => onEdit(3)} /></div></section>
}

function BusinessBrandCard({ draft, fonts, compact = false }: { draft: BusinessProfileDraft; fonts: BusinessFont[]; compact?: boolean }) {
  const [filePreview, setFilePreview] = useState<string | null>(null)
  const [logoError, setLogoError] = useState(false)
  useEffect(() => {
    const firstFile = draft.visualIdentity.logoFiles[0]
    if (!firstFile) {
      setFilePreview(null)
      return
    }
    const objectUrl = URL.createObjectURL(firstFile)
    setFilePreview(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [draft.visualIdentity.logoFiles])

  const logoPreview = filePreview ?? draft.visualIdentity.logoUrl
  useEffect(() => {
    setLogoError(false)
  }, [logoPreview])

  const primaryColor = draft.visualIdentity.colors.find((color) => color.isPrimary)?.value || draft.visualIdentity.colors[0]?.value || '#A3F52B'
  const secondaryColor = draft.visualIdentity.colors.find((color) => !color.isPrimary)?.value || '#111111'
   const alternateColors = draft.visualIdentity.colors.filter((color) => !color.isPrimary).sort((left, right) => left.order - right.order)
   const additionalColor = alternateColors[1]?.value || '#FFFFFF'
   const titleFont = fonts.find((font) => font.id === draft.visualIdentity.typography.titleFontId)
   const bodyFont = fonts.find((font) => font.id === draft.visualIdentity.typography.bodyFontId)
   const googleFontsUrl = buildGoogleFontStylesheetUrl(fonts)

   useEffect(() => {
     if (!googleFontsUrl) return
     const link = document.createElement('link')
     link.rel = 'stylesheet'
     link.href = googleFontsUrl
     link.dataset.designFontSummary = 'true'
     document.head.appendChild(link)
     return () => link.remove()
   }, [googleFontsUrl])

   return (
     <div style={{ backgroundColor: secondaryColor }} className={`rounded-2xl text-center ${compact ? 'p-4' : 'p-5'} text-paper`}>
       {logoPreview && !logoError ? <img src={logoPreview} alt={`Logotipo de ${draft.name}`} onError={() => setLogoError(true)} className={`mx-auto rounded-lg object-contain ${compact ? 'h-12 max-w-28' : 'h-16 max-w-36'}`} /> : <Store className="mx-auto" style={{ color: primaryColor }} size={compact ? 27 : 29} weight="Outline" aria-hidden />}
       <h2 style={{ color: primaryColor, fontFamily: titleFont?.cssFamily }} className={`${compact ? 'mt-2 text-xl' : 'mt-3 text-2xl'} font-bold`}>{draft.name}</h2>
       <p style={{ color: additionalColor, fontFamily: bodyFont?.cssFamily }} className="mt-1 text-sm">{draft.slogan}</p>
     </div>
   )
}

function ActivitySheet({ activities, isLoading, selected, onClose, onSelect }: { activities: BusinessType[]; isLoading: boolean; selected: string; onClose: () => void; onSelect: (value: string) => void }) {
  const [query, setQuery] = useState('')
  const filteredActivities = useMemo(() => activities.filter((item) => item.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [activities, query])
  return <FullSheetMenu title="Actividad comercial" onClose={onClose}><div className="relative mt-5"><Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} weight="Outline" aria-hidden /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar" aria-label="Buscar actividad comercial" className="h-11 pl-11 pr-4 text-sm" autoFocus /></div><div className="inventory-scroll mt-4 min-h-0 flex-1 overflow-y-auto divide-y divide-border">{isLoading ? <ActivitySkeleton /> : filteredActivities.map((item) => <button key={item.id} type="button" onClick={() => onSelect(item.name)} className="flex w-full items-center justify-between py-4 text-left text-sm transition hover:bg-neutral/60"><span className={item.name === selected ? 'font-semibold' : ''}>{item.name}</span>{item.name === selected && <CheckCircle size={23} weight="Filled" className="text-ink" aria-label="Seleccionado" />}</button>)}{!isLoading && filteredActivities.length === 0 && <p className="py-8 text-center text-sm text-muted">No encontramos esa actividad.</p>}</div></FullSheetMenu>
}

function ActivitySkeleton() {
  return <div aria-label="Cargando actividades comerciales" className="animate-pulse divide-y divide-border">{[1, 2, 3, 4].map((item) => <div key={item} className="flex items-center justify-between py-5"><span className="h-4 w-40 rounded bg-neutral" /><span className="h-5 w-5 rounded-full bg-neutral" /></div>)}</div>
}

function LogoOptionsSheet({ onClose, onDelete }: { onClose: () => void; onDelete: () => void }) {
  return (
    <FullSheetMenu title="Opciones del logotipo" onClose={onClose}>
      <div className="mt-5 divide-y divide-border border-y border-border">
        <button type="button" onClick={onDelete} className="flex w-full items-center justify-between py-4 text-left text-sm text-red-700 transition hover:bg-red-50">
          <span className="flex items-center gap-3">
            <Trash size={20} weight="Outline" aria-hidden />
            <span>Eliminar logo</span>
          </span>
          <ArrowRight size={19} weight="Outline" aria-hidden />
        </button>
      </div>
    </FullSheetMenu>
  )
}

function DeleteLogoConfirmationSheet({ logoName, isDeleting, onClose, onConfirm }: { logoName: string; isDeleting: boolean; onClose: () => void; onConfirm: () => void }) {
  return (
    <FullSheetMenu title="¿Eliminar logotipo?" onClose={onClose}>
      <p className="mt-5 text-sm leading-6 text-muted">Esta acción eliminará {logoName} de los recursos visuales de tu negocio.</p>
      <button type="button" onClick={onConfirm} disabled={isDeleting} className="mt-auto h-14 w-full rounded-xl bg-red-600 text-sm font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60">
        Eliminar logotipo
      </button>
    </FullSheetMenu>
  )
}

function BusinessModeSheet({ selected, onClose, onSelect }: { selected: BusinessMode; onClose: () => void; onSelect: (value: BusinessMode) => void }) {
  return <FullSheetMenu title="Modo comercial" onClose={onClose}><div className="mt-5 divide-y divide-border border-y border-border">{Object.values(BusinessMode).map((mode) => <button key={mode} type="button" onClick={() => onSelect(mode)} className="flex w-full items-center justify-between py-4 text-left text-sm transition hover:bg-neutral/60"><span className={mode === selected ? 'font-semibold' : ''}>{mode}</span>{mode === selected && <CheckCircle size={23} weight="Filled" className="text-ink" aria-label="Seleccionado" />}</button>)}</div></FullSheetMenu>
}

function ScheduleSheet({ schedule, onClose, onSave }: { schedule: BusinessSchedule; onClose: () => void; onSave: (start: string, end: string) => void }) {
  const [start, setStart] = useState(schedule.openTime)
  const [end, setEnd] = useState(schedule.closeTime)
  const [selecting, setSelecting] = useState<'start' | 'end' | null>(null)
  return <FullSheetMenu title="Horario" onClose={() => { onSave(start, end); onClose() }}><p className="mt-5 text-sm text-muted">Define el horario de atención de tu negocio.</p><div className="mt-6 grid grid-cols-2 gap-3"><ScheduleSelect label="Empieza" value={start} onClick={() => setSelecting('start')} /><ScheduleSelect label="Finaliza" value={end} onClick={() => setSelecting('end')} /></div>{selecting && <FullSheetMenu title={selecting === 'start' ? 'Hora de inicio' : 'Hora de finalización'} onClose={() => setSelecting(null)}><div className="inventory-scroll mt-5 min-h-0 flex-1 overflow-y-auto divide-y divide-border border-y border-border">{timeOptions.map((option) => <button key={option} type="button" onClick={() => { if (selecting === 'start') setStart(option); else setEnd(option); setSelecting(null) }} className="flex w-full items-center justify-between py-4 text-left text-sm transition hover:bg-neutral/60"><span className={option === (selecting === 'start' ? start : end) ? 'font-semibold' : ''}>{formatTime(option)}</span>{option === (selecting === 'start' ? start : end) && <CheckCircle size={23} weight="Filled" className="text-ink" aria-label="Seleccionada" />}</button>)}</div></FullSheetMenu>}</FullSheetMenu>
}

function formatTime(value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`
}

function ScheduleSelect({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return <label className="grid gap-2 text-sm font-semibold">{label}<button type="button" onClick={onClick} className="box-border flex h-[54px] w-full items-center justify-between rounded-xl border border-border bg-paper px-4 text-left text-base font-normal text-ink outline-none transition hover:border-ink/50 focus:border-ink focus:ring-2 focus:ring-acid-green"><span>{formatTime(value)}</span><ChevronDown size={18} weight="Outline" aria-hidden /></button></label>
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-2 text-sm font-semibold">{label}{children}</label>
}

function ActivityField({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return <label className="grid gap-2 text-sm font-semibold">{label}<button type="button" onClick={onClick} className="box-border flex w-full items-center justify-between rounded-xl border border-border bg-paper px-5 py-4 text-left text-base font-normal transition hover:border-ink/50 focus:border-ink focus:outline-none focus:ring-2 focus:ring-acid-green"><span>{value}</span><ChevronDown size={18} weight="Outline" aria-hidden /></button></label>
}

function ModeField({ value, onClick }: { value: BusinessMode; onClick: () => void }) {
  return <label className="grid gap-2 text-sm font-semibold">Modo comercial<button type="button" onClick={onClick} className="box-border flex w-full items-center justify-between rounded-xl border border-border bg-paper px-5 py-4 text-left text-base font-normal transition hover:border-ink/50 focus:border-ink focus:outline-none focus:ring-2 focus:ring-acid-green"><span>{value}</span><ChevronDown size={18} weight="Outline" aria-hidden /></button></label>
}

function IconField({ label, value, onChange, icon, placeholder, type = 'text' }: { label: string; value: string; onChange: (value: string) => void; icon: ReactNode; placeholder: string; type?: string }) {
  return <label className="grid gap-2 text-sm font-semibold">{label}<span className="relative block"><span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink">{icon}</span><Input value={value} onChange={(event) => onChange(event.target.value)} type={type} placeholder={placeholder} className="py-3 pl-11 pr-4 text-sm font-normal" /></span></label>
}

function LogoTile({ logo, resources, canDelete, onSelect }: { logo: { key: string; url: string; label: string }; resources: BusinessVisualResource[]; canDelete: boolean; onSelect: (resource: BusinessVisualResource) => void }) {
  const tone = useImageTone(logo.url)
  const resource = resources.find((item) => item.id === logo.key)
  const background = tone === 'light' ? 'bg-ink' : tone === 'dark' ? 'bg-paper' : 'bg-neutral'

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => { if (resource && canDelete) onSelect(resource) }}
        className={`flex aspect-square w-full items-center justify-center overflow-hidden rounded-2xl bg-neutral p-3 ${resource && canDelete ? 'cursor-pointer transition hover:bg-neutral/70 focus:outline-none focus:ring-2 focus:ring-acid-green' : 'cursor-default'}`}
        aria-label={resource && canDelete ? `Opciones del logotipo ${logo.label.toLocaleLowerCase()}` : `Logotipo ${logo.label.toLocaleLowerCase()}`}
      >
        <span className={`flex h-full w-full items-center justify-center overflow-hidden rounded-xl ${background}`}>
          <img src={logo.url} alt="" className={`h-full w-full rounded-lg object-contain ${tone === 'light' ? 'p-3' : 'p-1'}`} />
        </span>
      </button>
      <p className="mt-1 text-xs text-muted">{logo.label}</p>
    </div>
  )
}

function BrandIcon({ src, alt }: { src: string; alt: string }) {
  return <img src={src} alt="" aria-label={alt} className="h-[18px] w-[18px] object-contain" />
}

function ColorField({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <div className="flex w-full items-center gap-3 rounded-xl py-1 text-left transition hover:bg-neutral/60">
      <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3 text-left focus:outline-none focus:ring-2 focus:ring-acid-green">
        <span style={{ backgroundColor: value }} className="h-11 w-11 shrink-0 rounded-xl border border-border" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{label}</span>
          <span className="mt-1 block text-sm text-ink">{value}</span>
        </span>
        <ArrowRight size={19} weight="Outline" aria-hidden />
      </button>
    </div>
  )
}

function ColorPickerSheet({ label, color, onClose, onChange, onRemove }: { label: string; color: string; onClose: () => void; onChange: (value: string) => void; onRemove?: () => void }) {
  return (
    <FullSheetMenu title={label} description="Elige un color para tu identidad visual." onClose={onClose}>
      <div className="mx-auto mt-8 w-full max-w-md">
        <HexColorPicker color={color} onChange={onChange} className="!h-[260px] !w-full" aria-label={label} />
        <label className="mt-8 grid gap-2 text-sm font-semibold">
          Código HEX
          <HexColorInput
            color={color}
            onChange={onChange}
            prefixed
            aria-label={`Código HEX para ${label.toLocaleLowerCase()}`}
            className="box-border w-full rounded-xl border border-border bg-paper px-5 py-4 text-base font-normal text-ink outline-none transition placeholder:text-muted/70 focus:border-ink focus:ring-2 focus:ring-acid-green"
          />
        </label>
        <div className="mt-6 flex items-center gap-3 rounded-2xl bg-neutral p-4">
          <span style={{ backgroundColor: color }} className="h-12 w-12 rounded-xl border border-border" aria-hidden />
          <span className="text-sm text-muted">{color.toUpperCase()}</span>
        </div>
        {onRemove && <Button type="button" variant="secondary" onClick={onRemove} className="mt-5 w-full border-red-600 text-red-700 hover:bg-red-50">Eliminar color</Button>}
      </div>
    </FullSheetMenu>
  )
}

function SummaryRow({ title, values, onEdit }: { title: string; values: string[]; onEdit: () => void }) {
  return <div className="py-5"><div className="flex items-center justify-between"><h2 className="font-display font-bold">{title}</h2><Button type="button" variant="secondary" size="sm" className="!rounded-full" onClick={onEdit}>Editar</Button></div><div className="mt-3 space-y-2 text-sm text-muted">{values.filter(Boolean).map((value) => <p key={value}>{value}</p>)}</div></div>
}
