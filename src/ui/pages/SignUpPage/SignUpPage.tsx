import { useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, ArrowLeft2, CheckCircle, Envelope } from 'reicon-react'
import { Button } from '@/ui/components/Button'
import { Input } from '@/ui/components/Input'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import { PasswordRequirements } from '@/ui/components/PasswordRequirements'
import { isStrongPassword } from '@/helpers/passwordValidation'
import { useKeyboardInset } from '@/ui/hooks/useKeyboardInset'

type SignUpStep = 'email' | 'name' | 'password'

type SignUpPageProps = {
  onBack: () => void
  onCheckEmail: (email: string) => Promise<boolean>
  onSubmit: (input: { email: string; password: string; name: string }) => Promise<{ requiresEmailConfirmation: boolean }>
}

export function SignUpPage({ onBack, onCheckEmail, onSubmit }: SignUpPageProps) {
  useKeyboardInset()
  const [step, setStep] = useState<SignUpStep>('email')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [emailTouched, setEmailTouched] = useState(false)
  const [nameTouched, setNameTouched] = useState(false)
  const [passwordTouched, setPasswordTouched] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isCheckingEmail, setIsCheckingEmail] = useState(false)
  const [requiresEmailConfirmation, setRequiresEmailConfirmation] = useState(false)

  const goBack = () => {
    if (isSubmitting) return
    if (step === 'email') onBack()
    else setStep(step === 'password' ? 'name' : 'email')
  }

  const submitEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isEmailValid(email)) return

    setError('')
    setIsCheckingEmail(true)
    try {
      if (await onCheckEmail(email)) {
        setError('Este correo ya está registrado. Intenta iniciar sesión.')
      } else {
        setNameTouched(false)
        setStep('name')
      }
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : 'No pudimos validar el correo. Inténtalo de nuevo.')
    } finally {
      setIsCheckingEmail(false)
    }
  }

  const submitName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (name.trim()) {
      setPasswordTouched(false)
      setStep('password')
    }
  }

  const submitPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isStrongPassword(password)) return

    setError('')
    setIsSubmitting(true)
    try {
      const result = await onSubmit({ email: email.trim(), password, name: name.trim() })
      setRequiresEmailConfirmation(result.requiresEmailConfirmation)
    } catch (submissionError) {
      setError(toAuthErrorMessage(submissionError))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (requiresEmailConfirmation) {
    return (
      <main className="flex min-h-screen items-start justify-center px-5 py-8 sm:items-center sm:py-12">
        <section className="w-full max-w-md text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-acid-green">
            <Envelope size={28} weight="Outline" aria-hidden />
          </span>
          <p className="mt-7 text-lg font-bold text-creative-purple">Revisa tu correo</p>
          <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-0.04em]">Confirma tu cuenta.</h1>
          <p className="mt-4 text-base leading-7 text-muted">Te enviamos un enlace de confirmación a <strong className="text-ink">{email}</strong>. Cuando lo confirmes podrás iniciar sesión.</p>
          <Button type="button" variant="secondary" onClick={onBack} className="mt-8 w-full py-4">Volver a iniciar sesión</Button>
        </section>
      </main>
    )
  }

  return (
    <main className="flex min-h-screen items-start justify-center overflow-x-clip px-5 py-8 sm:items-center sm:py-12">
      {(isCheckingEmail || isSubmitting) && <LoadingBackdrop label={isCheckingEmail ? 'Validando correo' : 'Creando cuenta'} />}
      <section className="w-full max-w-md">
        <button type="button" onClick={goBack} disabled={isSubmitting} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5 disabled:opacity-60">
          <ArrowLeft2 size={18} weight="Outline" aria-hidden />
        </button>
        <div className="mt-6 flex gap-1.5" aria-label={`Paso ${step === 'email' ? 1 : step === 'name' ? 2 : 3} de 3`}>
          {(['email', 'name', 'password'] as const).map((item) => <span key={item} className={`h-1 flex-1 rounded-full ${(['email', 'name', 'password'] as const).indexOf(item) <= ['email', 'name', 'password'].indexOf(step) ? 'bg-acid-green' : 'bg-border'}`} />)}
        </div>
         <div key={step} className="mt-8">
          {step === 'email' && <EmailStep value={email} onChange={(value) => { setEmail(value); setEmailTouched(true); setError('') }} onSubmit={submitEmail} touched={emailTouched} error={error} isChecking={isCheckingEmail} />}
          {step === 'name' && <NameStep value={name} onChange={(value) => { setName(value); setNameTouched(true) }} onSubmit={submitName} touched={nameTouched} />}
          {step === 'password' && <PasswordStep value={password} onChange={(value) => { setPassword(value); setPasswordTouched(true); setError('') }} onSubmit={submitPassword} isSubmitting={isSubmitting} error={error} touched={passwordTouched} />}
        </div>
      </section>
    </main>
  )
}

