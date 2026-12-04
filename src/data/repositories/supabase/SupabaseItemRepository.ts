import type { ItemRepository, CreateItemInput } from '@/data/repositories/ItemRepository'
import type { Item } from '@/data/entities/Item'
import { supabase } from '@/data/config/supabase/SupabaseConfig'
import { ItemMapper, type ItemSupabaseRow } from '@/data/mappers/supabase/ItemMapper'

export class SupabaseItemRepository implements ItemRepository {
  async create(input: CreateItemInput): Promise<Item> {
    const { data, error } = await supabase
      .from('ProductosServicios')
      .insert({
        negocioId: input.negocioId,
        tipo: input.tipo,
        categoria: input.categoria,
        nombre: input.name,
        precio: input.price,
        moneda: input.currency ?? 'USD',
      })
      .select()
      .single()

    if (error) throw error
    return ItemMapper.toEntity(data as ItemSupabaseRow)
  }
}
