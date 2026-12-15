import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { ArrowLeft2, Download, X } from 'reicon-react'
import { Button } from '@/ui/components/Button'
import { useFetch } from '@/ui/hooks/useFetch'

type Props = { loadUrl: () => Promise<string>; onBack: () => void; onClose: () => void }

export function QrSheet({ loadUrl, onBack, onClose }: Props) {
  const destination = useFetch(loadUrl, { cacheKey: 'standalone-design-qr' })
  const [generated, setGenerated] = useState<{ url: string; image: string } | null>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const image = generated?.url === destination.data ? generated?.image ?? null : null
  const error = Boolean(destination.data && failedUrl === destination.data && !image)

  useEffect(() => {
    let active = true
    if (!destination.data) return
    const url = destination.data
    void QRCode.toDataURL(url, { width: 640, margin: 2, errorCorrectionLevel: 'M' })
      .then((value) => { if (active) setGenerated({ url, image: value }) })
      .catch(() => { if (active) setFailedUrl(url) })
    return () => { active = false }
  }, [destination.data])

  const download = async () => {
    if (!image) return
    const source = new Image()
    source.src = image
    await new Promise<void>((resolve, reject) => { source.onload = () => resolve(); source.onerror = () => reject(new Error('No se pudo preparar el QR')) })
    const canvas = document.createElement('canvas')
    canvas.width = source.naturalWidth
    canvas.height = source.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) return
    context.fillStyle = '#FFFFFF'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(source, 0, 0)
    const link = document.createElement('a')
    link.href = canvas.toDataURL('image/jpeg', 0.95)
    link.download = 'codigo-qr.jpg'
    link.click()
  }

  return <section id="basic-qr-sheet" role="dialog" aria-modal="false" aria-labelledby="basic-qr-title" className="be-sheet be-more-sheet">
    <header className="flex items-center justify-between px-5 py-3">
      <div className="flex items-center gap-3"><button type="button" onClick={onBack} aria-label="Volver a Más opciones" className="rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button><h2 id="basic-qr-title" className="font-display text-lg font-semibold">Código QR</h2></div>
      <button type="button" onClick={onClose} aria-label="Cerrar Código QR" className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button>
    </header>
    <div className="flex flex-col items-center px-5 pb-6 pt-2">
      {image && <img src={image} alt="Código QR del diseño" className="h-64 w-64 rounded-xl border border-border bg-white p-3" />}
      {destination.isLoading && <div role="status" aria-label="Cargando código QR" className="h-64 w-64 animate-pulse rounded-xl bg-neutral" />}
      {destination.error && <p className="text-sm text-ink" role="alert">{destination.error.message}<button type="button" onClick={destination.refetch} className="ml-2 underline">Reintentar</button></p>}
      {error && <p className="text-sm text-ink" role="alert">No se pudo generar el código QR.</p>}
      <p className="mt-4 text-center text-sm text-muted">Escanea este código para abrir el destino del QR.</p>
      <Button type="button" size="md" onClick={() => void download()} disabled={!image} className="mt-4 inline-flex w-full items-center justify-center gap-2"><Download size={18} weight="Outline" /> Descargar</Button>
    </div>
  </section>
}
