import type { Design } from '@/data/entities/Design'
import type { DesignRepository } from '@/data/repositories/DesignRepository'
import { supabase } from '@/data/config/supabase/SupabaseConfig'
import { DesignMapper, type DesignSupabaseRow } from '@/data/mappers/supabase/DesignMapper'

const designSelect = '*, categoria:CategoriasDisenos(id, slug, nombre), estadisticas:EstadisticasDisenos(*)'

export class SupabaseDesignRepository implements DesignRepository {
  async getAll(businessId: string): Promise<Design[]> {
    const { data, error } = await supabase
      .from('Disenos')
      .select(designSelect)
      .eq('negocioId', businessId)
      .order('fechaActualizacion', { ascending: false })

    if (error) throw error
    return ((data ?? []) as DesignSupabaseRow[]).map(DesignMapper.toEntity)
  }

  async getRecent(businessId: string, limit: number): Promise<Design[]> {
    const { data, error } = await supabase
      .from('Disenos')
      .select(designSelect)
      .eq('negocioId', businessId)
      .order('fechaActualizacion', { ascending: false })
      .limit(limit)

    if (error) throw error
    return ((data ?? []) as DesignSupabaseRow[]).map(DesignMapper.toEntity)
  }

  async getById(businessId: string, id: string): Promise<Design | null> {
    const { data, error } = await supabase
      .from('Disenos')
      .select(designSelect)
      .eq('negocioId', businessId)
      .eq('id', id)
      .maybeSingle()

    if (error) throw error
    return data ? DesignMapper.toEntity(data as DesignSupabaseRow) : null
  }
}
