import type { SupabaseClient } from '@supabase/supabase-js'
import type { DesignQrRepository } from '../DesignQrRepository.ts'
import { DesignQrMapper, type DesignQrTargetRow } from '../../mappers/supabase/DesignQrMapper.ts'

export class SupabaseDesignQrRepository implements DesignQrRepository {
  constructor(private readonly client: SupabaseClient) {}

  async getTargets(businessId: string, sourceId: string, search: string, page: number) {
    let query = this.client.from('Disenos').select('id, nombre, codigoPublico, modalidad, estado')
      .eq('negocioId', businessId).in('modalidad', ['DIGITAL', 'BOTH']).neq('estado', 'DELETED').neq('id', sourceId)
      .order('nombre').order('id').range(page * 20, page * 20 + 19)
    if (search.trim()) query = query.ilike('nombre', `%${search.trim().replace(/[%_\\]/g, '\\$&')}%`)
    const { data, error } = await query
    if (error) throw new Error('No se pudieron consultar tus diseños digitales.', { cause: error })
    return ((data ?? []) as DesignQrTargetRow[]).map(DesignQrMapper.target)
  }

  async saveTarget(businessId: string, sourceId: string, targetId: string) {
    const { error } = await this.client.rpc('guardarQRDiseno', {
      p_negocio_id: businessId, p_diseno_id: sourceId, p_destino_id: targetId,
    })
    if (error) throw new Error(error.code === 'P0001' ? error.message : 'No se pudo guardar el destino del QR.', { cause: error })
  }
}
