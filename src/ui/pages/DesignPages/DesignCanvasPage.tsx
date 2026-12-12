import { useState } from 'react'
import { ArrowLeft2, Bank as BankIcon, CardPos, CheckCircle, Copy, X } from 'reicon-react'
import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import type { PaymentMethod } from '@/data/entities/PaymentMethod'
import type { BusinessFont, BusinessTypography } from '@/data/entities/BusinessFont'
import { contrastTextColor } from '@/helpers/imageTone'
import { buildDesignDocument } from '@/helpers/designDocument'
import { pointOfSaleDescription } from '@/helpers/paymentMethods'

export type PaymentMethodsTheme = {
  backgroundColor?: string
  titleColor?: string
  subtitleColor?: string
  textColor?: string
  primaryColor?: string
  titleFontFamily?: string
  subtitleFontFamily?: string
  bodyFontFamily?: string
}

type DesignCanvasPageProps = {
  design: Design
  products: Item[]
  paymentMethods: PaymentMethod[]
  businessName: string
  logoUrl?: string | null
  primaryColor: string
  secondaryColor: string
  fonts: BusinessFont[]
  typography: BusinessTypography
  colors: string[]
  onBack: () => void
}

export function DesignCanvasPage({ design, products, paymentMethods, businessName, logoUrl, primaryColor, secondaryColor, fonts, typography, colors, onBack }: DesignCanvasPageProps) {
  const [showPaymentMethods, setShowPaymentMethods] = useState(false)
  const canShowPaymentMethods = design.showPaymentMethods === true && paymentMethods.length > 0

  return (
    <main className="relative h-[100dvh] overflow-hidden bg-paper">
      <iframe title={`Diseño completo: ${design.name}`} srcDoc={buildDesignDocument(design, { products, fonts, typography, colors, businessName, logoUrl, useBusinessBranding: true, mobileTypography: true, fitInventoryToContainer: true, hideScroll: true, includePaymentSpace: canShowPaymentMethods })} sandbox="" className="h-full w-full border-0 bg-paper" />
      <button type="button" onClick={onBack} aria-label="Volver al detalle" title="Volver al detalle" className="absolute left-4 top-4 z-10 rounded-xl border border-ink/20 bg-paper/90 p-3 text-ink shadow-sm backdrop-blur transition hover:bg-paper sm:left-8 sm:top-8">
        <ArrowLeft2 size={18} weight="Outline" aria-hidden />
      </button>
      {canShowPaymentMethods && <button type="button" onClick={() => setShowPaymentMethods(true)} className="fixed inset-x-0 bottom-0 z-20 flex min-h-14 w-full items-center justify-center px-5 py-3 text-sm font-bold transition-opacity hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-creative-purple focus:ring-offset-2" style={{ backgroundColor: primaryColor, color: contrastTextColor(primaryColor), boxShadow: `0 -4px 16px ${secondaryColor}33`, paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>Métodos de pago</button>}
      {showPaymentMethods && <PaymentMethodsSheet methods={paymentMethods} businessName={businessName} onClose={() => setShowPaymentMethods(false)} />}
    </main>
  )
}

export function PaymentMethodsSheet({ methods, businessName, onClose, theme }: { methods: PaymentMethod[]; businessName: string; onClose: () => void; theme?: PaymentMethodsTheme }) {
  return (
    <div className="fixed inset-0 z-30 flex items-end bg-ink/40" role="presentation" onClick={onClose}>
      <section className="max-h-[85dvh] w-full overflow-y-auto rounded-t-3xl bg-paper px-5 pb-8 pt-5 text-ink shadow-2xl" style={{ backgroundColor: theme?.backgroundColor, color: theme?.textColor, fontFamily: theme?.bodyFontFamily }} role="dialog" aria-modal="true" aria-labelledby="design-payment-methods-title" onClick={(event) => event.stopPropagation()}>
        <header className="flex items-center justify-between">
          <h2 id="design-payment-methods-title" className="text-xl font-bold" style={{ color: theme?.titleColor, fontFamily: theme?.titleFontFamily }}>Métodos de pago</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-full border border-ink/30 p-2"><X size={20} weight="Outline" aria-hidden /></button>
        </header>
        <div className="mt-5 space-y-3">
          {methods.map((method) => <PaymentMethodCard key={method.id} method={method} businessName={businessName} theme={theme} />)}
        </div>
      </section>
    </div>
  )
}

function PaymentMethodCard({ method, businessName, theme }: { method: PaymentMethod; businessName: string; theme?: PaymentMethodsTheme }) {
  const [copied, setCopied] = useState(false)
  if (method.type === 'PUNTO_VENTA') return <article className="rounded-2xl border border-border p-4" style={{ borderColor: theme?.subtitleColor }}>
    <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral"><CardPos size={20} weight="Outline" aria-hidden /></span><strong style={{ color: theme?.titleColor, fontFamily: theme?.titleFontFamily }}>Punto de venta</strong></div>
    <p className="mt-3 text-sm leading-6" style={{ color: theme?.textColor }}>{pointOfSaleDescription}</p>
  </article>
  const copyText = [
    method.type === 'TRANSFERENCIA' ? method.beneficiary ?? businessName : businessName,
    formatIdentification(method.identification, method.identificationType),
    method.type === 'PAGO_MOVIL' ? formatPhone(method.phone ?? '') : method.accountNumber ?? '',
    `${method.bank.sudebanCode} - ${method.bank.name}`,
  ].join('\n')

  const copyPaymentData = async () => {
    await navigator.clipboard.writeText(copyText)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }

  return (
    <article className="rounded-2xl border border-border p-4" style={{ borderColor: theme?.subtitleColor }}>
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral"><BankIcon size={20} weight="Outline" aria-hidden /></span>
        <div><strong className="block" style={{ color: theme?.titleColor, fontFamily: theme?.titleFontFamily }}>{method.type === 'PAGO_MOVIL' ? 'Pago móvil' : 'Transferencia'}</strong><span className="text-sm text-muted" style={{ color: theme?.subtitleColor, fontFamily: theme?.subtitleFontFamily }}>{method.bank.name}</span></div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3 text-sm" style={{ borderColor: theme?.subtitleColor }}>
        <CopyDetail label={method.identificationType === 'RIF' ? 'RIF' : 'Cédula'} value={formatIdentification(method.identification, method.identificationType)} theme={theme} />
        {method.type === 'PAGO_MOVIL' ? <CopyDetail label="Teléfono" value={formatPhone(method.phone ?? '')} theme={theme} /> : <><CopyDetail label="Beneficiario" value={method.beneficiary ?? ''} theme={theme} /><CopyDetail label="Cuenta" value={method.accountNumber ?? ''} theme={theme} /></>}
      </dl>
      <div className="mt-4">
        <button type="button" onClick={() => void copyPaymentData()} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink text-sm font-semibold text-paper transition hover:bg-ink/85" style={{ backgroundColor: theme?.primaryColor, color: theme?.backgroundColor, fontFamily: theme?.titleFontFamily }}>
          {copied ? <CheckCircle size={18} weight="Filled" className="text-acid-green" aria-hidden /> : <Copy size={18} weight="Outline" aria-hidden />}
          {copied ? 'Datos copiados' : 'Copiar datos'}
        </button>
      </div>
    </article>
  )
}

function CopyDetail({ label, value, theme }: { label: string; value: string; theme?: PaymentMethodsTheme }) {
  const [copied, setCopied] = useState(false)
  const copyValue = async () => {
    await navigator.clipboard.writeText(value)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1400)
  }
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted" style={{ color: theme?.subtitleColor, fontFamily: theme?.subtitleFontFamily }}>{label}</dt>
      <dd className="mt-0.5 truncate font-medium" style={{ color: theme?.textColor, fontFamily: theme?.bodyFontFamily }}>{value}</dd>
      <button type="button" onClick={() => void copyValue()} className="mt-2 flex h-9 items-center justify-center gap-1.5 rounded-lg border border-ink bg-paper px-3 text-xs font-semibold text-ink transition hover:bg-neutral" aria-label={`Copiar ${label.toLocaleLowerCase()}`}>
        {copied ? <CheckCircle size={15} weight="Filled" className="text-green-600" aria-hidden /> : <Copy size={15} weight="Outline" aria-hidden />}
        {copied ? 'Copiado' : 'Copiar'}
      </button>
    </div>
  )
}

function formatIdentification(value: string, type: PaymentMethod['identificationType']): string {
  const normalized = value.replace(/[^0-9]/g, '')
  const grouped = normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${type === 'RIF' ? value.charAt(0).toUpperCase() : 'V'}-${grouped}`
}

function formatPhone(value: string): string {
  const normalized = value.replace(/\D/g, '')
  if (normalized.length !== 11) return value
  return `${normalized.slice(0, 4)}-${normalized.slice(4, 7)}.${normalized.slice(7, 9)}.${normalized.slice(9)}`
}
