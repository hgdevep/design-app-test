import { useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft2, ArrowRight, Bank as BankIcon, CardPos, CheckCircle, ChevronDown, Plus, Search, Wallet } from 'reicon-react'
import type { Bank, CreatePaymentMethodInput, IdentificationType, PaymentMethod, PaymentMethodType } from '@/data/entities/PaymentMethod'
import { Button } from '@/ui/components/Button'
import { FullSheetMenu } from '@/ui/components/FullSheetMenu'
import { Input } from '@/ui/components/Input'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import { ValidatedInput } from '@/ui/components/ValidatedInput'
import { PointOfSaleNotice } from '@/ui/components/PointOfSaleNotice'
import { normalizePaymentMethodInput, paymentMethodLabels, pointOfSaleDescription, validatePaymentMethodInput } from '@/helpers/paymentMethods'

type PaymentMethodsPageProps = {
  banks: Bank[]
  methods: PaymentMethod[]
  onBack: () => void
  onOpenPaymentMethod: (paymentMethodId: string) => void
  onCreate: (input: Omit<CreatePaymentMethodInput, 'businessId'>) => Promise<PaymentMethod>
}

type FormState = {
  type: PaymentMethodType
  bankId: string
  identificationType: IdentificationType
  identification: string
  phone: string
  beneficiary: string
  accountNumber: string
}

const emptyForm: FormState = {
  type: 'PAGO_MOVIL',
  bankId: '',
  identificationType: 'CEDULA',
  identification: '',
  phone: '',
  beneficiary: '',
  accountNumber: '',
}

