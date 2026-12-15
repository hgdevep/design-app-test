import { useEffect, useRef, useState } from 'react'
import { ArrowLeft2 } from 'reicon-react'
import type { InventoryImportSummary, ScannedCatalog, ScannedCatalogItem } from '@/data/entities/ScannedCatalog'
import { captureInventoryPhoto } from '@/helpers/captureInventoryPhoto'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import { Button } from '@/ui/components/Button'
import { InventoryCreatedScreen } from './InventoryCreatedScreen'
import { ScannedInventoryReview } from './ScannedInventoryReview'

const scanErrorMessage = 'No hemos podido escanear tu inventario. Vuelve a intentarlo'

export function InventoryScanPage({ onBack, onGoToInventory, onAddMore, onScan, onImport }: {
  onBack: () => void
  onGoToInventory: () => void
  onAddMore: () => void
  onScan: (image: File) => Promise<ScannedCatalog>
  onImport: (items: ScannedCatalogItem[]) => Promise<void>
}) {
  const [catalog, setCatalog] = useState<ScannedCatalog | null>(null)
  const [importSummary, setImportSummary] = useState<InventoryImportSummary | null>(null)

  if (importSummary !== null) return <InventoryCreatedScreen importSummary={importSummary} onAddAnother={onAddMore} onGoToInventory={onGoToInventory} />
  if (catalog) return <ScannedInventoryReview catalog={catalog} onBack={() => setCatalog(null)} onExit={onGoToInventory} onImport={onImport} onDone={setImportSummary} />
  return <InventoryCamera onBack={onBack} onCapture={async (image) => {
    const result = await onScan(image)
    if (result.items.length === 0) throw new Error(scanErrorMessage)
    setCatalog(result)
  }} />
}

function InventoryCamera({ onBack, onCapture }: { onBack: () => void; onCapture: (image: File) => Promise<void> }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const pendingRef = useRef(false)
  const [ready, setReady] = useState(false)
  const [cameraError, setCameraError] = useState(false)
  const [scanError, setScanError] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    let stream: MediaStream | null = null
    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Cámara no disponible')
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } },
          audio: false,
        })
        if (cancelled) { stream.getTracks().forEach((track) => track.stop()); return }
        const video = videoRef.current
        if (!video) { stream.getTracks().forEach((track) => track.stop()); return }
        video.srcObject = stream
        await video.play()
        if (!cancelled && video.readyState >= 2) setReady(true)
      } catch {
        stream?.getTracks().forEach((track) => track.stop())
        if (!cancelled) { setReady(false); setCameraError(true) }
      }
    }
    void start()
    return () => {
      cancelled = true
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [attempt])

  const capture = async () => {
    if (!ready || pendingRef.current || !videoRef.current) return
    pendingRef.current = true
    setScanning(true)
    setScanError(false)
    try {
      const image = await captureInventoryPhoto(videoRef.current)
      await onCapture(image)
    } catch {
      setScanError(true)
    } finally {
      pendingRef.current = false
      setScanning(false)
    }
  }

  return <main className="fixed inset-0 h-[100dvh] overflow-hidden bg-ink text-paper">
    <video ref={videoRef} autoPlay muted playsInline onLoadedData={() => setReady(true)} onError={() => { setReady(false); setCameraError(true) }} className="absolute inset-0 h-full w-full object-cover" aria-label="Cámara para escanear inventario" />
    {scanning && <LoadingBackdrop label="Escaneando inventario" />}
    <header className="absolute inset-x-0 top-0 flex items-center gap-4 px-4 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <button type="button" onClick={onBack} disabled={scanning} aria-label="Volver" className="rounded-xl border border-paper/40 bg-ink p-3 disabled:opacity-50"><ArrowLeft2 size={18} weight="Outline" /></button>
    </header>
    {!ready && !cameraError && <p role="status" className="absolute inset-x-4 top-1/2 text-center text-sm">Activando cámara…</p>}
    <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-4 px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {cameraError ? <div className="max-w-sm text-center">
        <p role="alert" className="rounded-xl bg-ink px-4 py-3 text-sm">No se pudo acceder a la cámara. Permite el acceso a la cámara para escanear tu inventario.</p>
        <Button type="button" variant="secondary" onClick={() => { setCameraError(false); setReady(false); setAttempt((value) => value + 1) }} className="mt-4 bg-paper">Reintentar cámara</Button>
      </div> : <>
        {scanError ? <p role="alert" className="max-w-sm rounded-xl bg-ink px-4 py-3 text-center text-sm">No hemos podido escanear tu inventario. Vuelve a intentarlo</p>
          : <p className="max-w-sm rounded-xl bg-ink px-4 py-3 text-center text-sm">Encuadra tu catálogo completo y asegúrate de que el texto se vea con claridad.</p>}
        <button type="button" onClick={() => void capture()} disabled={!ready || scanning} aria-label={scanError ? 'Volver a tomar foto' : 'Tomar foto'} className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-paper p-1.5 focus:outline-none focus:ring-4 focus:ring-creative-purple disabled:opacity-40">
          <span className="h-full w-full rounded-full bg-paper" aria-hidden />
        </button>
        <span className="text-xs">{scanError ? 'Volver a tomar foto' : 'Tomar foto'}</span>
      </>}
    </div>
  </main>
}
