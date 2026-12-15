import { useEffect, useRef, useState } from 'react'
import type { DesignQrCode, DesignQrTarget } from '@/data/entities/DesignQrCode'
import { BottomSheetMenu } from '@/ui/components/BottomSheetMenu'
import { FullSheetMenu } from '@/ui/components/FullSheetMenu'
import { useDebounce } from '@/ui/hooks/useDebounce'
import type { Design } from '@/data/entities/Design'
import type { BusinessProfile } from '@/data/entities/BusinessProfile'
import { useFetch } from '@/ui/hooks/useFetch'
import { buildDesignDocument } from '@/helpers/designDocument'
import { isQrRedirectUrl } from '@/helpers/qrRedirect'
import { ChevronDown, CheckCircle, FileText, Search } from 'reicon-react'
import { Input } from '@/ui/components/Input'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'

export type LoadQrTargets = (search: string, page: number) => Promise<DesignQrTarget[]>

export function QrTargetSheet({ binding, loadTargets, loadDesign, business, onBack, onSave, onClose }: {
  binding: DesignQrCode | null
  loadTargets: LoadQrTargets
  onSave: (targetId: string, externalUrl?: string) => Promise<void>
  onClose: () => void
  loadDesign?: (id: string) => Promise<Design | null>
  business?: BusinessProfile
  onBack?: () => void
}) {
  const [search, setSearch] = useState('')
  const [mode, setMode] = useState<'digital' | 'external'>(binding && !binding.targetId ? 'external' : 'digital')
  const [externalUrl, setExternalUrl] = useState(() => {
    const value = binding && !binding.targetId ? binding.redirectUrl ?? 'https://' : 'https://'
    return value.startsWith('https://') ? value : 'https://'
  })
  const [pickerOpen, setPickerOpen] = useState(false)
  const [selectedTarget, setSelectedTarget] = useState<DesignQrTarget | null>(binding?.target ?? null)
  const debounced = useDebounce(search, 300)
  const [result, setResult] = useState<{ key: string; items: DesignQrTarget[]; page: number; more: boolean }>({ key: '', items: [], page: -1, more: false })
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [retry, setRetry] = useState(0)
  const key = `${mode}:${debounced}:${retry}`
  const activeKey = useRef(key)
  useEffect(() => { activeKey.current = key; return () => { activeKey.current = '' } }, [key])
  const saveLock = useRef(false)
  useEffect(() => {
    if (mode !== 'digital' || !pickerOpen) return
    let cancelled = false
    void loadTargets(debounced, 0).then((items) => {
      if (!cancelled) { setResult({ key, items, page: 0, more: items.length === 20 }); setError('') }
    }).catch((cause) => {
      if (!cancelled) { setResult({ key, items: [], page: 0, more: false }); setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los diseños.') }
    })
    return () => { cancelled = true }
  }, [key, debounced, loadTargets, mode, pickerOpen])
  const close = () => { if (!saveLock.current) onClose() }
  const save = async (targetId: string, url?: string) => {
    if (saveLock.current) return
    saveLock.current = true; setSaving(true); setError('')
    try { await onSave(targetId, url); onClose() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo guardar el QR.') }
    finally { saveLock.current = false; setSaving(false) }
  }
  const more = async () => {
    if (pending || result.key !== key) return
    const requestKey = key
    setPending(true); setError('')
    try {
      const items = await loadTargets(debounced, result.page + 1)
      if (activeKey.current === requestKey) setResult((current) => ({ key, items: [...current.items, ...items.filter((item) => !current.items.some((old) => old.id === item.id))], page: current.page + 1, more: items.length === 20 }))
    } catch (cause) { if (activeKey.current === requestKey) setError(cause instanceof Error ? cause.message : 'No se pudo cargar la página.') }
    finally { setPending(false) }
  }
  const link = mode === 'digital' ? selectedTarget?.id ?? '' : externalUrl
  const canSave = mode === 'digital' ? Boolean(selectedTarget?.id && selectedTarget.status === 'ACTIVE') : isQrRedirectUrl(externalUrl)
  return <><BottomSheetMenu title="Vinculación QR" onClose={close} onBack={() => { if (!saveLock.current) (onBack ?? onClose)() }} busy={saving} className="be-qr-target-menu">
    <div className="mt-4">
      {binding?.targetId && <LinkedDesignCard binding={binding} loadDesign={loadDesign} business={business} />}
      {binding && !binding.targetId && <section aria-label="Enlace vinculado" className="mb-5">
        <p className="text-xs text-muted">Enlace vinculado</p><p className="mt-2 break-all text-sm">{binding.redirectUrl}</p>
      </section>}
      <fieldset disabled={saving} className="mb-5 grid grid-cols-2 gap-3">
        <legend className="mb-3 text-sm font-semibold">Destino del QR</legend>
        {([['digital', 'Diseño digital'], ['external', 'Enlace']] as const).map(([value, label]) => {
          const selected = mode === value
          return <button key={value} type="button" aria-pressed={selected} onClick={() => { setMode(value); setError('') }}
            className={`flex min-h-12 items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${selected ? 'border-ink bg-neutral font-semibold' : 'border-border bg-paper hover:border-ink'}`}>
            <span>{label}</span>{selected && <CheckCircle size={21} weight="Filled" className="shrink-0 text-ink" aria-label="Seleccionado" />}
          </button>
        })}
      </fieldset>
      {mode === 'digital' ? <label className="grid gap-2 text-sm font-semibold"><span>Buscar diseño digital</span><button type="button" disabled={saving} onClick={() => { setPickerOpen(true); setError('') }}
        className="box-border flex w-full items-center justify-between rounded-xl border border-border bg-paper px-4 py-4 text-left text-base font-normal outline-none transition hover:border-ink/50 focus:border-ink focus:ring-2 focus:ring-acid-green">
        <span className={selectedTarget ? 'text-ink' : 'text-muted'}>{selectedTarget?.name ?? 'Seleccionar diseño'}</span><ChevronDown size={18} weight="Outline" aria-hidden />
      </button></label> : <div className="grid gap-4">
         <label className="grid gap-2 text-sm"><span>Enlace</span><input autoFocus type="url" inputMode="url" autoCapitalize="none"
          autoComplete="url" spellCheck={false} maxLength={2048} value={externalUrl} disabled={saving} required
           onChange={(event) => {
             const value = event.target.value
             const suffix = value.replace(/^(?:(?:https?):\/{0,2})+/i, '')
             setExternalUrl(`https://${suffix}`); setError('')
           }}
          className="min-w-0 rounded-xl border border-border px-4 py-3 text-base" /></label>
      </div>}
      <button type="button" disabled={saving || !canSave} onClick={() => void save(mode === 'digital' ? link : '', mode === 'external' ? externalUrl : undefined)}
        className="mt-5 min-h-12 w-full rounded-xl bg-ink px-4 py-3 font-semibold text-paper transition hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-50">Vincular QR</button>
      {error && <div role="alert" className="mt-4 rounded-xl border border-border p-4 text-sm">{error}{mode === 'digital' && <button type="button" disabled={saving} onClick={() => setRetry((value) => value + 1)} className="mt-2 block underline">Reintentar consulta</button>}</div>}
      {pickerOpen && <FullSheetMenu title="Diseño digital" onClose={() => setPickerOpen(false)}>
        <div className="relative mt-5"><Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} weight="Outline" aria-hidden />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar diseños" aria-label="Buscar diseño digital" className="h-11 pl-11 pr-4 text-sm" autoFocus /></div>
        {(result.key !== key || search !== debounced) ? <DesignTargetSkeleton /> : <div className="inventory-scroll mt-4 min-h-0 flex-1 overflow-y-auto divide-y divide-border border-y border-border">
          {result.items.map((target) => <button type="button" key={target.id} disabled={target.status !== 'ACTIVE'} onClick={() => { setSelectedTarget(target); setPickerOpen(false) }}
            className="flex w-full items-center gap-3 py-4 text-left transition hover:bg-neutral/60 disabled:opacity-50"><TargetPreview target={target} loadDesign={loadDesign} business={business} /><span className="min-w-0 flex-1"><small className="block truncate text-muted">{target.categoryName ?? 'Diseño digital'}</small><strong className="mt-1 block truncate font-display text-base font-bold">{target.name}</strong><small className="mt-2 block text-muted">{target.status === 'ACTIVE' ? selectedTarget?.id === target.id ? 'Seleccionado' : 'Diseño público' : 'No está público'}</small></span>
            {selectedTarget?.id === target.id && <CheckCircle size={23} weight="Filled" aria-label="Seleccionado" />}</button>)}
          {!result.items.length && !error && <p className="py-8 text-center text-sm text-muted">No encontramos diseños digitales.</p>}
          {result.more && <button type="button" disabled={pending} onClick={() => void more()} className="w-full py-4 text-sm font-semibold">{pending ? 'Cargando…' : 'Cargar más'}</button>}
        </div>}
        {error && <p role="alert" className="mt-4 text-sm">{error}<button type="button" onClick={() => setRetry((value) => value + 1)} className="ml-2 underline">Reintentar</button></p>}
      </FullSheetMenu>}
    </div>
  </BottomSheetMenu>{saving && <LoadingBackdrop label="Vinculando QR" />}</>
}

function DesignTargetSkeleton() {
  return <div aria-label="Cargando diseños digitales" className="mt-4 animate-pulse divide-y divide-border border-y border-border">{[1, 2, 3, 4, 5].map((item) => <div key={item} className="flex items-center justify-between py-5"><span className="h-4 w-48 rounded bg-neutral" /><span className="h-5 w-5 rounded-full bg-neutral" /></div>)}</div>
}

function TargetPreview({ target, loadDesign, business }: { target: DesignQrTarget; loadDesign?: (id: string) => Promise<Design | null>; business?: BusinessProfile }) {
  const preview = useFetch(() => loadDesign!(target.id), {
    cacheKey: `qr-target-preview:${business?.id ?? ''}:${target.id}`,
    enabled: Boolean(loadDesign),
  })
  const design = preview.data
  if (design && business) return <span className="flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-neutral ring-1 ring-black/5">
    <iframe title={`Vista previa de ${target.name}`} srcDoc={buildDesignDocument(design, {
      fonts: business.availableFonts, typography: business.visualIdentity.typography,
      colors: [...business.visualIdentity.colors].sort((left, right) => left.order - right.order).map((color) => color.value),
      logoUrl: business.visualIdentity.logoUrl, businessName: business.name, useBusinessBranding: true,
      hideScroll: true, mobileTypography: true, fitInventoryToContainer: true,
    })} sandbox="" scrolling="no" className="pointer-events-none h-full w-full border-0" />
  </span>
  if (target.thumbnailUrl) return <span className="flex h-24 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-neutral ring-1 ring-black/5"><img src={target.thumbnailUrl} alt="" className="h-full w-full object-cover" /></span>
  return <span className="flex h-24 w-20 shrink-0 items-center justify-center rounded-xl bg-neutral ring-1 ring-black/5"><FileText size={28} weight="Outline" aria-hidden /></span>
}

function LinkedDesignCard({ binding, loadDesign, business }: {
  binding: DesignQrCode
  loadDesign?: (id: string) => Promise<Design | null>
  business?: BusinessProfile
}) {
  // Metadata/document only: the linked preview never downloads its inventory.
  const target = useFetch(() => loadDesign!(binding.targetId!), {
    cacheKey: `qr-linked-design:${business?.id ?? ''}:${binding.targetId}`, enabled: Boolean(loadDesign && binding.targetId),
  })
  const design = target.data
  if (target.isLoading) return <div role="status" aria-label="Cargando diseño vinculado" className="mb-5 space-y-3 motion-safe:animate-pulse">
    <div aria-hidden className="space-y-3">
      <span className="block h-3 w-28 rounded-lg bg-neutral" />
      <span className="block h-6 w-3/4 rounded-lg bg-neutral" />
      <span className="block aspect-[16/10] w-full rounded-3xl bg-neutral" />
      <div className="flex gap-2"><span className="h-6 w-28 rounded-full bg-neutral" /><span className="h-6 w-16 rounded-full bg-neutral" /></div>
    </div>
  </div>
  return <section aria-label="Diseño vinculado" className="mb-5">
    <p className="text-xs text-muted">Diseño vinculado</p>
    {design && <p className="mt-3 text-xs text-muted">{design.categoryName}</p>}
    <h3 className="mt-1 font-display text-xl font-bold">{design?.name ?? binding.target?.name ?? 'Diseño no disponible'}</h3>
    {target.error && <p role="alert" className="mt-4 text-sm">{target.error.message}<button type="button" onClick={target.refetch} className="ml-2 underline">Reintentar</button></p>}
    {loadDesign && !target.isLoading && !target.error && !design && <p className="mt-4 text-sm text-muted">El diseño vinculado ya no está disponible.</p>}
    {design && business && <div className="mt-4 overflow-hidden rounded-3xl border border-border bg-neutral">
      <iframe title={`Vista previa de ${design.name}`} sandbox="" scrolling="no" className="pointer-events-none aspect-[16/10] w-full border-0"
        srcDoc={buildDesignDocument(design, {
          fonts: business.availableFonts, typography: business.visualIdentity.typography,
          colors: [...business.visualIdentity.colors].sort((a, b) => a.order - b.order).map((color) => color.value),
          logoUrl: business.visualIdentity.logoUrl, businessName: business.name, useBusinessBranding: true,
          hideScroll: true, mobileTypography: true, fitInventoryToContainer: true,
        })} />
    </div>}
    {(design ?? binding.target) && <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-semibold">
      <span className="rounded-full bg-purple-soft px-2.5 py-1">{(design ?? binding.target)?.modality === 'BOTH' ? 'Físico y digital' : 'Digital'}</span>
      <span className={`rounded-full px-2.5 py-1 ${(design ?? binding.target)?.status === 'ACTIVE' ? 'bg-acid-green' : 'bg-neutral'}`}>{(design ?? binding.target)?.status === 'ACTIVE' ? 'Activo' : 'No está público'}</span>
    </div>}
    {design?.description && <p className="mt-3 text-sm leading-6 text-muted">{design.description}</p>}
    {(design ?? binding.target)?.status !== 'ACTIVE' && <p className="mt-3 text-sm">Este destino ya no está público. Actívalo antes de imprimir.</p>}
  </section>
}
