import type { SupabaseClient } from '@supabase/supabase-js'
import type { DesignTemplateKitRepository } from '../DesignTemplateKitRepository.ts'
import type { DesignTemplateKitInput } from '../../entities/DesignTemplateKit.ts'
import { DesignTemplateKitMapper, type DesignTemplateKitRow } from '../../mappers/supabase/DesignTemplateKitMapper.ts'

const kitSelect = 'id, nombre, descripcion, fechaCreacion, fechaActualizacion, elementos:ElementosKitsDisenosPlantillas(disenoPlantillaId, orden, qrDestinoPlantillaId)'

function persistenceError(error: { message: string; code?: string }) {
  if (['42P01', 'PGRST200', 'PGRST202', 'PGRST205'].includes(error.code ?? '')) {
    return new Error('El catálogo de kits no está preparado. Aplica la migración de kits indicada en docs/SUPABASE_MIGRATIONS.md, no la inicial.')
  }
  if (error.code === 'P0001') return new Error(error.message)
  return new Error('No se pudo acceder al catálogo de kits. Intenta de nuevo.', { cause: error })
}

export class SupabaseDesignTemplateKitRepository implements DesignTemplateKitRepository {
  constructor(private readonly client: SupabaseClient) {}

  async getAll() {
    const { data, error } = await this.client.from('KitsDisenosPlantillas')
      .select(kitSelect).order('fechaActualizacion', { ascending: false }).order('id')
    if (error) throw persistenceError(error)
    return ((data ?? []) as DesignTemplateKitRow[]).map(DesignTemplateKitMapper.toEntity)
  }

  async save(input: DesignTemplateKitInput, id?: string) {
    const endpoint = input.qrTargets ? 'guardarKitDisenosPlantillasConQR' : 'guardarKitDisenosPlantillas'
    const { data, error } = await this.client.rpc(endpoint, DesignTemplateKitMapper.toParameters(input, id))
    if (error) throw persistenceError(error)
    if (!data) throw new Error('No se pudo guardar el kit.')
    return DesignTemplateKitMapper.toEntity(data as DesignTemplateKitRow)
  }

  async getAvailable() {
    const { data, error } = await this.client.rpc('obtenerKitsPlantillasDisponibles')
    if (error) throw persistenceError(error)
    return ((data ?? []) as DesignTemplateKitRow[]).map(DesignTemplateKitMapper.toEntity)
  }
}
