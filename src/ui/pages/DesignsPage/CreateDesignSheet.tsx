import { useEffect, useRef, useState } from 'react'
import type { DesignTemplate } from '@/data/entities/DesignTemplate'
import { FullSheetMenu } from '@/ui/components/FullSheetMenu'

export function CreateDesignSheet({ load, onCreate, onClose }: {
  load: () => Promise<DesignTemplate[]>
  onCreate: (id: string, requestId: string) => Promise<void>
  onClose: () => void
}) {
  const [items, setItems] = useState<DesignTemplate[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const lock = useRef(false)
  const request = useRef<{ id: string; token: string } | null>(null)
  useEffect(() => {
    let cancelled = false
    void load().then((result) => { if (!cancelled) setItems(result) })
      .catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : 'No se pudo cargar el catálogo.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [load, retry])
  const create = async (id: string) => {
    if (lock.current) return
    if (request.current?.id !== id) request.current = { id, token: crypto.randomUUID() }
    lock.current = true; setSavingId(id); setError('')
    try { await onCreate(id, request.current.token); onClose() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo crear el diseño.') }
    finally { lock.current = false; setSavingId(null) }
  }
  const filtered = items.filter((item) => `${item.name} ${item.description}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
  return <FullSheetMenu title="Crear diseño individual" description="Elige una plantilla publicada para crear una copia propia." onClose={() => { if (!lock.current) onClose() }}>
    <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
      <label className="grid gap-2 text-sm"><span>Buscar plantilla</span><input type="search" value={search} disabled={Boolean(savingId)} onChange={(event) => setSearch(event.target.value)} className="rounded-xl border border-border px-4 py-3" /></label>
      {loading && <p className="mt-5 text-sm text-muted">Cargando plantillas…</p>}
      {error && <div role="alert" className="mt-5 rounded-xl border border-border p-4 text-sm">{error}<button type="button" disabled={loading || Boolean(savingId)} className="mt-2 block underline" onClick={() => { setLoading(true); setError(''); setRetry((value) => value + 1) }}>Actualizar catálogo</button></div>}
      {!loading && !error && filtered.length === 0 && <p className="mt-5 text-sm text-muted">No hay plantillas publicadas que coincidan.</p>}
      <div className="mt-5 grid gap-3">{filtered.map((item) => <article key={item.id} className="rounded-xl border border-border p-4">
        <h3 className="font-display text-lg font-semibold">{item.name}</h3>
        <p className="mt-1 text-xs text-muted">{item.modality === 'PHYSICAL' ? 'Física' : item.modality === 'BOTH' ? 'Física y digital' : 'Digital'}</p>
        {item.description && <p className="mt-3 text-sm">{item.description}</p>}
        <button type="button" disabled={Boolean(savingId)} onClick={() => void create(item.id)} className="mt-4 w-full rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-paper disabled:opacity-50">{savingId === item.id ? 'Creando diseño…' : 'Crear para mi negocio'}</button>
      </article>)}</div>
    </div>
  </FullSheetMenu>
}
