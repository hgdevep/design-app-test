import { useState } from 'react'
import type { FormEvent } from 'react'
import { AlertCircle, ArrowLeft2, CheckCircle } from 'reicon-react'
import { Button } from '@/ui/components/Button'
import { Input } from '@/ui/components/Input'
import { LoadingBackdrop } from '@/ui/components/LoadingBackdrop'
import { useKeyboardInset } from '@/ui/hooks/useKeyboardInset'

type SignInStep = 'email' | 'password'

type SignInPageProps = {
  onBack: () => void
  onCheckEmail: (email: string) => Promise<boolean>
  onSubmit: (input: { email: string; password: string }) => Promise<void>
}

export function SignInPage({ onBack, onCheckEmail, onSubmit }: SignInPageProps) {
  useKeyboardInset()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [step, setStep] = useState<SignInStep>('email')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [emailTouched, setEmailTouched] = useState(false)
  const [passwordTouched, setPasswordTouched] = useState(false)
  const [isCheckingEmail, setIsCheckingEmail] = useState(false)

  const goBack = () => {
    if (isSubmitting) return
    if (step === 'email') onBack()
    else {
      setError('')
      setStep('email')
    }
  }

  const submitEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isEmailValid(email)) {
      setEmailTouched(true)
      return
    }
    setError('')
    setIsCheckingEmail(true)
    try {
      if (await onCheckEmail(email)) {
        setStep('password')
      } else {
        setError('Este correo no está registrado. Revisa el correo o crea una cuenta.')
      }
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : 'No pudimos validar el correo. Inténtalo de nuevo.')
    } finally {
      setIsCheckingEmail(false)
    }
  }

  const submitPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!password) {
      setPasswordTouched(true)
      return
    }
    setError('')
    setIsSubmitting(true)
    try {
      await onSubmit({ email: email.trim(), password })
    } catch (submissionError) {
      setError(toAuthErrorMessage(submissionError))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-screen items-start justify-center overflow-x-clip px-5 py-8 sm:items-center sm:py-12">
      {(isSubmitting || isCheckingEmail) && <LoadingBackdrop label={isCheckingEmail ? 'Validando correo' : 'Iniciando sesión'} />}
      <section className="w-full max-w-md">
        <button type="button" onClick={goBack} disabled={isSubmitting} aria-label="Volver" title="Volver" className="rounded-xl border border-ink/30 bg-paper p-3 text-ink transition hover:bg-ink/5 disabled:opacity-60">
          <ArrowLeft2 size={18} weight="Outline" aria-hidden />
        </button>
        <div className="mt-8">
          {step === 'email' ? (
            <>
              <p className="text-lg font-bold tracking-[0.02em] text-creative-purple">Acceder a mi cuenta</p>
              <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] sm:text-5xl">Introduce tu correo.</h1>
              <p className="mt-3 text-base leading-7 text-muted">Usa el correo asociado a tu cuenta.</p>
              <form onSubmit={submitEmail} noValidate className="mt-6 pb-24">
                <label htmlFor="sign-in-email" className="mb-2 block text-sm font-semibold">Correo electrónico</label>
                <ValidatedEmailInput value={email} onChange={(value) => { setEmail(value); setEmailTouched(true); setError('') }} touched={emailTouched} hasError={Boolean(error)} />
                {(error || (emailTouched && !isEmailValid(email))) && <p className="mt-2 text-sm font-semibold text-red-600" role="alert">{error || 'Introduce un correo electrónico válido.'}</p>}
                <div className="fixed inset-x-0 z-20" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
                  <Button type="submit" disabled={!isEmailValid(email) || isCheckingEmail} className="w-full rounded-none py-4" style={{ borderRadius: 0 }}>Continuar</Button>
                </div>
              </form>
            </>
          ) : (
            <>
              <p className="text-lg font-bold tracking-[0.02em] text-creative-purple">Acceder a mi cuenta</p>
              <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-[-0.04em] sm:text-5xl">Introduce tu contraseña.</h1>
              <p className="mt-3 text-base leading-7 text-muted">Usa la contraseña asociada a tu cuenta.</p>
              <form onSubmit={submitPassword} noValidate className="mt-6 pb-24">
                <label htmlFor="sign-in-password" className="mb-2 block text-sm font-semibold">Contraseña</label>
                <div className="relative">
                  <Input id="sign-in-password" type="password" value={password} onChange={(event) => { setPassword(event.target.value); setPasswordTouched(true); setError('') }} placeholder="Tu contraseña" autoComplete="current-password" autoFocus required aria-invalid={Boolean(error) || (passwordTouched && !password)} className={`pr-14 ${error || (passwordTouched && !password) ? 'border-red-500 focus:border-red-500 focus:ring-red-200' : passwordTouched && password ? 'border-green-600 focus:border-green-600 focus:ring-green-200' : ''}`} />
                  {(error || (passwordTouched && !password)) && <AlertCircle size={22} weight="Filled" color="#dc2626" aria-hidden className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2" />}
                  {!error && passwordTouched && password && <CheckCircle size={22} weight="Filled" color="#16a34a" aria-hidden className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2" />}
                </div>
                {passwordTouched && !password && <p className="mt-2 text-sm font-semibold text-red-600" role="alert">Introduce tu contraseña.</p>}
                {error && <p className="mt-3 text-sm font-semibold text-red-600" role="alert">{error}</p>}
                <div className="fixed inset-x-0 z-20" style={{ bottom: 'calc(var(--keyboard-offset, 0px) + env(safe-area-inset-bottom, 0px))' }}>
                  <Button type="submit" disabled={!password || isSubmitting} className="w-full rounded-none py-4" style={{ borderRadius: 0 }}>{isSubmitting ? 'Accediendo…' : 'Acceder a mi cuenta'}</Button>
                </div>
              </form>
            </>
          )}
        </div>
      </section>
    </main>
  )
}

function ValidatedEmailInput({ value, onChange, touched, hasError }: { value: string; onChange: (value: string) => void; touched: boolean; hasError: boolean }) {
  const valid = isEmailValid(value)
  const invalid = hasError || (touched && !valid)
  return (
    <div className="relative">
      <Input id="sign-in-email" type="email" value={value} onChange={(event) => onChange(event.target.value)} placeholder="tu@ejemplo.com" autoComplete="email" autoFocus required aria-invalid={invalid} className={`pr-14 ${invalid ? 'border-red-500 focus:border-red-500 focus:ring-red-200' : touched && valid ? 'border-green-600 focus:border-green-600 focus:ring-green-200' : ''}`} />
      {invalid && <AlertCircle size={22} weight="Filled" color="#dc2626" aria-hidden className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2" />}
      {!hasError && touched && valid && <CheckCircle size={22} weight="Filled" color="#16a34a" aria-hidden className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2" />}
    </div>
  )
}

function isEmailValid(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function toAuthErrorMessage(error: unknown) {
  if (error instanceof Error && error.message.toLowerCase().includes('invalid login credentials')) return 'El correo o la contraseña no son correctos.'
  if (error instanceof Error && error.message.toLowerCase().includes('email not confirmed')) return 'Confirma tu correo antes de iniciar sesión.'
  return 'No pudimos iniciar sesión. Inténtalo de nuevo.'
}
