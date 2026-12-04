import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export class SupabaseConfig {
  static createClient(): SupabaseClient {
    const url = import.meta.env.VITE_SUPABASE_URL
    const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

    if (!url || !publishableKey) {
      throw new Error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY')
    }

    return createClient(url, publishableKey)
  }
}

export const supabase = SupabaseConfig.createClient()
