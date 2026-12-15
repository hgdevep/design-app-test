import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/data/config/supabase/SupabaseConfig'
import type { AuthRepository, SignInAuthInput, SignUpAuthInput, SignUpAuthResult } from '@/data/repositories/AuthRepository'

export class SupabaseAuthRepository implements AuthRepository {
  async getSession(): Promise<Session | null> {
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    if (!data.session) return null

    const { error: userError } = await supabase.auth.getUser()
    if (userError) {
      await supabase.auth.signOut({ scope: 'local' })
      return null
    }

    return data.session
  }

  onAuthStateChange(callback: (session: Session | null) => void): () => void {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session))
    return () => data.subscription.unsubscribe()
  }

  async isEmailRegistered(email: string): Promise<boolean> {
    const { data, error } = await supabase
      .from('MiembrosNegocios')
      .select('id')
      .eq('correo', email.trim().toLowerCase())
      .maybeSingle()

    if (error) throw error
    return data !== null
  }

  async signUp(input: SignUpAuthInput): Promise<SignUpAuthResult> {
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: { display_name: input.name, nombre: input.name },
      },
    })

    if (error) throw error

    if (!data.session) {
      const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
        email: input.email,
        password: input.password,
      })
      if (signInError) throw signInError
      return { session: signInData.session }
    }

    return {
      session: data.session,
    }
  }

  async signIn(input: SignInAuthInput): Promise<Session> {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: input.email,
      password: input.password,
    })

    if (error) throw error
    if (!data.session) throw new Error('No se pudo iniciar la sesión')
    return data.session
  }

  async signOut(): Promise<void> {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }
}
