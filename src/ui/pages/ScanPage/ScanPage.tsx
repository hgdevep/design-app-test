import { useEffect, useRef, useState } from 'react'
import type { BusinessProfile } from '@/data/entities/BusinessProfile'
import type { DesignQrCode, DesignQrTarget } from '@/data/entities/DesignQrCode'
import { QrTargetSheet } from '@/ui/pages/BasicEditor/QrTargetSheet'
import { ArrowLeft, Qr } from 'reicon-react'

type ScannedQr = { sourceId: string; binding: DesignQrCode }

export function ScanPage({ business, loadQr, loadTargets, loadDesign, onSave, onBack, onDone }: {
  business: BusinessProfile
  loadQr: (code: string) => Promise<ScannedQr | null>
  loadTargets: (sourceId: string, search: string, page: number) => Promise<DesignQrTarget[]>
  loadDesign: (id: string) => Promise<import('@/data/entities/Design').Design | null>
  onSave: (sourceId: string, targetId: string, externalUrl?: string) => Promise<void>
  onBack: () => void
  onDone: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const frameRef = useRef<number | undefined>(undefined)
  const checkingRef = useRef(false)
  const scannedRef = useRef(false)
  const [message, setMessage] = useState('')
  const [scanned, setScanned] = useState<ScannedQr | null>(null)
  const [checking, setChecking] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (scanned) return
    const start = async () => {
      const BarcodeDetectorCtor = (window as unknown as { BarcodeDetector?: new (options?: { formats?: string[] }) => { detect(video: HTMLVideoElement): Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector
      if (!BarcodeDetectorCtor) { setMessage('Tu navegador no permite escanear códigos QR.'); return }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (cancelled) { stream.getTracks().forEach((track) => track.stop()); return }
        streamRef.current = stream
        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        await video.play()
        setCameraReady(true)
        const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] })
        const scan = async () => {
          if (cancelled || checkingRef.current || scannedRef.current) return
          try {
            const results = await detector.detect(video)
            const value = results[0]?.rawValue
            if (value) {
              const code = qrCodeFromValue(value)
              if (!code) {
                setMessage('El QR escaneado no es válido. Vuelve a intentarlo.')
                frameRef.current = requestAnimationFrame(() => void scan())
                return
              }
              checkingRef.current = true
              setChecking(true)
              const found = await loadQr(code)
              if (!found) {
                setMessage('El QR escaneado no es válido. Vuelve a intentarlo.')
                checkingRef.current = false
              } else {
                scannedRef.current = true
                setScanned(found)
              }
              setChecking(false)
              if (!found) frameRef.current = requestAnimationFrame(() => void scan())
              return
            }
          } catch { /* Camera frames can fail while the device changes focus. */ }
          frameRef.current = requestAnimationFrame(() => void scan())
        }
        frameRef.current = requestAnimationFrame(() => void scan())
      } catch {
        setMessage('No se pudo acceder a la cámara. Permite el acceso para escanear un QR.')
      }
    }
    void start()
    return () => {
      cancelled = true
      if (frameRef.current !== undefined) cancelAnimationFrame(frameRef.current)
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [loadQr, scanned])

  if (scanned) return <div className="min-h-screen bg-ink"><QrTargetSheet binding={scanned.binding} loadTargets={(search, page) => loadTargets(scanned.sourceId, search, page)} loadDesign={loadDesign} business={business}
    onBack={() => { scannedRef.current = false; setScanned(null) }} onClose={onDone} onSave={(targetId, externalUrl) => onSave(scanned.sourceId, targetId, externalUrl)} /></div>

  return <main className="flex min-h-screen flex-col bg-ink px-6 pb-10 text-paper">
    <header className="flex items-center gap-4 pt-6">
      <button type="button" onClick={onBack} className="flex h-11 w-11 items-center justify-center rounded-full bg-paper/10" aria-label="Volver"><ArrowLeft size={21} weight="Outline" /></button>
      <h1 className="font-display text-xl font-bold">Escanear QR</h1>
    </header>
    <section className="flex flex-1 flex-col items-center justify-center">
      <div className="relative aspect-square w-full max-w-[300px] overflow-hidden rounded-3xl border-2 border-paper/80">
        <video ref={videoRef} className="h-full w-full object-cover" muted playsInline aria-label="Vista de la cámara para escanear QR" />
        <span className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-acid-green" />
        {!cameraReady && <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink text-center"><Qr size={48} weight="Outline" /><p className="max-w-[220px] text-sm text-paper/70">{message || 'Activando cámara…'}</p></div>}
      </div>
      <p className={`mt-8 text-center text-sm ${message ? 'text-red-400' : 'text-paper/70'}`}>{checking ? 'Consultando QR…' : message || 'Apunta la cámara al código QR'}</p>
    </section>
  </main>
}

function qrCodeFromValue(value: string): string | null {
  try {
    const url = new URL(value)
    const configured = import.meta.env.VITE_LIVE_PUBLIC_APP_URL ?? ''
    const expected = new URL(configured)
    if (url.origin !== expected.origin) return null
    const match = url.pathname.match(/^\/q\/(\d{16,40})\/?$/)
    return match?.[1] ?? null
  } catch { return null }
}
