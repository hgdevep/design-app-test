import type { BusinessType } from '@/data/entities/BusinessType'
import { supabase } from '@/data/config/supabase/SupabaseConfig'
import type { BusinessTypeRepository } from '@/data/repositories/BusinessTypeRepository'

type BusinessTypeRow = {
  id: string
  nombre: string
  orden: number
}

export class SupabaseBusinessTypeRepository implements BusinessTypeRepository {
  async getAll(): Promise<BusinessType[]> {
    const { data, error } = await supabase
      .from('TiposNegocios')
      .select('id, nombre, orden')
      .eq('activo', true)
      .order('orden', { ascending: true })
      .order('nombre', { ascending: true })

    if (error) throw error

    return ((data ?? []) as BusinessTypeRow[]).map((row) => ({
      id: row.id,
      name: row.nombre,
      order: row.orden,
    }))
  }
}
