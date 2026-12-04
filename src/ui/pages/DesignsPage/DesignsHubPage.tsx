import { useState } from 'react'
import { ArrowLeft2, ArrowRight, Box, FileText } from 'reicon-react'

type DesignsHubPageProps = {
  onBack: () => void
  onOpenIndividuals: () => void
  onOpenKits: () => void
}

export function DesignsHubPage({ onBack, onOpenIndividuals, onOpenKits }: DesignsHubPageProps) {
  const [isExiting, setIsExiting] = useState(false)

  const handleBack = () => {
    setIsExiting(true)
    window.setTimeout(onBack, 280)
  }

  return (
    <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} min-h-screen bg-paper px-4 py-5 text-ink sm:px-8 sm:py-8`}>
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center gap-4">
          <button type="button" onClick={handleBack} disabled={isExiting} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 transition hover:bg-ink/5 disabled:opacity-60">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <h1 className="text-2xl font-bold tracking-[-0.04em] sm:text-3xl">Diseños</h1>
        </header>

        <section className="mt-10">
          <p className="text-sm font-semibold text-creative-purple">Tu material comercial</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em] sm:text-4xl">¿Qué quieres ver?</h2>
          <p className="mt-2 text-sm leading-6 text-muted">Consulta diseños individuales o conjuntos preparados para tu negocio.</p>
        </section>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <DesignTypeCard icon={<FileText size={26} weight="Outline" />} title="Individuales" description="Menús, catálogos, presentaciones y piezas independientes." onClick={onOpenIndividuals} />
          <DesignTypeCard icon={<Box size={26} weight="Outline" />} title="Kits" description="Conjuntos de diseños que funcionan juntos para una misma ocasión." onClick={onOpenKits} />
        </div>
      </div>
    </main>
  )
}

function DesignTypeCard({ icon, title, description, onClick }: { icon: React.ReactNode; title: string; description: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-52 flex-col items-start rounded-3xl border border-border p-5 text-left transition hover:-translate-y-0.5 hover:border-ink/40 hover:bg-neutral/50">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-soft text-ink">{icon}</span>
      <span className="mt-7 flex w-full items-center justify-between gap-3">
        <strong className="font-display text-xl">{title}</strong>
        <ArrowRight size={20} weight="Outline" aria-hidden />
      </span>
      <span className="mt-2 text-sm leading-6 text-muted">{description}</span>
    </button>
  )
}
