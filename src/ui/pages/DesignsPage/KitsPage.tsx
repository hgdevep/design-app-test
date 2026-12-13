import { useState } from 'react'
import { ArrowLeft2, ArrowRight, Box, FileText } from 'reicon-react'
import type { DesignKit } from '@/data/entities/DesignKit'
import type { DesignModality, DesignStatus } from '@/data/entities/Design'
import type { DesignTemplateKit } from '@/data/entities/DesignTemplateKit'
import { CreateKitSheet } from './CreateKitSheet'

export function KitsPage({ kits, onBack, onOpenKit, loadTemplates, onCreate }: { kits: DesignKit[]; onBack: () => void; onOpenKit: (id: string) => void; loadTemplates?: () => Promise<DesignTemplateKit[]>; onCreate?: (id: string, requestId: string) => Promise<void> }) {
  const [isExiting, setIsExiting] = useState(false)
  const [creating, setCreating] = useState(false)

  const handleBack = () => {
    setIsExiting(true)
    window.setTimeout(onBack, 280)
  }

  return (
    <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} min-h-screen bg-paper px-4 py-5 text-ink sm:px-8 sm:py-8`}>
      <div className="mx-auto max-w-5xl">
        <header className="flex items-center gap-4">
          <button type="button" onClick={handleBack} disabled={isExiting} aria-label="Volver a diseños" title="Volver a diseños" className="rounded-xl border border-ink/30 bg-paper p-3 transition hover:bg-ink/5 disabled:opacity-60">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <h1 className="text-2xl font-bold tracking-[-0.04em] sm:text-3xl">Kits</h1>
        </header>
        <p className="mt-5 text-sm leading-6 text-muted">Conjuntos de piezas que forman una solución completa para tu negocio.</p>
        {loadTemplates && onCreate && <button type="button" onClick={() => setCreating(true)} className="mt-5 rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-paper">Crear kit</button>}
        {creating && loadTemplates && onCreate && <CreateKitSheet load={loadTemplates} onCreate={onCreate} onClose={() => setCreating(false)} />}
        {kits.length > 0 ? (
          <div className="mt-7 divide-y divide-border border-y border-border">
            {kits.map((kit) => (
              <article key={kit.id} onClick={() => onOpenKit(kit.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onOpenKit(kit.id) }} role="button" tabIndex={0} className="group flex cursor-pointer items-center gap-3 py-4 transition hover:bg-neutral/40 sm:gap-5">
                <span className="flex h-24 w-20 shrink-0 flex-col items-center justify-center rounded-xl bg-ink text-paper sm:h-28 sm:w-24">
                  <Box size={28} weight="Outline" aria-hidden />
                  <strong className="mt-2 text-xs">{kit.items.length} piezas</strong>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-muted">Kit de diseños</span>
                  <strong className="mt-1 block font-display text-base leading-5 sm:text-lg">{kit.name}</strong>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    <KitBadge tone={kit.status === 'ACTIVE' ? 'green' : 'neutral'}>{statusLabel(kit.status)}</KitBadge>
                    {kit.items.slice(0, 2).map((item) => <KitBadge key={item.id}>{modalityLabel(item.modality)}</KitBadge>)}
                  </span>
                </span>
                <ArrowRight className="shrink-0 text-muted transition group-hover:text-ink" size={19} weight="Outline" aria-hidden />
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-10 flex flex-col items-center rounded-3xl bg-neutral px-6 py-16 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-purple-soft text-creative-purple"><FileText size={29} weight="Outline" aria-hidden /></span>
            <h2 className="mt-5 font-display text-xl font-bold">Aún no hay kits</h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-muted">Todavía no hay kits de diseños asociados a tu negocio.</p>
          </div>
        )}
      </div>
    </main>
  )
}

export function KitDetailPage({ kit, onBack, onOpenDesign }: { kit: DesignKit; onBack: () => void; onOpenDesign?: (id: string) => void }) {
  const [isExiting, setIsExiting] = useState(false)

  const handleBack = () => {
    setIsExiting(true)
    window.setTimeout(onBack, 280)
  }

  return (
    <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} min-h-screen bg-paper px-4 py-5 text-ink sm:px-8 sm:py-8`}>
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center gap-4">
          <button type="button" onClick={handleBack} disabled={isExiting} aria-label="Volver a kits" title="Volver a kits" className="rounded-xl border border-ink/30 bg-paper p-3 transition hover:bg-ink/5 disabled:opacity-60">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <div className="min-w-0">
            <p className="text-sm text-muted">Kit de diseños</p>
            <h1 className="truncate text-2xl font-bold tracking-[-0.04em] sm:text-3xl">{kit.name}</h1>
          </div>
        </header>
        <div className="mt-7 flex flex-wrap gap-2">
          <KitBadge tone={kit.status === 'ACTIVE' ? 'green' : 'neutral'}>{statusLabel(kit.status)}</KitBadge>
          <KitBadge>{`${kit.items.length} ${kit.items.length === 1 ? 'pieza' : 'piezas'}`}</KitBadge>
        </div>
        {kit.description && <p className="mt-4 text-sm leading-6 text-muted">{kit.description}</p>}
        <section className="mt-8">
          <h2 className="font-display text-xl font-bold">Diseños incluidos</h2>
          <div className="mt-4 divide-y divide-border border-y border-border">
            {kit.items.map((item) => (
              <div key={item.id} className="flex items-center gap-3 py-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-neutral"><FileText size={22} weight="Outline" aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-sm font-semibold">{item.designName}</h3>
                  <p className="mt-1 text-xs text-muted">{item.categoryName} · {modalityLabel(item.modality)}</p>
                </div>
                <span className={`shrink-0 text-xs font-semibold ${item.required ? 'text-ink' : 'text-muted'}`}>{item.required ? 'Incluido' : 'Opcional'}</span>
                {onOpenDesign && <button type="button" className="rounded-xl border border-border px-3 py-2 text-sm" onClick={() => onOpenDesign(item.designId)}>Editar</button>}
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}

function KitBadge({ children, tone = 'purple' }: { children: string; tone?: 'purple' | 'green' | 'neutral' }) {
  const styles = tone === 'green' ? 'bg-acid-green text-ink' : tone === 'neutral' ? 'bg-neutral text-muted' : 'bg-purple-soft text-ink'
  return <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${styles}`}>{children}</span>
}

function modalityLabel(modality: DesignModality): string {
  if (modality === 'BOTH') return 'Físico y digital'
  return modality === 'PHYSICAL' ? 'Físico' : 'Digital'
}

function statusLabel(status: DesignStatus): string {
  if (status === 'ACTIVE') return 'Activo'
  if (status === 'INACTIVE') return 'Inactivo'
  if (status === 'ARCHIVED') return 'Archivado'
  return 'En preparación'
}
