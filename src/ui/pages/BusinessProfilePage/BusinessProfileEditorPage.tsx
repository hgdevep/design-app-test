import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft2, ArrowRight, At, CheckCircle, ChevronDown, Globe, ImagePlus, Phone, Search, Store, Trash } from 'reicon-react'
import { HexColorInput, HexColorPicker } from 'react-colorful'
import { BusinessMode } from '@/data/enums/BusinessMode'
import type { BusinessColor, BusinessProfile, BusinessProfileDraft, BusinessSchedule, BusinessVisualResource } from '@/data/entities/BusinessProfile'
import type { BusinessType } from '@/data/entities/BusinessType'
import { contrastTextColor } from '@/helpers/imageTone'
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

const steps = ['Información', 'Identidad visual', 'Contacto y ubicación']
const dayNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']
const timeOptions = ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00', '23:00']

function createDraft(profile: BusinessProfile): BusinessProfileDraft {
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
      colors: profile.visualIdentity.colors.length > 0
        ? profile.visualIdentity.colors
        : [{ id: 'default-primary', value: '#A3F52B', isPrimary: true, order: 0 }],
      logoUrl: profile.visualIdentity.logoUrl,
      logoFiles: [],
      logoResources: profile.resources.filter((resource) => resource.type === 'LOGO'),
    },
  }
}

function updateSchedule(schedules: BusinessSchedule[], dayOfWeek: number, changes: Partial<BusinessSchedule>): BusinessSchedule[] {
  return schedules.map((schedule) => schedule.dayOfWeek === dayOfWeek ? { ...schedule, ...changes } : schedule)
}