export function PaymentMethodsPage({ banks, methods, onBack, onOpenPaymentMethod, onCreate }: PaymentMethodsPageProps) {
  const [isAdding, setIsAdding] = useState(false)
  const [isExiting, setIsExiting] = useState(false)
  const handleBack = () => {
    if (isExiting) return
    setIsExiting(true)
    window.setTimeout(onBack, 280)
  }
  const handleOpen = (id: string) => {
    if (isExiting) return
    setIsExiting(true)
    window.setTimeout(() => onOpenPaymentMethod(id), 280)
  }

  if (isAdding) {
    return (
      <PaymentMethodWizard
        banks={banks}
        hasPointOfSale={methods.some((method) => method.type === 'PUNTO_VENTA')}
        onBack={() => setIsAdding(false)}
        onCreate={async (input) => {
          await onCreate(input)
          setIsAdding(false)
        }}
      />
    )
  }

  return (
    <>
      <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} min-h-screen bg-paper px-4 pb-24 pt-5 text-ink sm:px-8 sm:pt-8`}>
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center gap-4">
          <button type="button" onClick={handleBack} disabled={isExiting} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5 disabled:opacity-60">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <h1 className="text-2xl font-bold tracking-[-0.04em]">Métodos de pago</h1>
        </header>

        <section className="mt-7">
          {methods.length === 0 && (
            <div className="rounded-2xl bg-neutral p-6 text-center">
              <Wallet size={32} weight="Outline" className="mx-auto" aria-hidden />
              <h2 className="mt-3 font-display text-lg font-bold">Aún no tienes métodos de pago</h2>
              <p className="mt-1 text-sm text-muted">Agrega el primero para empezar a recibir pagos.</p>
            </div>
          )}
          <div className="space-y-3">
            {methods.map((method) => (
              <PaymentMethodCard key={method.id} method={method} onOpen={() => handleOpen(method.id)} />
            ))}
          </div>
        </section>
      </div>
      </main>
      <div className="fixed inset-x-0 bottom-0 z-20 bg-paper p-0 shadow-[0_-4px_16px_rgba(17,17,17,0.08)]" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
        <div className="mx-auto max-w-3xl">
          <button type="button" onClick={() => setIsAdding(true)} className="flex h-14 w-full items-center justify-center gap-2 rounded-none bg-ink px-5 text-sm font-bold text-paper transition hover:bg-ink/85 disabled:cursor-not-allowed disabled:opacity-40 focus:outline-none focus:ring-2 focus:ring-creative-purple focus:ring-offset-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-acid-green text-ink"><Plus size={16} weight="Filled" /></span>
            Agregar método de pago
          </button>
        </div>
      </div>
    </>
  )
}

export type PaymentMethodFormState = FormState
type PaymentField = 'bank' | 'identification' | 'phone' | 'beneficiary' | 'accountNumber'

export function PaymentMethodWizard({ banks, onBack, onCreate, initialForm, initialStep = 1, hasPointOfSale = false }: { banks: Bank[]; onBack: () => void; onCreate: (input: Omit<CreatePaymentMethodInput, 'businessId'>) => Promise<void>; initialForm?: FormState; initialStep?: number; hasPointOfSale?: boolean }) {
  const [step, setStep] = useState(initialStep)
  const [form, setForm] = useState<FormState>(initialForm ?? { ...emptyForm, bankId: banks[0]?.id ?? '' })
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [transitionDirection, setTransitionDirection] = useState<'forward' | 'backward'>('forward')
  const [showBankSheet, setShowBankSheet] = useState(false)
  const [showIdentificationSheet, setShowIdentificationSheet] = useState(false)
  const [touched, setTouched] = useState<Partial<Record<PaymentField, boolean>>>({})
  const [isExiting, setIsExiting] = useState(false)

  const updateForm = (changes: Partial<FormState>) => setForm((current) => ({ ...current, ...changes }))
  const touchField = (field: PaymentField) => setTouched((current) => ({ ...current, [field]: true }))
  const goBack = () => {
    if (step === 1) {
      setIsExiting(true)
      window.setTimeout(onBack, 280)
      return
    }
    setTransitionDirection('backward')
    setStep((current) => current - 1)
    setError(null)
  }
  const selectType = (type: PaymentMethodType) => {
    updateForm({ type })
    setTransitionDirection('forward')
    setStep(2)
  }
  const validate = () => validatePaymentMethodInput(form)
  const continueToSummary = () => {
    const validationError = validate()
    if (validationError) {
      setError(validationError)
      return
    }
    setError(null)
    setTransitionDirection('forward')
    setStep(3)
  }
  const isFormComplete = form.type === 'PUNTO_VENTA' || Boolean(
    form.bankId
      && form.identification.trim()
      && (form.type === 'PAGO_MOVIL'
        ? form.phone.trim()
        : form.beneficiary.trim() && form.accountNumber.trim()),
  )
  const save = () => {
    if (isSaving) return
    const validationError = validate()
    if (validationError) {
      setStep(2)
      setError(validationError)
      return
    }
    setIsSaving(true)
    setError(null)
    void onCreate(normalizePaymentMethodInput(form))
      .catch((saveError: unknown) => setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el método de pago.'))
      .finally(() => setIsSaving(false))
  }

  return (
    <>
      {isSaving && <LoadingBackdrop label="Guardando método de pago" />}
      <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} min-h-screen overflow-x-clip bg-paper px-4 pb-28 pt-5 text-ink sm:px-8 sm:pt-8`}>
      <div className="mx-auto max-w-3xl">
        <header className="relative flex items-center">
          <button type="button" onClick={goBack} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <span className="absolute right-0 text-sm text-muted">Paso {Math.min(step, 2)} de 2</span>
        </header>
        <div className="mt-3 flex gap-1.5" aria-label={`Progreso: paso ${Math.min(step, 2)} de 2`}>
          {[1, 2].map((segment) => <span key={segment} className={`h-1 flex-1 rounded-full ${segment <= Math.min(step, 2) ? 'bg-acid-green' : 'bg-border'}`} />)}
        </div>

        <div key={step} className={transitionDirection === 'forward' ? 'screen-transition-forward' : 'screen-transition-backward'}>
          {step === 1 && <TypeStep onSelect={selectType} hasBanks={banks.length > 0} hasPointOfSale={hasPointOfSale} />}
          {step === 2 && <DetailsStep form={form} banks={banks} touched={touched} onTouch={touchField} onChange={updateForm} onBankClick={() => { touchField('bank'); setShowBankSheet(true) }} onIdentificationClick={() => { touchField('identification'); setShowIdentificationSheet(true) }} />}
          {step === 3 && <ReviewStep form={form} bank={banks.find((bank) => bank.id === form.bankId)} onModify={() => { setTransitionDirection('backward'); setStep(2) }} />}
        </div>
        {error && <p className="mt-4 text-center text-sm text-red-700" role="alert">{error}</p>}
      </div>

      </main>
      {step > 1 && (
        <div className="fixed inset-x-0 z-20 bg-paper p-0 shadow-[0_-4px_16px_rgba(17,17,17,0.08)]" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
          <div className="mx-auto max-w-3xl">
            <Button type="button" onClick={step === 2 && form.type !== 'PUNTO_VENTA' ? continueToSummary : save} disabled={isSaving || (step === 2 && !isFormComplete)} className="no-focus-ring m-0 w-full rounded-none py-3.5" style={{ borderRadius: 0 }}>
              {step === 2 && form.type !== 'PUNTO_VENTA' ? 'Continuar' : 'Guardar método de pago'}
            </Button>
          </div>
        </div>
      )}
      {showBankSheet && <BankSheet banks={banks} selected={form.bankId} onClose={() => setShowBankSheet(false)} onSelect={(bankId) => { updateForm({ bankId }); touchField('bank'); setShowBankSheet(false) }} />}
      {showIdentificationSheet && <IdentificationSheet selected={form.identificationType} onClose={() => setShowIdentificationSheet(false)} onSelect={(identificationType) => { updateForm({ identificationType }); touchField('identification'); setShowIdentificationSheet(false) }} />}
    </>
  )
}

