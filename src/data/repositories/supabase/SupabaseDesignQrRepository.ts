import type { SupabaseClient } from '@supabase/supabase-js'
import type { DesignQrRepository } from '../DesignQrRepository.ts'
import { DesignQrMapper, type DesignQrRow, type DesignQrTargetRow } from '../../mappers/supabase/DesignQrMapper.ts'

export class SupabaseDesignQrRepository implements DesignQrRepository {
  constructor(private readonly client: SupabaseClient) {}

  async ensureCode(businessId: string, sourceId: string): Promise<string> {
    const { data, error } = await this.client.rpc('obtenerOCrearQRDiseno', { p_negocio_id: businessId, p_diseno_id: sourceId })
    if (error) throw new Error(error.code === 'P0001' ? error.message : 'No se pudo obtener el código QR.', { cause: error })
    if (typeof data !== 'string' || !/^\d{16,40}$/.test(data)) throw new Error('El código QR no es válido.')
    return data
  }

  async getByCode(businessId: string, code: string) {
    const { data, error } = await this.client.from('DisenosCodigosQR')
      .select('id, codigoQr, enlaceRedireccion, estado, destinoDisenoId, bloqueadoPorKit, kitId, source:Disenos!DisenosCodigosQR_disenoId_fkey(id), destino:Disenos!DisenosCodigosQR_destinoDisenoId_fkey(id, nombre, codigoPublico, modalidad, estado)')
      .eq('negocioId', businessId).eq('codigoQr', code).eq('estado', 'ACTIVE').maybeSingle()
    if (error) throw new Error('No se pudo consultar el QR.', { cause: error })
    if (!data) return null
    const row = data as DesignQrRow & { source?: { id: string } | { id: string }[] | null }
    const source = Array.isArray(row.source) ? row.source[0] : row.source
    return source?.id ? { sourceId: source.id, binding: DesignQrMapper.toEntity(row) } : null
  }

  async getTargets(businessId: string, sourceId: string, search: string, page: number) {
    let query = this.client.from('Disenos').select('id, nombre, codigoPublico, modalidad, estado, miniaturaUrl, categoria:CategoriasDisenos(nombre)')
      .eq('negocioId', businessId).in('modalidad', ['DIGITAL', 'BOTH']).neq('estado', 'DELETED').neq('id', sourceId)
      .order('nombre').order('id').range(page * 20, page * 20 + 19)
    if (search.trim()) query = query.ilike('nombre', `%${search.trim().replace(/[%_\\]/g, '\\$&')}%`)
    const { data, error } = await query
    if (error) throw new Error('No se pudieron consultar tus diseños digitales.', { cause: error })
    return ((data ?? []) as DesignQrTargetRow[]).map(DesignQrMapper.target)
  }

  async saveTarget(businessId: string, sourceId: string, targetId: string, externalUrl?: string) {
    const { error } = await this.client.rpc(externalUrl === undefined ? 'guardarQRDiseno' : 'guardarQRDisenoConEnlace', {
      p_negocio_id: businessId, p_diseno_id: sourceId, p_destino_id: targetId || null,
      ...(externalUrl === undefined ? {} : { p_enlace: externalUrl }),
    })
    if (error) throw new Error(error.code === 'P0001' ? error.message : 'No se pudo guardar el destino del QR.', { cause: error })
  }
}