export function BusinessProfileEditPage({ profile, businessTypes, isBusinessTypesLoading, onBack, onComplete, onSave, onDeleteLogo }: { profile: BusinessProfile; businessTypes: BusinessType[]; isBusinessTypesLoading: boolean; onBack: () => void; onComplete: () => void; onSave: SaveBusinessProfile; onDeleteLogo: DeleteBusinessLogo }) {
  useKeyboardInset()
  const [draft, setDraft] = useState(() => createDraft(profile))
  const [step, setStep] = useState<Step>(1)
  const [showSummary, setShowSummary] = useState(false)
  const [showActivitySheet, setShowActivitySheet] = useState(false)
  const [showScheduleSheet, setShowScheduleSheet] = useState<number | null>(null)
  const [showBusinessModeSheet, setShowBusinessModeSheet] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [transitionDirection, setTransitionDirection] = useState<'forward' | 'backward'>('forward')
  const hasChanges = useRef(false)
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
    if (!hasChanges.current) return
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
      setIsSaving(true)
      void onSave(draft)
        .then(onBack)
        .catch((error: unknown) => setSaveError(error instanceof Error ? error.message : 'No se pudieron guardar los cambios'))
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
    setIsUpdating(true)
    setSaveError(null)
    void onSave(draft)
      .then(onComplete)
      .catch((error: unknown) => setSaveError(error instanceof Error ? error.message : 'No se pudieron guardar los cambios'))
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
              <Summary draft={draft} onEdit={(targetStep) => { setTransitionDirection('backward'); setShowSummary(false); setStep(targetStep) }} />
              {saveError && <p className="mt-4 text-sm text-red-700" role="alert">{saveError}</p>}
            </>
          ) : (
            <>
               {step === 1 && <BusinessDetails draft={draft} businessTypes={businessTypes} onChange={updateDraft} onActivityClick={() => setShowActivitySheet(true)} />}
              {step === 2 && <VisualIdentity draft={draft} onChange={updateVisual} onDeleteLogo={onDeleteLogo} />}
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
              <Button type="button" onClick={finishSummary} disabled={isUpdating} className="no-focus-ring m-0 w-full rounded-none py-3.5" style={{ borderRadius: 0 }}>
                Actualizar negocio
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

export function BusinessSectionEditor({ profile, step, businessTypes, isBusinessTypesLoading, onBack, onSave, onDeleteLogo }: { profile: BusinessProfile; step: Step; businessTypes: BusinessType[]; isBusinessTypesLoading: boolean; onBack: () => void; onSave: SaveBusinessProfile; onDeleteLogo?: DeleteBusinessLogo }) {
  const [draft, setDraft] = useState(() => createDraft(profile))
  const [showActivitySheet, setShowActivitySheet] = useState(false)
  const [showScheduleSheet, setShowScheduleSheet] = useState<number | null>(null)
  const [showBusinessModeSheet, setShowBusinessModeSheet] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const hasChanges = useRef(false)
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
    if (!hasChanges.current) return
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
    setIsSaving(true)
    void onSave(draft)
      .then(onBack)
      .catch((error: unknown) => setSaveError(error instanceof Error ? error.message : 'No se pudieron guardar los cambios'))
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
          {step === 2 && <VisualIdentity draft={draft} onChange={updateVisual} onDeleteLogo={onDeleteLogo} />}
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

function VisualIdentity({ draft, onChange, onDeleteLogo }: { draft: BusinessProfileDraft; onChange: (changes: Partial<BusinessProfileDraft['visualIdentity']>) => void; onDeleteLogo?: DeleteBusinessLogo }) {
  const [filePreviews, setFilePreviews] = useState<string[]>([])
  const [activeColor, setActiveColor] = useState<string | null>(null)
  const [selectedLogo, setSelectedLogo] = useState<BusinessVisualResource | null>(null)
  const [logoToDelete, setLogoToDelete] = useState<BusinessVisualResource | null>(null)
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false)
  const [isDeletingLogo, setIsDeletingLogo] = useState(false)
  const [logoDeleteError, setLogoDeleteError] = useState<string | null>(null)
  useEffect(() => {
    if (draft.visualIdentity.logoFiles.length === 0) {
      setFilePreviews([])
      return
    }
    const objectUrls = draft.visualIdentity.logoFiles.map((file) => URL.createObjectURL(file))
    setFilePreviews(objectUrls)
    return () => objectUrls.forEach((objectUrl) => URL.revokeObjectURL(objectUrl))
  }, [draft.visualIdentity.logoFiles])

  const logos = [
    ...draft.visualIdentity.logoResources.map((resource) => ({ key: resource.id, url: resource.url, label: resource.isPrimary ? 'Principal' : 'Alternativo' })),
    ...filePreviews.map((url, index) => ({ key: `new-logo-${index}`, url, label: draft.visualIdentity.logoResources.length === 0 && index === 0 ? 'Principal' : 'Alternativo' })),
  ]
  const primaryColor = draft.visualIdentity.colors.find((color) => color.isPrimary) ?? draft.visualIdentity.colors[0]
  const previewPrimaryColor = primaryColor?.value || '#A3F52B'
  const previewSecondaryColor = draft.visualIdentity.colors.find((color) => !color.isPrimary)?.value || '#111111'
  const selectedColor = activeColor ? draft.visualIdentity.colors.find((color) => color.id === activeColor) : null
  const updateColor = (id: string, changes: Partial<BusinessColor>) => onChange({ colors: draft.visualIdentity.colors.map((color) => color.id === id ? { ...color, ...changes } : color) })
  const addColor = () => {
    const color: BusinessColor = { id: crypto.randomUUID(), value: '#FFFFFF', isPrimary: draft.visualIdentity.colors.length === 0, order: draft.visualIdentity.colors.length }
    onChange({ colors: [...draft.visualIdentity.colors, color] })
    setActiveColor(color.id)
  }
  const removeColor = (id: string) => {
    if (draft.visualIdentity.colors.length <= 1) return
    const remaining = draft.visualIdentity.colors.filter((color) => color.id !== id)
    if (!remaining.some((color) => color.isPrimary)) remaining[0].isPrimary = true
    onChange({ colors: remaining.map((color, index) => ({ ...color, order: index })) })
    setActiveColor(null)
  }
  return (
    <>
      <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Dale personalidad a tu negocio.</h1>
      <p className="mt-2 text-sm text-muted">Utilizaremos tu identidad visual para personalizar tus creaciones.</p>
      <h2 className="mt-6 font-display text-lg font-bold">Logotipo</h2>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {logos.map((logo) => <LogoTile key={logo.key} logo={logo} resources={draft.visualIdentity.logoResources} canDelete={Boolean(onDeleteLogo)} onSelect={(resource) => { setLogoDeleteError(null); setSelectedLogo(resource) }} />)}
        <label className="flex aspect-square cursor-pointer flex-col items-center justify-center rounded-2xl bg-neutral px-3 text-center transition hover:bg-neutral/70">
          <ImagePlus size={29} weight="Outline" aria-hidden />
          <strong className="mt-2 text-sm">Subir logotipo</strong>
          <span className="mt-1 text-xs text-muted">PNG, JPG o SVG</span>
          <input type="file" multiple accept="image/png,image/jpeg,image/svg+xml" className="sr-only" onChange={(event) => { const files = Array.from(event.target.files ?? []); if (files.length > 0) onChange({ logoFiles: [...draft.visualIdentity.logoFiles, ...files] }); event.currentTarget.value = '' }} />
        </label>
      </div>
      <h2 className="mt-6 font-display text-lg font-bold">Colores de tu negocio</h2>
       <div className="mt-3 space-y-3">
         {draft.visualIdentity.colors.map((color) => <ColorField key={color.id} label={color.isPrimary ? 'Color principal' : 'Color alternativo'} value={color.value} onClick={() => setActiveColor(color.id)} />)}
          <button type="button" onClick={addColor} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl border border-ink text-sm font-semibold transition hover:bg-neutral"><span className="text-lg leading-none">+</span>Agregar color</button>
      </div>
      <div className="mt-6 border-t border-border pt-5"><h2 className="font-display text-lg font-bold">Vista previa de tus colores</h2><div style={{ backgroundColor: previewSecondaryColor }} className="mt-3 rounded-2xl p-4 text-paper"><strong style={{ color: previewPrimaryColor }} className="font-display text-xl">{draft.name}</strong><p className="mt-1 text-sm">{draft.slogan}.</p><div style={{ backgroundColor: previewPrimaryColor, color: contrastTextColor(previewPrimaryColor) }} className="mt-3 rounded-xl py-2 text-center text-sm font-semibold">Nuestro menú</div></div></div>
      </section>
      {logoDeleteError && <p className="mt-3 text-sm text-red-700" role="alert">{logoDeleteError}</p>}
      {selectedColor && (
        <ColorPickerSheet
           label={selectedColor.isPrimary ? 'Color principal' : 'Color alternativo'}
           color={selectedColor.value}
           onClose={() => setActiveColor(null)}
           onChange={(value) => { if (activeColor) updateColor(activeColor, { value }) }}
           onRemove={selectedColor && !selectedColor.isPrimary && draft.visualIdentity.colors.length > 1 ? () => removeColor(selectedColor.id) : undefined}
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
    </>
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

function Summary({ draft, onEdit }: { draft: BusinessProfileDraft; onEdit: (step: Step) => void }) {
  return <section className="mt-8"><h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Tu negocio está tomando forma.</h1><p className="mt-2 text-sm text-muted">Revisa tu información antes de guardar los cambios.</p><div className="mt-5"><BusinessBrandCard draft={draft} /></div><div className="mt-6 divide-y divide-border border-y border-border"><SummaryRow title="Información del negocio" values={[draft.name, draft.activity]} onEdit={() => onEdit(1)} /><SummaryRow title="Identidad visual" values={['Color principal', 'Color secundario', 'Color adicional']} onEdit={() => onEdit(2)} /><SummaryRow title="Contacto comercial" values={[draft.phone || draft.whatsapp, draft.instagram]} onEdit={() => onEdit(3)} /></div></section>
}

function BusinessBrandCard({ draft, compact = false }: { draft: BusinessProfileDraft; compact?: boolean }) {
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
  const additionalColor = draft.visualIdentity.colors[2]?.value || '#FFFFFF'

  return (
    <div style={{ backgroundColor: secondaryColor }} className={`rounded-2xl text-center ${compact ? 'p-4' : 'p-5'} text-paper`}>
      {logoPreview && !logoError ? <img src={logoPreview} alt={`Logotipo de ${draft.name}`} onError={() => setLogoError(true)} className={`mx-auto rounded-lg object-contain ${compact ? 'h-12 max-w-28' : 'h-16 max-w-36'}`} /> : <Store className="mx-auto" style={{ color: primaryColor }} size={compact ? 27 : 29} weight="Outline" aria-hidden />}
      <h2 style={{ color: primaryColor }} className={`${compact ? 'mt-2 text-xl' : 'mt-3 text-2xl'} font-display font-bold`}>{draft.name}</h2>
      <p style={{ color: additionalColor }} className="mt-1 text-sm">{draft.slogan}</p>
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
        {isDeleting ? 'Eliminando...' : 'Eliminar logotipo'}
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
