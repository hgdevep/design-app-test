export type PasswordValidation = {
  hasMinLength: boolean
  hasLetter: boolean
  hasNumber: boolean
  hasSpecialCharacter: boolean
}

export function validatePassword(password: string): PasswordValidation {
  return {
    hasMinLength: password.length >= 6,
    hasLetter: /[A-Za-zÁÉÍÓÚáéíóúÑñ]/.test(password),
    hasNumber: /\d/.test(password),
    hasSpecialCharacter: /[^A-Za-zÁÉÍÓÚáéíóúÑñ\d\s]/.test(password),
  }
}

export function isStrongPassword(password: string): boolean {
  const validation = validatePassword(password)
  return validation.hasMinLength && validation.hasLetter && validation.hasNumber && validation.hasSpecialCharacter
}
