import type { DesignKit } from '@/data/entities/DesignKit'
import type { DesignKitRepository } from '@/data/repositories/DesignKitRepository'
import { supabase } from '@/data/config/supabase/SupabaseConfig'
import { DesignKitMapper, type DesignKitSupabaseRow } from '@/data/mappers/supabase/DesignKitMapper'

const kitSelect = '*, elementos:ElementosKitsDisenos(id, disenoId, orden, cantidad, obligatorio, diseno:Disenos(nombre, modalidad, categoria:CategoriasDisenos(nombre)))'

export class SupabaseDesignKitRepository implements DesignKitRepository {
  async createFromTemplate(businessId: string, templateKitId: string, requestId: string): Promise<string> {
    const { data, error } = await supabase.rpc('crearKitDisenosDesdePlantilla', {
      p_negocio_id: businessId, p_kit_plantilla_id: templateKitId, p_solicitud_id: requestId,
    })
    if (error) throw new Error(error.code === 'P0001' ? error.message : 'No se pudo crear el kit. Revisa que sus plantillas estén publicadas.', { cause: error })
    if (typeof data !== 'string') throw new Error('No se pudo obtener el kit creado.')
    return data
  }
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
