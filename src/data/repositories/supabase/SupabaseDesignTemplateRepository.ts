import { supabase } from '@/data/config/supabase/SupabaseConfig'
import type { DesignTemplateInput, PublishedTemplatePreview, TemplateInventoryItem } from '@/data/entities/DesignTemplate'
import type { DesignInventoryType, DesignUniqueItemType } from '@/data/entities/Design'
import { DesignTemplateMapper, type DesignTemplateRow } from '@/data/mappers/supabase/DesignTemplateMapper'
import type { DesignTemplateRepository } from '@/data/repositories/DesignTemplateRepository'

const templateSelect = '*, exportacion:DisenosPlantillasExportacionConfiguracion(configuracion)'

function persistenceError(error: { message: string; code?: string }): Error {
  if (error.code === 'PGRST202' || error.code === 'PGRST200') {
    return new Error('Revisa el esquema de plantillas y exportación siguiendo docs/SUPABASE_MIGRATIONS.md. No apliques la inicial sobre una base existente.')
  }
  if (error.code === '42P01' || error.code === 'PGRST205') {
    return new Error('El esquema del catálogo no está preparado. Revisa docs/SUPABASE_MIGRATIONS.md. Puedes seguir trabajando y descargar el JSON.')
  }
  return new Error(`No se pudo acceder al catálogo de plantillas: ${error.message}`)
}

export class SupabaseDesignTemplateRepository implements DesignTemplateRepository {
  async uploadImage(file: File): Promise<string> {
    const extensions: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' }
    const extension = extensions[file.type]
    if (!extension) throw new Error('Formato de imagen no soportado.')
    const bucket = 'design-template-assets'
    const path = `images/${crypto.randomUUID()}.${extension}`
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
      contentType: file.type, cacheControl: '31536000', upsert: false,
    })
    if (error) throw new Error(`No se pudo subir la imagen fija a Storage: ${error.message}. Revisa la migración del bucket design-template-assets.`)
    return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
  }

  async getCategories() {
    const { data, error } = await supabase.from('CategoriasDisenos')
      .select('id, nombre, slug').eq('estado', 'ACTIVE').order('orden')
    if (error) throw persistenceError(error)
    return (data ?? []).map(DesignTemplateMapper.category)
  }

  async getAll() {
    const { data, error } = await supabase.from('DisenosPlantillas')
      .select(templateSelect).eq('estado', 'ACTIVE').order('fechaActualizacion', { ascending: false })
    if (error) throw persistenceError(error)
    return ((data ?? []) as DesignTemplateRow[]).map(DesignTemplateMapper.toEntity)
  }

  async getPublished() {
    const { data, error } = await supabase.from('DisenosPlantillas')
      .select(templateSelect).eq('estado', 'ACTIVE').eq('publicada', true)
      .not('documentoVistaPrevia', 'is', null).order('fechaActualizacion', { ascending: false })
    if (error) throw persistenceError(error)
    return ((data ?? []) as DesignTemplateRow[]).map((row) => {
      const template = DesignTemplateMapper.toEntity(row)
      const preview = template.previewDocument!
      return { ...template, ...preview.configuration, exportConfiguration: preview.configuration.exportConfiguration ?? null, document: preview.templateDocument, sampleData: preview.sampleData }
    })
  }

  async publish(id: string, preview: PublishedTemplatePreview) {
    const { data, error } = await supabase.from('DisenosPlantillas')
      .update({ publicada: true, documentoVistaPrevia: preview })
      .eq('id', id).eq('estado', 'ACTIVE').select(templateSelect).maybeSingle()
    if (error) throw persistenceError(error)
    if (!data) throw new Error('La plantilla no existe o fue eliminada.')
    return DesignTemplateMapper.toEntity(data as unknown as DesignTemplateRow)
  }

  async save(input: DesignTemplateInput, current?: { id: string; revision: number }) {
    const row = DesignTemplateMapper.toRow(input)
    const { data, error } = await supabase.rpc('guardarBorradorPlantillaDiseno', {
      p_id: current?.id ?? null, p_input: row,
    }).single()
    if (error) throw persistenceError(error)
    if (!data) throw new Error('No se pudo guardar: la plantilla no existe o fue eliminada.')
    // The RPC saves both rows atomically; its composite response has no embedded relation.
    const saved = data as DesignTemplateRow
    return { ...DesignTemplateMapper.toEntity(saved), exportConfiguration: input.exportConfiguration }
  }

  async delete(id: string): Promise<void> {
    const { data, error } = await supabase.from('DisenosPlantillas')
      .update({ estado: 'DELETED' })
      .eq('id', id)
      .eq('estado', 'ACTIVE')
      .select('id')
      .maybeSingle()
    if (error) throw persistenceError(error)
    if (!data) throw new Error('La plantilla no existe o ya fue eliminada.')
  }

  async getInventory(categoryId: string, type: DesignInventoryType, uniqueType: DesignUniqueItemType | null): Promise<TemplateInventoryItem[]> {
    let query = supabase.from('DisenosPlantillasInventario')
      .select('id, disenoCategoriaId, tipo, categoria, nombre, precio, moneda, caracteristicas, imagenes, orden')
      .eq('disenoCategoriaId', categoryId).eq('estado', 'ACTIVE')
      .order('orden').order('nombre').order('id')
      .limit(uniqueType ? 1 : 200)
    if (uniqueType === 'PRODUCT' || (!uniqueType && type === 'PRODUCTS')) query = query.eq('tipo', 'PRODUCTO')
    if (uniqueType === 'SERVICE' || (!uniqueType && type === 'SERVICES')) query = query.eq('tipo', 'SERVICIO')
    const { data, error } = await query
    if (error) throw persistenceError(error)
    return (data ?? []).map((row) => ({
      id: row.id, designCategoryId: row.disenoCategoriaId,
      type: row.tipo as TemplateInventoryItem['type'], category: row.categoria,
      name: row.nombre, price: row.precio == null ? null : Number(row.precio), currency: row.moneda,
      characteristics: Array.isArray(row.caracteristicas) ? row.caracteristicas.filter((item): item is string => typeof item === 'string') : [],
      images: Array.isArray(row.imagenes) ? row.imagenes.filter((item): item is string => typeof item === 'string') : [],
      order: row.orden,
    }))
  }
}
