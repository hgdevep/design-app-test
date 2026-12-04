import type { DesignKit } from '@/data/entities/DesignKit'
import type { DesignKitRepository } from '@/data/repositories/DesignKitRepository'
import { supabase } from '@/data/config/supabase/SupabaseConfig'
import { DesignKitMapper, type DesignKitSupabaseRow } from '@/data/mappers/supabase/DesignKitMapper'

const kitSelect = '*, elementos:ElementosKitsDisenos(id, disenoId, orden, cantidad, obligatorio, diseno:Disenos(nombre, modalidad, categoria:CategoriasDisenos(nombre)))'

export class SupabaseDesignKitRepository implements DesignKitRepository {
  async getAll(businessId: string): Promise<DesignKit[]> {
    const { data, error } = await supabase
      .from('KitsDisenos')
      .select(kitSelect)
      .eq('negocioId', businessId)
      .order('fechaActualizacion', { ascending: false })

    if (error) throw error
    return ((data ?? []) as DesignKitSupabaseRow[]).map(DesignKitMapper.toEntity)
  }
}
