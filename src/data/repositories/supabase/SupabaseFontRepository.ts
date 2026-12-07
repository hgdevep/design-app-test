import { supabase } from '@/data/config/supabase/SupabaseConfig'
import { BusinessProfileMapper, type BusinessFontSupabaseRow } from '@/data/mappers/supabase/BusinessProfileMapper'
import type { FontPage, FontRepository } from '@/data/repositories/FontRepository'

const fontSelect = 'id, negocioId, proveedor, claveProveedor, nombre, familiaCss, variantes:VariantesFuentes(id, peso, estilo, formato, rutaStorage)'

export class SupabaseFontRepository implements FontRepository {
  async getPage(businessId: string, search: string, page: number, pageSize: number): Promise<FontPage> {
    const normalizedSearch = search.trim()
    const from = page * pageSize
    const to = from + pageSize - 1
    let query = supabase
      .from('FuentesTipograficas')
      .select(fontSelect, { count: 'exact' })
      .eq('negocioId', businessId)
      .eq('estado', 'ACTIVE')
      .eq('proveedor', 'GOOGLE')
      .order('nombre')
      .range(from, to)

    if (normalizedSearch) query = query.ilike('nombre', `%${normalizedSearch}%`)

    const { data, error, count } = await query
    if (error) throw error

    const items = BusinessProfileMapper.toFonts((data ?? []) as BusinessFontSupabaseRow[])
    return { items, hasMore: from + items.length < (count ?? 0) }
  }
}
