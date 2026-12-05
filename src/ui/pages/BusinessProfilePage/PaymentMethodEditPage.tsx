import { useMemo, useState, type ReactNode } from 'react'
import { ArrowLeft2, CheckCircle, ChevronDown, Search } from 'reicon-react'
import type { Bank, CreatePaymentMethodInput, IdentificationType, PaymentMethod } from '@/data/entities/PaymentMethod'
import { Button } from '@/ui/components/Button'
import { FullSheetMenu } from '@/ui/components/FullSheetMenu'
import { Input } from '@/ui/components/Input'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import { ValidatedInput } from '@/ui/components/ValidatedInput'
import type { PaymentMethodFormState } from './PaymentMethodsPage'

type PaymentMethodEditPageProps = {
  method: PaymentMethod
  banks: Bank[]
  onBack: () => void
  onSave: (input: Omit<CreatePaymentMethodInput, 'businessId'>) => Promise<PaymentMethod>
}

export function PaymentMethodEditPage({ method, banks, onBack, onSave }: PaymentMethodEditPageProps) {
  const [form, setForm] = useState<PaymentMethodFormState>({
    type: method.type,
    bankId: method.bank.id,
    identificationType: method.identificationType,
    identification: method.identification,
    phone: method.phone ?? '',
    beneficiary: method.beneficiary ?? '',
    accountNumber: method.accountNumber ?? '',
  })
  const [showBankSheet, setShowBankSheet] = useState(false)
  const [showIdentificationSheet, setShowIdentificationSheet] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [isExiting, setIsExiting] = useState(false)
  const selectedBank = banks.find((bank) => bank.id === form.bankId)

  const updateForm = (changes: Partial<PaymentMethodFormState>, field?: string) => {
    setForm((current) => ({ ...current, ...changes }))
    if (field) setTouched((current) => ({ ...current, [field]: true }))
  }
  const validate = () => {
    const identification = form.identification.trim().toUpperCase()
    const phone = form.phone.replace(/\D/g, '')
    const accountNumber = form.accountNumber.replace(/\D/g, '')
    if (!form.bankId) return 'Selecciona el banco.'
    if (form.identificationType === 'CEDULA' ? !/^[0-9]{5,9}$/.test(identification) : !/^[VJ][0-9]{5,9}$/.test(identification)) return form.identificationType === 'CEDULA' ? 'La cédula debe contener solo números.' : 'El RIF debe comenzar con V o J.'
    if (form.type === 'PAGO_MOVIL' && !/^04[0-9]{9}$/.test(phone)) return 'El teléfono debe tener 11 dígitos y comenzar con 04.'
    if (form.type === 'TRANSFERENCIA' && !form.beneficiary.trim()) return 'Escribe el nombre del beneficiario.'
    if (form.type === 'TRANSFERENCIA' && !/^[0-9]{20}$/.test(accountNumber)) return 'El número de cuenta debe tener 20 dígitos.'
    return null
  }
  const handleSave = () => {
    const validationError = validate()
    if (validationError) {
      setError(validationError)
      return
    }
    setIsSaving(true)
    setError(null)
    void onSave({
      type: form.type,
      bankId: form.bankId,
      identificationType: form.identificationType,
      identification: form.identification.trim().toUpperCase(),
      phone: form.type === 'PAGO_MOVIL' ? form.phone.replace(/\D/g, '') : null,
      beneficiary: form.type === 'TRANSFERENCIA' ? form.beneficiary.trim() : null,
      accountNumber: form.type === 'TRANSFERENCIA' ? form.accountNumber.replace(/\D/g, '') : null,
    })
      .then(onBack)
      .catch((saveError: unknown) => setError(saveError instanceof Error ? saveError.message : 'No se pudieron guardar los cambios.'))
      .finally(() => setIsSaving(false))
  }
  const handleBack = () => {
    if (isExiting) return
    setIsExiting(true)
    window.setTimeout(onBack, 280)
  }
  const isComplete = Boolean(form.bankId && form.identification.trim() && (form.type === 'PAGO_MOVIL' ? form.phone.trim() : form.beneficiary.trim() && form.accountNumber.trim()))
  const identificationValid = form.identificationType === 'CEDULA' ? /^[0-9]{5,9}$/.test(form.identification.trim()) : /^[VJ][0-9]{5,9}$/.test(form.identification.trim().toUpperCase())
  const phoneValid = /^04[0-9]{9}$/.test(form.phone.replace(/\D/g, ''))
  const accountValid = /^[0-9]{20}$/.test(form.accountNumber.replace(/\D/g, ''))

  return (
    <main className={`${isExiting ? 'screen-transition-exit-right' : 'screen-transition-forward'} min-h-screen bg-paper px-4 pb-24 pt-5 text-ink sm:px-8 sm:pt-8`}>
      {isSaving && <LoadingBackdrop label="Actualizando método de pago" />}
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center gap-4">
          <button type="button" onClick={handleBack} disabled={isExiting} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5 disabled:opacity-60">
            <ArrowLeft2 size={18} weight="Outline" aria-hidden />
          </button>
          <h1 className="text-2xl font-bold tracking-[-0.04em]">Información del método</h1>
        </header>
        <section className="mt-8">
          <p className="text-sm text-muted">Actualiza los datos de este método de pago.</p>
          <div className="mt-6 space-y-4">
            <Field label="Banco"><SelectorField value={selectedBank?.name ?? 'Selecciona un banco'} onClick={() => setShowBankSheet(true)} /></Field>
            <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
              <Field label="Identificación"><SelectorField value={form.identificationType === 'RIF' ? 'RIF' : 'Cédula'} onClick={() => setShowIdentificationSheet(true)} /></Field>
              <Field label={form.identificationType === 'RIF' ? 'Número de RIF' : 'Número de cédula'}><ValidatedInput value={form.identification} onChange={(event) => updateForm({ identification: event.target.value.toUpperCase() }, 'identification')} placeholder={form.identificationType === 'CEDULA' ? '93922' : 'J92819 o V920918'} autoCapitalize="characters" valid={identificationValid} touched={Boolean(touched.identification)} error={form.identificationType === 'CEDULA' ? 'La cédula debe contener solo números.' : 'El RIF debe comenzar con V o J.'} /></Field>
            </div>
            {form.type === 'PAGO_MOVIL'
              ? <Field label="Teléfono asociado"><ValidatedInput value={form.phone} onChange={(event) => updateForm({ phone: event.target.value }, 'phone')} placeholder="04147283916" inputMode="tel" valid={phoneValid} touched={Boolean(touched.phone)} error="El teléfono debe tener 11 dígitos y comenzar con 04." /></Field>
              : <><Field label="Beneficiario"><ValidatedInput value={form.beneficiary} onChange={(event) => updateForm({ beneficiary: event.target.value }, 'beneficiary')} placeholder="Nombre completo o razón social" valid={Boolean(form.beneficiary.trim())} touched={Boolean(touched.beneficiary)} error="Escribe el nombre del beneficiario." /></Field><Field label="Número de cuenta"><ValidatedInput value={form.accountNumber} onChange={(event) => updateForm({ accountNumber: event.target.value }, 'accountNumber')} placeholder="02050123456789012345" inputMode="numeric" valid={accountValid} touched={Boolean(touched.accountNumber)} error="El número de cuenta debe tener 20 dígitos." /></Field></>}
          </div>
          {error && <p className="mt-4 text-sm text-red-700" role="alert">{error}</p>}
        </section>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 bg-paper p-0 shadow-[0_-4px_16px_rgba(17,17,17,0.08)]" style={{ bottom: 'env(safe-area-inset-bottom, 0px)' }}>
        <div className="mx-auto max-w-3xl"><Button type="button" onClick={handleSave} disabled={isSaving || !isComplete} className="m-0 w-full rounded-none py-3.5" style={{ borderRadius: 0 }}>Guardar cambios</Button></div>
      </div>
      {showBankSheet && <BankSheet banks={banks} selected={form.bankId} onClose={() => setShowBankSheet(false)} onSelect={(bankId) => { updateForm({ bankId }, 'bank'); setShowBankSheet(false) }} />}
      {showIdentificationSheet && <IdentificationSheet selected={form.identificationType} onClose={() => setShowIdentificationSheet(false)} onSelect={(identificationType) => { updateForm({ identificationType }, 'identification'); setShowIdentificationSheet(false) }} />}
    </main>
  )
}

