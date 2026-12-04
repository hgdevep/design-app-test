import type { Session } from '@supabase/supabase-js'

export interface SignUpAuthInput {
  email: string
  password: string
  name: string
}

export interface SignInAuthInput {
  email: string
  password: string
}

export interface SignUpAuthResult {
  session: Session | null
  requiresEmailConfirmation: boolean
}

export interface AuthRepository {
  getSession(): Promise<Session | null>
  onAuthStateChange(callback: (session: Session | null) => void): () => void
  isEmailRegistered(email: string): Promise<boolean>
  signUp(input: SignUpAuthInput): Promise<SignUpAuthResult>
  signIn(input: SignInAuthInput): Promise<Session>
  signOut(): Promise<void>
}
