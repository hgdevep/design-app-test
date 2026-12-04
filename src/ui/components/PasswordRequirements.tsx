import { AlertCircle, CheckCircle } from 'reicon-react'
import { validatePassword } from '@/helpers/passwordValidation'

export function PasswordRequirements({ password }: { password: string }) {
  const validation = validatePassword(password)
  const requirements = [
    { label: 'Al menos 6 caracteres', complete: validation.hasMinLength },
    { label: 'Al menos una letra', complete: validation.hasLetter },
    { label: 'Al menos un número', complete: validation.hasNumber },
    { label: 'Al menos un carácter especial', complete: validation.hasSpecialCharacter },
  ]

  return (
    <ul className="mt-3 grid gap-1.5 text-sm" aria-label="Requisitos de contraseña">
      {requirements.map((requirement) => (
        <li key={requirement.label} className={requirement.complete ? 'flex items-center gap-2 font-semibold text-green-600' : 'flex items-center gap-2 text-muted'}>
          {requirement.complete
            ? <CheckCircle size={16} weight="Filled" aria-hidden />
            : <AlertCircle size={16} weight="Outline" aria-hidden />}
          {requirement.label}
        </li>
      ))}
    </ul>
  )
}