function TypeStep({ onSelect, hasBanks, hasPointOfSale }: { onSelect: (type: PaymentMethodType) => void; hasBanks: boolean; hasPointOfSale: boolean }) {
  return (
    <section className="mt-8">
      <p className="text-sm font-semibold text-creative-purple">Nuevo método de pago</p>
      <h1 className="mt-2 text-3xl font-bold tracking-[-0.04em] sm:text-4xl">¿Qué método quieres agregar?</h1>
      <p className="mt-2 text-sm text-muted">Selecciona una opción para comenzar.</p>
      <div className="mt-7 grid gap-3">
        <TypeCard icon={<Wallet size={25} weight="Outline" />} title="Pago móvil" description="Recibe pagos usando los datos de tu cuenta." disabled={!hasBanks} onClick={() => onSelect('PAGO_MOVIL')} />
        <TypeCard icon={<BankIcon size={25} weight="Outline" />} title="Transferencia" description="Comparte los datos de tu cuenta bancaria." disabled={!hasBanks} onClick={() => onSelect('TRANSFERENCIA')} />
        <TypeCard icon={<CardPos size={25} weight="Outline" />} title="Punto de venta" description={hasPointOfSale ? 'Ya agregado. Tus clientes pueden pagar en caja.' : 'Indica que tus clientes pueden pasar a la caja a pagar.'} disabled={hasPointOfSale} onClick={() => onSelect('PUNTO_VENTA')} />
      </div>
    </section>
  )
}

function TypeCard({ icon, title, description, onClick, disabled = false }: { icon: ReactNode; title: string; description: string; onClick: () => void; disabled?: boolean }) {
  return <button type="button" onClick={onClick} disabled={disabled} className="flex items-center gap-4 rounded-2xl border border-border bg-transparent p-4 text-left transition hover:border-ink/50 disabled:cursor-not-allowed disabled:opacity-40"><span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-purple-soft">{icon}</span><span className="min-w-0 flex-1"><strong className="block text-base">{title}</strong><span className="mt-1 block text-sm text-muted">{description}</span></span><ArrowRight className="shrink-0" size={20} weight="Outline" /></button>
}

