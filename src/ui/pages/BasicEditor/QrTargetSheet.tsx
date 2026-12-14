import { useEffect, useRef, useState } from 'react'
import type { DesignQrCode, DesignQrTarget } from '@/data/entities/DesignQrCode'
import { BottomSheetMenu } from '@/ui/components/BottomSheetMenu'
import { useDebounce } from '@/ui/hooks/useDebounce'
import type { Design } from '@/data/entities/Design'
import type { BusinessProfile } from '@/data/entities/BusinessProfile'
import { useFetch } from '@/ui/hooks/useFetch'
import { buildDesignDocument } from '@/helpers/designDocument'

export type LoadQrTargets = (search: string, page: number) => Promise<DesignQrTarget[]>

export function QrTargetSheet({ binding, loadTargets, loadDesign, business, onBack, onSave, onClose }: {
  binding: DesignQrCode | null
  loadTargets: LoadQrTargets
  onSave: (targetId: string) => Promise<void>
  onClose: () => void
  loadDesign?: (id: string) => Promise<Design | null>
  business?: BusinessProfile
  onBack?: () => void
}) {
  const [search, setSearch] = useState('')
  const debounced = useDebounce(search, 300)
  const [result, setResult] = useState<{ key: string; items: DesignQrTarget[]; page: number; more: boolean }>({ key: '', items: [], page: -1, more: false })
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [retry, setRetry] = useState(0)
  const key = `${debounced}:${retry}`
  const activeKey = useRef(key)
  useEffect(() => { activeKey.current = key; return () => { activeKey.current = '' } }, [key])
  const saveLock = useRef(false)
  const locked = binding?.lockedByKit === true
  useEffect(() => {
    if (locked) return
    let cancelled = false
    void loadTargets(debounced, 0).then((items) => {
      if (!cancelled) { setResult({ key, items, page: 0, more: items.length === 20 }); setError('') }
    }).catch((cause) => {
      if (!cancelled) { setResult({ key, items: [], page: 0, more: false }); setError(cause instanceof Error ? cause.message : 'No se pudieron cargar los diseños.') }
    })
    return () => { cancelled = true }
  }, [key, debounced, loadTargets, locked])
  const close = () => { if (!saveLock.current) onClose() }
  const save = async (targetId: string) => {
    if (saveLock.current || locked) return
    saveLock.current = true; setSaving(true); setError('')
    try { await onSave(targetId); onClose() }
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
  return <BottomSheetMenu title="Vinculación QR" onClose={close} onBack={() => { if (!saveLock.current) (onBack ?? onClose)() }} busy={saving} className="be-qr-target-menu">
    <div className="mt-4">
      <p className="mb-4 text-sm text-muted">{locked ? 'Destino obligatorio de este kit.' : 'Elige un diseño digital de tu negocio.'}</p>
      {binding && <LinkedDesignCard binding={binding} loadDesign={loadDesign} business={business} />}
      {!locked && <>
        <label className="grid gap-2 text-sm"><span>Buscar diseño digital</span><input autoFocus type="search" maxLength={180} value={search} disabled={saving}
          onChange={(event) => setSearch(event.target.value)} className="rounded-xl border border-border px-4 py-3" /></label>
        {(result.key !== key || search !== debounced) ? <p className="py-5 text-sm text-muted">Cargando diseños…</p> : <div className="mt-4 grid gap-3">
          {result.items.map((target) => <button type="button" key={target.id} disabled={saving || target.status !== 'ACTIVE'} onClick={() => void save(target.id)}
            className="rounded-xl border border-border p-4 text-left disabled:opacity-50"><span className="block font-semibold">{target.name}</span>
            <span className="mt-1 block text-xs text-muted">{target.status === 'ACTIVE' ? binding?.targetId === target.id ? 'Seleccionado' : 'Diseño público · seleccionar' : 'No está público · no seleccionable'}</span></button>)}
          {!result.items.length && !error && <p className="text-sm text-muted">No hay diseños digitales que coincidan. Crea y activa uno para vincularlo.</p>}
          {result.more && <button type="button" disabled={pending || saving} onClick={() => void more()} className="rounded-xl border border-border p-3">{pending ? 'Cargando…' : 'Cargar más'}</button>}
        </div>}
      </>}
      {error && <div role="alert" className="mt-4 rounded-xl border border-border p-4 text-sm">{error}<button type="button" disabled={saving} onClick={() => setRetry((value) => value + 1)} className="mt-2 block underline">Reintentar consulta</button></div>}
      {saving && <p role="status" className="mt-4 text-sm">Guardando destino…</p>}
    </div>
  </BottomSheetMenu>
}

function LinkedDesignCard({ binding, loadDesign, business }: {
  binding: DesignQrCode
  loadDesign?: (id: string) => Promise<Design | null>
  business?: BusinessProfile
}) {
  // Metadata/document only: the linked preview never downloads its inventory.
  const target = useFetch(() => loadDesign!(binding.targetId), {
    cacheKey: `qr-linked-design:${business?.id ?? ''}:${binding.targetId}`, enabled: Boolean(loadDesign),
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
