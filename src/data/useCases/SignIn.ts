import type { AuthRepository, SignInAuthInput } from '@/data/repositories/AuthRepository'
import type { Session } from '@supabase/supabase-js'

export class SignIn {
  constructor(private readonly authRepository: AuthRepository) {}

  execute(input: SignInAuthInput): Promise<Session> {
    return this.authRepository.signIn(input)
  }
}
