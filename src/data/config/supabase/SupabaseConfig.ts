import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export class SupabaseConfig {
  static createClient(access: 'private' | 'public' = 'private'): SupabaseClient {
    const url = import.meta.env.VITE_SUPABASE_URL
    const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

    if (!url || !publishableKey) {
      throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY')
    }

    return createClient(url, publishableKey, access === 'public' ? {
      auth: {
        storageKey: 'design-app-public-view',
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    } : undefined)
  }
}

export const supabase = SupabaseConfig.createClient()
// Shared links must not inherit the session of a signed-in business.
export const publicSupabase = SupabaseConfig.createClient('public')
