import { useEffect, useRef, useState } from 'react'
import type { DesignTemplateKit } from '@/data/entities/DesignTemplateKit'
import { FullSheetMenu } from '@/ui/components/FullSheetMenu'

export function CreateKitSheet({ load, onCreate, onClose }: {
  load: () => Promise<DesignTemplateKit[]>
  onCreate: (id: string, requestId: string) => Promise<void>
  onClose: () => void
}) {
  const [items, setItems] = useState<DesignTemplateKit[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const request = useRef<{ id: string; token: string } | null>(null)
  const lock = useRef(false)
  useEffect(() => {
    let cancelled = false
    void load().then((result) => { if (!cancelled) setItems(result) })
      .catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : 'No se pudo cargar el catálogo.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [load, reload])
  const create = async (id: string) => {
    if (lock.current) return
    if (request.current?.id !== id) request.current = { id, token: crypto.randomUUID() }
    lock.current = true; setSaving(true); setSavingId(id); setError('')
    try { await onCreate(id, request.current.token); onClose() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'No se pudo crear el kit.') }
    finally { lock.current = false; setSaving(false); setSavingId(null) }
  }
  return <FullSheetMenu title="Crear kit de diseños" description="Cada kit crea copias independientes para tu negocio." onClose={() => { if (!lock.current) onClose() }}>
    <div className="mt-5 min-h-0 flex-1 overflow-y-auto">
      {loading && <p className="text-sm text-muted">Cargando kits disponibles…</p>}
      {error && <div role="alert" className="mb-4 rounded-xl border border-border p-4 text-sm">{error}<button disabled={saving || loading} type="button" className="mt-2 block underline" onClick={() => { setLoading(true); setError(''); setReload((value) => value + 1) }}>Actualizar catálogo</button></div>}
      {!loading && !error && items.length === 0 && <p className="text-sm text-muted">Aún no hay kits disponibles. Deben estar publicadas todas sus plantillas.</p>}
      <div className="grid gap-3">{items.map((kit) => <article key={kit.id} className="rounded-xl border border-border p-4">
        <h3 className="font-display text-lg font-semibold">{kit.name}</h3><p className="mt-1 text-xs text-muted">{kit.templateIds.length} diseños</p>
        {kit.description && <p className="mt-3 text-sm">{kit.description}</p>}
        {Object.keys(kit.qrTargets ?? {}).length > 0 && <p className="mt-3 text-xs text-muted">Incluye QR vinculado automáticamente a los diseños digitales de este kit.</p>}
        <button type="button" disabled={saving} onClick={() => void create(kit.id)} className="mt-4 w-full rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-paper disabled:opacity-50">{savingId === kit.id ? 'Creando kit…' : 'Crear para mi negocio'}</button>
      </article>)}</div>
    </div>
  </FullSheetMenu>
}