function SelectorField({ value, onClick }: { value: string; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="box-border flex w-full items-center justify-between rounded-xl border border-border bg-paper px-4 py-4 text-left text-base font-normal text-ink outline-none transition hover:border-ink/50 focus:border-ink focus:ring-2 focus:ring-acid-green"><span className="truncate">{value}</span><ChevronDown size={18} weight="Outline" aria-hidden /></button>
}

function BankSheet({ banks, selected, onClose, onSelect }: { banks: Bank[]; selected: string; onClose: () => void; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => banks.filter((bank) => bank.name.toLocaleLowerCase().includes(query.toLocaleLowerCase())), [banks, query])
  return <FullSheetMenu title="Banco" onClose={onClose}><div className="relative mt-5"><Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} weight="Outline" aria-hidden /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar banco" aria-label="Buscar banco" className="h-11 pl-11 pr-4 text-sm" autoFocus /></div><div className="inventory-scroll mt-4 min-h-0 flex-1 overflow-y-auto divide-y divide-border">{filtered.map((bank) => <button key={bank.id} type="button" onClick={() => onSelect(bank.id)} className="flex w-full items-center justify-between py-4 text-left text-sm"><strong className="font-medium">{bank.name}</strong>{bank.id === selected && <CheckCircle size={23} weight="Filled" aria-label="Seleccionado" />}</button>)}</div></FullSheetMenu>
}

function IdentificationSheet({ selected, onClose, onSelect }: { selected: IdentificationType; onClose: () => void; onSelect: (value: IdentificationType) => void }) {
  return <FullSheetMenu title="Tipo de identificación" onClose={onClose}><div className="mt-5 divide-y divide-border border-y border-border">{([['CEDULA', 'Cédula'], ['RIF', 'RIF']] as const).map(([value, label]) => <button key={value} type="button" onClick={() => onSelect(value)} className="flex w-full items-center justify-between py-4 text-left text-sm"><span className={selected === value ? 'font-semibold' : ''}>{label}</span>{selected === value && <CheckCircle size={23} weight="Filled" aria-label="Seleccionado" />}</button>)}</div></FullSheetMenu>
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-2 text-sm font-semibold">{label}{children}</label>
}