function DetailsStep({ form, banks, touched, onTouch, onChange, onBankClick, onIdentificationClick }: { form: FormState; banks: Bank[]; touched: Partial<Record<PaymentField, boolean>>; onTouch: (field: PaymentField) => void; onChange: (changes: Partial<FormState>) => void; onBankClick: () => void; onIdentificationClick: () => void }) {
  if (form.type === 'PUNTO_VENTA') return <section className="mt-8"><h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Acepta pagos en caja.</h1><PointOfSaleNotice /></section>
  const selectedBank = banks.find((bank) => bank.id === form.bankId)
  const identification = form.identification.trim().toUpperCase()
  const identificationValid = form.identificationType === 'CEDULA' ? /^[0-9]{5,9}$/.test(identification) : /^[VJ][0-9]{5,9}$/.test(identification)
  const phoneValid = /^04[0-9]{9}$/.test(form.phone.replace(/\D/g, ''))
  const accountValid = /^[0-9]{20}$/.test(form.accountNumber.replace(/\D/g, ''))
  return (
    <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Completa los datos.</h1>
      <p className="mt-2 text-sm text-muted">Esta información se mostrará a tus clientes.</p>
      <div className="mt-7 space-y-4">
        <Field label="Banco">
          <SelectorField value={selectedBank?.name ?? 'Selecciona un banco'} onClick={onBankClick} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
          <Field label="Identificación">
            <SelectorField value={form.identificationType === 'RIF' ? 'RIF' : 'Cédula'} onClick={onIdentificationClick} />
          </Field>
          <Field label={form.identificationType === 'RIF' ? 'Número de RIF' : 'Número de cédula'}>
            <ValidatedInput value={form.identification} onChange={(event) => { onTouch('identification'); onChange({ identification: event.target.value.toUpperCase() }) }} placeholder={form.identificationType === 'CEDULA' ? '93922' : 'J92819 o V920918'} autoCapitalize="characters" required valid={identificationValid} touched={Boolean(touched.identification)} error={form.identificationType === 'CEDULA' ? 'La cédula debe contener solo números.' : 'El RIF debe comenzar con V o J.'} />
          </Field>
        </div>
        {form.type === 'PAGO_MOVIL' ? (
          <Field label="Teléfono asociado">
            <ValidatedInput value={form.phone} onChange={(event) => { onTouch('phone'); onChange({ phone: event.target.value }) }} placeholder="04147283916" inputMode="tel" required valid={phoneValid} touched={Boolean(touched.phone)} error="El teléfono debe tener 11 dígitos y comenzar con 04." />
          </Field>
        ) : (
          <>
            <Field label="Beneficiario">
              <ValidatedInput value={form.beneficiary} onChange={(event) => { onTouch('beneficiary'); onChange({ beneficiary: event.target.value }) }} placeholder="Nombre completo o razón social" required valid={Boolean(form.beneficiary.trim())} touched={Boolean(touched.beneficiary)} error="Escribe el nombre del beneficiario." />
            </Field>
            <Field label="Número de cuenta">
              <ValidatedInput value={form.accountNumber} onChange={(event) => { onTouch('accountNumber'); onChange({ accountNumber: event.target.value }) }} placeholder="02050123456789012345" inputMode="numeric" required valid={accountValid} touched={Boolean(touched.accountNumber)} error="El número de cuenta debe tener 20 dígitos." />
            </Field>
          </>
        )}
      </div>
    </section>
  )
}

