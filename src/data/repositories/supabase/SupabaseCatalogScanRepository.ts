import type { SupabaseClient } from '@supabase/supabase-js'
import type { CatalogScanRepository } from '../CatalogScanRepository'
import { supabase } from '../../config/supabase/SupabaseConfig'
import { ScannedCatalogMapper } from '../../mappers/supabase/ScannedCatalogMapper'

export class SupabaseCatalogScanRepository implements CatalogScanRepository {
  constructor(private readonly client: SupabaseClient = supabase) {}

  async scan(businessId: string, image: File) {
    const imageDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as string)
      reader.onerror = () => reject(new Error('No se pudo leer la fotografía.'))
      reader.readAsDataURL(image)
    })
    const { data, error } = await this.client.functions.invoke('structure-catalog', {
      body: { businessId, imageDataUrl },
    })
    if (error) throw new Error('No se pudo escanear el inventario.')
    return ScannedCatalogMapper.toEntity(data)
  }
}