function EmailStep({ value, onChange, onSubmit, touched, error, isChecking }: { value: string; onChange: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; touched: boolean; error: string; isChecking: boolean }) {
  const valid = isEmailValid(value)
  const invalid = Boolean(error) || (touched && !valid)
  return (
    <div>
      <p className="text-lg font-bold tracking-[0.02em] text-creative-purple">Crear mi cuenta</p>
      <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] sm:text-5xl">Introduce tu correo.</h1>
      <p className="mt-3 text-base leading-7 text-muted">Usa tu correo para crear la cuenta.</p>
         <form onSubmit={onSubmit} noValidate className="mt-6 pb-24">
        <label htmlFor="sign-up-email" className="mb-2 block text-sm font-semibold">Correo electrónico</label>
        <div className="relative">
          <Input id="sign-up-email" type="email" value={value} onChange={(event) => onChange(event.target.value)} placeholder="tu@ejemplo.com" autoComplete="email" autoFocus required aria-invalid={invalid} className={`pr-14 ${invalid ? 'border-red-500 focus:border-red-500 focus:ring-red-200' : touched && valid ? 'border-green-600 focus:border-green-600 focus:ring-green-200' : ''}`} />
          {invalid && <AlertCircle size={22} weight="Filled" color="#dc2626" aria-hidden className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2" />}
           {!error && touched && valid && <CheckCircle size={22} weight="Filled" color="#16a34a" aria-hidden className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2" />}
        </div>
        {invalid && <p className="mt-2 text-sm font-semibold text-red-600" role="alert">{error || 'Introduce un correo electrónico válido.'}</p>}
         <div className="fixed inset-x-0 z-20" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
           <Button type="submit" disabled={!valid || isChecking} className="w-full rounded-none py-4" style={{ borderRadius: 0 }}>Continuar</Button>
         </div>
      </form>
    </div>
  )
}

function NameStep({ value, onChange, onSubmit, touched }: { value: string; onChange: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; touched: boolean }) {
  const invalid = touched && !value.trim()
  return (
    <div>
      <p className="text-lg font-bold tracking-[0.02em] text-creative-purple">Crear mi cuenta</p>
      <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] sm:text-5xl">¿Cómo te llamas?</h1>
      <p className="mt-3 text-base leading-7 text-muted">Queremos saber cómo llamarte.</p>
         <form onSubmit={onSubmit} noValidate className="mt-6 pb-24">
        <label htmlFor="sign-up-name" className="mb-2 block text-sm font-semibold">Nombre</label>
        <div className="relative">
          <Input id="sign-up-name" type="text" value={value} onChange={(event) => onChange(event.target.value)} placeholder="Tu nombre" autoComplete="name" autoFocus required aria-invalid={invalid} className={`pr-14 ${invalid ? 'border-red-500 focus:border-red-500 focus:ring-red-200' : touched && value.trim() ? 'border-green-600 focus:border-green-600 focus:ring-green-200' : ''}`} />
          {invalid && <AlertCircle size={22} weight="Filled" color="#dc2626" aria-hidden className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2" />}
          {touched && value.trim() && <CheckCircle size={22} weight="Filled" color="#16a34a" aria-hidden className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2" />}
        </div>
        {invalid && <p className="mt-2 text-sm font-semibold text-red-600" role="alert">Introduce tu nombre.</p>}
         <div className="fixed inset-x-0 z-20" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
           <Button type="submit" disabled={!value.trim()} className="w-full rounded-none py-4" style={{ borderRadius: 0 }}>Continuar</Button>
         </div>
      </form>
    </div>
  )
}

function PasswordStep({ value, onChange, onSubmit, isSubmitting, error, touched }: { value: string; onChange: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; isSubmitting: boolean; error: string; touched: boolean }) {
  const valid = isStrongPassword(value)
  const invalid = Boolean(error) || (touched && !valid)
  return (
    <div>
      <p className="text-lg font-bold tracking-[0.02em] text-creative-purple">Un último paso</p>
      <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] sm:text-5xl">Crea tu contraseña.</h1>
      <p className="mt-3 text-base leading-7 text-muted">Usa una contraseña para proteger tu cuenta.</p>
         <form onSubmit={onSubmit} noValidate className="mt-6 pb-24">
        <label htmlFor="sign-up-password" className="mb-2 block text-sm font-semibold">Contraseña</label>
        <div className="relative">
          <Input id="sign-up-password" type="password" value={value} onChange={(event) => onChange(event.target.value)} placeholder="Crea una contraseña" autoComplete="new-password" autoFocus required aria-invalid={invalid} className={`pr-14 ${invalid ? 'border-red-500 focus:border-red-500 focus:ring-red-200' : touched && valid ? 'border-green-600 focus:border-green-600 focus:ring-green-200' : ''}`} />
          {invalid && <AlertCircle size={22} weight="Filled" color="#dc2626" aria-hidden className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2" />}
          {!invalid && touched && valid && <CheckCircle size={22} weight="Filled" color="#16a34a" aria-hidden className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2" />}
        </div>
        <PasswordRequirements password={value} />
        {invalid && <p className="mt-3 text-sm font-semibold text-red-600" role="alert">{error || 'La contraseña no cumple todos los requisitos.'}</p>}
         <div className="fixed inset-x-0 z-20" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
           <Button type="submit" disabled={!valid || isSubmitting} className="w-full rounded-none py-4" style={{ borderRadius: 0 }}>{isSubmitting ? 'Creando cuenta…' : 'Crear mi cuenta'}</Button>
         </div>
      </form>
    </div>
  )
}

function isEmailValid(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function toAuthErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.toLowerCase().includes('already registered')) return 'Este correo ya está registrado. Intenta iniciar sesión.'
  return 'No pudimos crear tu cuenta. Inténtalo de nuevo.'
}
