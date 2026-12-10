import { supabase } from '@/data/config/supabase/SupabaseConfig'
import { BusinessProfileMapper, type BusinessFontSupabaseRow } from '@/data/mappers/supabase/BusinessProfileMapper'
import type { BusinessFont } from '@/data/entities/BusinessFont'
import type { FontPage, FontRepository } from '@/data/repositories/FontRepository'

const fontSelect = 'id, proveedor, claveProveedor, nombre, familiaCss, variantes:VariantesFuentes(id, peso, estilo, formato, rutaStorage)'

export class SupabaseFontRepository implements FontRepository {
  // Keep the repository contract compatible; the catalog no longer belongs to a business.
  async getPage(_businessId: string, search: string, page: number, pageSize: number): Promise<FontPage> {
    const normalizedSearch = search.trim()
    const from = page * pageSize
    const to = from + pageSize - 1
    let query = supabase
      .from('FuentesTipograficas')
      .select(fontSelect, { count: 'exact' })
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

  async getCatalog(search = ''): Promise<BusinessFont[]> {
    let query = supabase
      .from('FuentesTipograficas')
      .select(fontSelect)
      .eq('estado', 'ACTIVE')
      .order('nombre')
      .order('id')
      .limit(20)
    const term = search.trim().slice(0, 100).replace(/[\\%_]/g, '\\$&')
    if (term) query = query.ilike('nombre', `%${term}%`)
    const { data, error } = await query
    if (error) throw error
    return BusinessProfileMapper.toFonts((data ?? []) as BusinessFontSupabaseRow[])
  }
}
