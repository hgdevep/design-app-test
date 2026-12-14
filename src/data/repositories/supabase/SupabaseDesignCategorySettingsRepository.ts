import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/data/config/supabase/SupabaseConfig'
import type { DesignCategorySetting } from '../../entities/DesignCategorySetting.ts'
import type { DesignCategorySettingsRepository } from '../DesignCategorySettingsRepository.ts'
import { DesignCategorySettingMapper, type DesignCategorySettingRow } from '../../mappers/supabase/DesignCategorySettingMapper.ts'

export class SupabaseDesignCategorySettingsRepository implements DesignCategorySettingsRepository {
  constructor(private readonly client: SupabaseClient = supabase) {}

  async getByCategory(categoryId: string): Promise<DesignCategorySetting[]> {
    const { data, error } = await this.client.from('DisenosCategoriasConfiguraciones')
      .select('configuracion').eq('categoriaId', categoryId).order('orden').order('id')
    if (error) throw new Error('No se pudieron cargar las configuraciones de este diseño.', { cause: error })
    return ((data ?? []) as DesignCategorySettingRow[]).map(DesignCategorySettingMapper.toEntity)
  }
}
