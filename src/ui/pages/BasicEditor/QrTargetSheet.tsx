import { useEffect, useRef, useState } from 'react'
import type { DesignQrCode, DesignQrTarget } from '@/data/entities/DesignQrCode'
import { FullSheetMenu } from '@/ui/components/FullSheetMenu'
import { useDebounce } from '@/ui/hooks/useDebounce'

export type LoadQrTargets = (search: string, page: number) => Promise<DesignQrTarget[]>

export function QrTargetSheet({ binding, loadTargets, onSave, onClose }: {
  binding: DesignQrCode | null
  loadTargets: LoadQrTargets
  onSave: (targetId: string) => Promise<void>
  onClose: () => void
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
  return <FullSheetMenu title="Diseño vinculado al QR" onClose={close} description={locked ? 'Destino obligatorio de este kit.' : 'Elige un diseño digital de tu negocio.'}>
    <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
      {binding?.target && <div className="mb-5 rounded-xl border border-border bg-neutral p-4"><p className="text-xs text-muted">Destino actual</p><p className="mt-1 font-semibold">{binding.target.name}</p>
        {binding.target.status !== 'ACTIVE' && <p className="mt-2 text-sm">Este destino ya no está público. Actívalo antes de imprimir.</p>}</div>}
      {locked ? <p className="text-sm leading-6">Vinculado al diseño digital de este kit. No se puede cambiar desde el negocio.</p> : <>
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
      <p className="mt-5 text-xs leading-5 text-muted">Cambiar el destino genera otro QR. Los habladores ya impresos conservan su enlace anterior.</p>
    </div>
  </FullSheetMenu>
}
