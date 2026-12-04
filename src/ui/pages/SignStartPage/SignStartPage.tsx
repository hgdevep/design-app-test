import { ArrowRight, Login, UserAdd } from 'reicon-react'
import { Button } from '@/ui/components/Button'

type SignStartPageProps = {
  onSignIn: () => void
  onSignUp: () => void
}

export function SignStartPage({ onSignIn, onSignUp }: SignStartPageProps) {
  return (
    <main className="flex min-h-screen items-start justify-center overflow-x-clip px-5 py-8 sm:items-center sm:py-12">
      <section className="w-full max-w-md">
        <p className="text-lg font-bold tracking-[0.02em] text-creative-purple">Bienvenido de nuevo</p>
        <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] text-ink sm:text-5xl">Crea o accede a tu cuenta</h1>
        <p className="mt-3 text-base leading-7 text-muted">Crea o accede a tu cuenta para continuar.</p>
        <div className="mt-10 grid gap-3">
          <Button className="flex w-full items-center px-5 py-4 text-left" onClick={onSignUp}>
            <span className="flex w-full items-center justify-between gap-2"><span className="flex items-center gap-2"><UserAdd size={18} weight="Outline" aria-hidden /><span>Crear mi cuenta</span></span><ArrowRight size={18} weight="Outline" aria-hidden /></span>
          </Button>
          <Button variant="secondary" className="flex w-full items-center px-5 py-4 text-left" onClick={onSignIn}>
            <span className="flex w-full items-center justify-between gap-2"><span className="flex items-center gap-2"><Login size={18} weight="Outline" aria-hidden /><span>Acceder a mi cuenta</span></span><ArrowRight size={18} weight="Outline" aria-hidden /></span>
          </Button>
        </div>
      </section>
    </main>
  )
}
