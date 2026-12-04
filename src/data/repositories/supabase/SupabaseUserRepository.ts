import type { CreateUserInput, UserRepository } from '@/data/repositories/UserRepository'
import type { User } from '@/data/entities/User'
import { supabase } from '@/data/config/supabase/SupabaseConfig'

export class SupabaseUserRepository implements UserRepository {
  async create(input: CreateUserInput): Promise<User> {
    if (!input.email && !input.phone) throw new Error('A user must have an email or phone')

    const credentials = input.email
      ? { email: input.email, password: input.password, options: { data: { display_name: input.name, nombre: input.name } } }
      : { phone: input.phone as string, password: input.password, options: { data: { display_name: input.name, nombre: input.name } } }
    const { data, error } = await supabase.auth.signUp(credentials)
    if (error) throw error
    if (!data.user) throw new Error('Supabase did not return the created user')

    return {
      id: data.user.id,
      email: data.user.email ?? input.email ?? '',
      createdAt: data.user.created_at,
    }
  }
}