function SelectorField({ value, onClick }: { value: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="box-border flex w-full items-center justify-between rounded-xl border border-border bg-paper px-4 py-4 text-left text-base font-normal text-ink outline-none transition hover:border-ink/50 focus:border-ink focus:ring-2 focus:ring-acid-green"><span className="truncate">{value}</span><ChevronDown size={18} weight="Outline" aria-hidden /></button>
}

function BankSheet({ banks, selected, onClose, onSelect }: { banks: Bank[]; selected: string; onClose: () => void; onSelect: (bankId: string) => void }) {
  const [query, setQuery] = useState('')
  const filteredBanks = useMemo(() => banks.filter((bank) => `${bank.sudebanCode} ${bank.name}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [banks, query])
  return (
    <FullSheetMenu title="Banco" onClose={onClose}>
      <div className="relative mt-5">
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} weight="Outline" aria-hidden />
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar banco" aria-label="Buscar banco" className="h-11 pl-11 pr-4 text-sm" autoFocus />
      </div>
      <div className="inventory-scroll mt-4 min-h-0 flex-1 overflow-y-auto divide-y divide-border">
        {filteredBanks.map((bank) => <button key={bank.id} type="button" onClick={() => onSelect(bank.id)} className="flex w-full items-center justify-between py-4 text-left text-sm transition hover:bg-neutral/60"><strong className="font-medium">{bank.name}</strong>{bank.id === selected && <CheckCircle size={23} weight="Filled" aria-label="Seleccionado" />}</button>)}
        {filteredBanks.length === 0 && <p className="py-8 text-center text-sm text-muted">No encontramos ese banco.</p>}
      </div>
    </FullSheetMenu>
  )
}

function IdentificationSheet({ selected, onClose, onSelect }: { selected: IdentificationType; onClose: () => void; onSelect: (identificationType: IdentificationType) => void }) {
  return (
    <FullSheetMenu title="Tipo de identificación" onClose={onClose}>
      <div className="mt-5 min-h-0 overflow-y-auto divide-y divide-border border-y border-border">
        {([['CEDULA', 'Cédula'], ['RIF', 'RIF']] as const).map(([value, label]) => <button key={value} type="button" onClick={() => onSelect(value)} className="flex w-full items-center justify-between py-4 text-left text-sm transition hover:bg-neutral/60"><span className={selected === value ? 'font-semibold' : ''}>{label}</span>{selected === value && <CheckCircle size={23} weight="Filled" aria-label="Seleccionado" />}</button>)}
      </div>
    </FullSheetMenu>
  )
}

function ReviewStep({ form, bank, onModify }: { form: FormState; bank: Bank | undefined; onModify: () => void }) {
  if (form.type === 'PUNTO_VENTA') return <PointOfSaleNotice />
  return (
    <section className="mt-8">
      <h1 className="text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Casi listo.</h1>
      <p className="mt-2 text-sm text-muted">Revisa la información antes de guardar.</p>
      <div className="mt-7 rounded-2xl bg-neutral p-5">
        <span className="rounded-full bg-acid-green px-2.5 py-1 text-xs font-semibold">{paymentMethodLabels[form.type]}</span>
        <p className="mt-5 text-sm text-muted">Banco</p>
        <h2 className="mt-1 text-lg font-bold">{bank?.sudebanCode} · {bank?.name}</h2>
        <div className="mt-4 grid gap-3 border-t border-border pt-4 text-sm sm:grid-cols-2">
          <Detail label={form.identificationType === 'RIF' ? 'RIF' : 'Cédula'} value={form.identification.toUpperCase()} />
          {form.type === 'PAGO_MOVIL'
            ? <Detail label="Teléfono" value={form.phone} />
            : <><Detail label="Beneficiario" value={form.beneficiary} /><Detail label="Cuenta" value={form.accountNumber} /></>}
        </div>
      </div>
      <Button type="button" variant="secondary" onClick={onModify} className="mt-4 h-14 w-full">Modificar método de pago</Button>
    </section>
  )
}

function PaymentMethodCard({ method, onOpen }: { method: PaymentMethod; onOpen: () => void }) {
  if (method.type === 'PUNTO_VENTA') return <article role="button" tabIndex={0} onClick={onOpen} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onOpen() }} className="cursor-pointer rounded-2xl border border-border p-4 transition hover:border-ink/50">
    <div className="flex items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-neutral"><CardPos size={21} weight="Outline" aria-hidden /></span><h2 className="min-w-0 flex-1 font-display font-bold">Punto de venta</h2><ArrowRight size={19} weight="Outline" aria-hidden /></div>
    <p className="mt-3 text-sm leading-6 text-muted">{pointOfSaleDescription}</p>
  </article>
  return (
    <article role="button" tabIndex={0} onClick={onOpen} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onOpen() }} className="cursor-pointer rounded-2xl border border-border p-4 transition hover:border-ink/50">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-neutral"><BankIcon size={21} weight="Outline" aria-hidden /></span>
          <div className="min-w-0">
            <h2 className="font-display font-bold">{method.type === 'PAGO_MOVIL' ? 'Pago móvil' : 'Transferencia'}</h2>
            <p className="truncate text-sm text-muted">{method.bank.sudebanCode} · {method.bank.name}</p>
          </div>
        </div>
        <ArrowRight size={19} weight="Outline" aria-hidden />
      </div>
      <dl className="mt-4 grid gap-2 border-t border-border pt-3 text-sm sm:grid-cols-2">
        <Detail label={method.identificationType === 'RIF' ? 'RIF' : 'Cédula'} value={method.identification} />
        {method.type === 'PAGO_MOVIL'
          ? <Detail label="Teléfono" value={method.phone ?? ''} />
          : <><Detail label="Beneficiario" value={method.beneficiary ?? ''} /><Detail label="Cuenta" value={method.accountNumber ?? ''} /></>}
      </dl>
    </article>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs text-muted">{label}</dt><dd className="font-medium">{value}</dd></div>
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-2 text-sm font-semibold">{label}{children}</label>
}
