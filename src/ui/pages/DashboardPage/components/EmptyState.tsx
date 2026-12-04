import { Button } from '@/ui/components/Button'
import { Sparkles } from 'reicon-react'

export function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="rounded-3xl border border-dashed border-border bg-neutral px-6 py-16 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-acid-green text-ink"><Sparkles size={24} weight="Outline" aria-hidden /></div>
      <h2 className="mt-5 text-xl font-bold text-ink">Tu espacio está listo</h2>
      <p className="mx-auto mt-2 max-w-md text-muted">Crea un proyecto para capturar una hipótesis y empezar a aprender.</p>
      <Button className="mt-6" onClick={onCreate}>Crear proyecto</Button>
    </div>
  )
}
