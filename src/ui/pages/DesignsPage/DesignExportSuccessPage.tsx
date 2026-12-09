import { CheckCircle } from 'reicon-react'
import { Button } from '@/ui/components/Button'

type DesignExportSuccessPageProps = {
  designName: string
  isImage: boolean
  isPaginatedImage?: boolean
  onViewDesign: () => void
}

export function DesignExportSuccessPage({ designName, isImage, isPaginatedImage = false, onViewDesign }: DesignExportSuccessPageProps) {
  return (
    <main className="screen-transition-forward flex min-h-screen items-center justify-center bg-paper px-5 py-12 text-center">
      <section className="w-full max-w-md">
        <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-acid-green">
          <CheckCircle size={43} weight="Filled" aria-hidden />
        </span>
        <p className="mt-8 text-lg font-bold text-creative-purple">Todo listo</p>
        <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-0.04em]">{isPaginatedImage ? 'Imágenes listas.' : isImage ? 'Imagen lista.' : 'PDF generado.'}</h1>
        <p className="mt-4 text-base leading-7 text-muted">{isImage ? `Las imágenes de ${designName} están listas.` : `La descarga del PDF de ${designName} se ha iniciado con el tamaño y la distribución seleccionados.`}</p>
        <div className="mt-8">
          <Button type="button" onClick={onViewDesign} className="w-full py-4">Volver al diseño</Button>
        </div>
      </section>
    </main>
  )
}
