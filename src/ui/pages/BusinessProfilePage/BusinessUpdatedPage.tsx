import { CheckCircle } from 'reicon-react'
import { Button } from '@/ui/components/Button'

type BusinessUpdatedPageProps = {
  onViewBusiness: () => void
  onGoHome: () => void
}

export function BusinessUpdatedPage({ onViewBusiness, onGoHome }: BusinessUpdatedPageProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-paper px-5 py-12 text-center">
      <section className="w-full max-w-md">
        <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-acid-green">
          <CheckCircle size={43} weight="Filled" aria-hidden />
        </span>
        <p className="mt-8 text-lg font-bold text-creative-purple">Todo listo</p>
        <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-0.04em]">Negocio actualizado.</h1>
        <p className="mt-4 text-base leading-7 text-muted">La información de tu negocio se guardó correctamente.</p>
        <div className="mt-8 space-y-3">
          <Button type="button" onClick={onViewBusiness} className="w-full py-4">Ver mi negocio</Button>
          <Button type="button" variant="secondary" onClick={onGoHome} className="w-full py-4">Ir al inicio</Button>
        </div>
      </section>
    </main>
  )
}
