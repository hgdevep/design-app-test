import { useState } from 'react'
import { createPortal } from 'react-dom'
import { FacebookMessengerShareButton, FacebookMessengerIcon, FacebookShareButton, FacebookIcon, LinkedinShareButton, LinkedinIcon, NativeShareButton, NativeShareLegacyIcon, TelegramShareButton, TelegramIcon, ThreadsShareButton, ThreadsIcon, WhatsappShareButton, WhatsappIcon, XShareButton, XIcon } from 'react-share'
import { ArrowLeft2, CheckCircle, Copy, X } from 'reicon-react'

type Props = { url: string; onBack: () => void; onClose: () => void }

export function ShareSheet({ url, onBack, onClose }: Props) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(url)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end bg-ink/40" role="presentation" onClick={onClose}>
      <section className="min-h-[240px] w-full rounded-t-3xl bg-white px-5 pb-8 pt-4 text-ink shadow-2xl sm:mx-auto sm:max-w-lg" role="dialog" aria-modal="true" aria-labelledby="basic-share-title" onClick={(event) => event.stopPropagation()}>
        <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-ink/15" aria-hidden />
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button type="button" onClick={onBack} aria-label="Volver a Más opciones" className="rounded-xl border border-ink/30 bg-paper p-2 text-ink transition hover:bg-ink/5"><ArrowLeft2 size={19} weight="Outline" aria-hidden /></button>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-creative-purple">Compartir diseño</p>
              <h2 id="basic-share-title" className="mt-1 text-lg font-bold text-ink">Elige dónde compartirlo</h2>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar compartir" className="rounded-full border border-ink/30 p-2 text-ink transition hover:bg-neutral"><X size={21} weight="Outline" aria-hidden /></button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NetworkShare label="WhatsApp"><WhatsappShareButton url={url}><WhatsappIcon size={46} /></WhatsappShareButton></NetworkShare>
          <NetworkShare label="Telegram"><TelegramShareButton url={url}><TelegramIcon size={46} /></TelegramShareButton></NetworkShare>
          <NetworkShare label="Facebook"><FacebookShareButton url={url}><FacebookIcon size={46} /></FacebookShareButton></NetworkShare>
          <NetworkShare label="X"><XShareButton url={url}><XIcon size={46} /></XShareButton></NetworkShare>
          <NetworkShare label="LinkedIn"><LinkedinShareButton url={url}><LinkedinIcon size={46} /></LinkedinShareButton></NetworkShare>
          <NetworkShare label="Threads"><ThreadsShareButton url={url}><ThreadsIcon size={46} /></ThreadsShareButton></NetworkShare>
          <NetworkShare label="Messenger"><FacebookMessengerShareButton url={url} appId={import.meta.env.VITE_FACEBOOK_APP_ID ?? ''}><FacebookMessengerIcon size={46} /></FacebookMessengerShareButton></NetworkShare>
          <NetworkShare label="Más opciones"><NativeShareButton resetButtonStyle url={url}><NativeShareLegacyIcon size={46} round /></NativeShareButton></NetworkShare>
        </div>
        <button type="button" onClick={() => void copy()} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-ink/15 bg-white text-sm font-bold text-ink transition hover:bg-neutral">
          {copied ? <CheckCircle size={18} weight="Filled" className="text-green-600" aria-hidden /> : <Copy size={18} weight="Outline" aria-hidden />}
          {copied ? 'Copiado' : 'Copiar enlace'}
        </button>
      </section>
    </div>,
    document.body,
  )
}

function NetworkShare({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex h-24 flex-col items-center justify-center gap-1.5 rounded-2xl border border-ink/10 bg-white text-xs font-semibold text-ink transition hover:border-creative-purple hover:bg-purple-soft">{children}<span>{label}</span></div>
}
