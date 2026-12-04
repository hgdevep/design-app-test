import type { AuthRepository, SignUpAuthInput, SignUpAuthResult } from '@/data/repositories/AuthRepository'

export class SignUp {
  constructor(private readonly authRepository: AuthRepository) {}

  isEmailRegistered(email: string): Promise<boolean> {
    return this.authRepository.isEmailRegistered(email)
  }

  execute(input: SignUpAuthInput): Promise<SignUpAuthResult> {
    return this.authRepository.signUp(input)
  }
}
