import type { Category, ItemType } from '@/data/entities/Category'
import type { Item } from '@/data/entities/Item'
import type {
  CreateItemImageInput,
  CreateItemInput,
  ImportItemInput,
  ItemRepository,
  UpdateItemInput,
} from '@/data/repositories/ItemRepository'
import { supabase } from '@/data/config/supabase/SupabaseConfig'
import type { InventoryImportRepository } from '../InventoryImportRepository'
import {
  ItemMapper,
  type CategorySupabaseRow,
  type CharacteristicSupabaseRow,
  type ImageSupabaseRow,
  type ItemSupabaseRow,
} from '@/data/mappers/supabase/ItemMapper'

const bucketName = 'business-assets'

type CategoryLookup = Map<string, CategorySupabaseRow>

function normalize(value: string): string {
  return value.trim()
}

function fileExtension(file: File): string {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension === 'jpeg') return 'jpg'
  return extension && /^[a-z0-9]+$/.test(extension) ? extension : 'jpg'
}

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  return rows.reduce((groups, row) => {
    const groupKey = key(row)
    const group = groups.get(groupKey) ?? []
    group.push(row)
    groups.set(groupKey, group)
    return groups
  }, new Map<string, T[]>())
}

export class SupabaseItemRepository implements ItemRepository, InventoryImportRepository {
  async getAll(negocioId: string): Promise<Item[]> {
    const { data, error } = await supabase
      .from('ProductosServicios')
      .select('*')
      .eq('negocioId', negocioId)
      .eq('estado', 'ACTIVE')
      .order('fechaCreacion', { ascending: false })

    if (error) throw error
    const rows = (data ?? []) as ItemSupabaseRow[]
    return this.mapItems(rows, negocioId)
  }

  async getById(negocioId: string, id: string): Promise<Item | null> {
    const { data, error } = await supabase
      .from('ProductosServicios')
      .select('*')
      .eq('id', id)
      .eq('negocioId', negocioId)
      .eq('estado', 'ACTIVE')
      .maybeSingle()

    if (error) throw error
    if (!data) return null
    const items = await this.mapItems([data as ItemSupabaseRow], negocioId)
    return items[0] ?? null
  }

  async getCategories(_negocioId: string, tipo?: ItemType): Promise<Category[]> {
    let query = supabase
      .from('CategoriasProductosServicios')
      .select('*')
      .eq('estado', 'ACTIVE')
      .order('nombre')

    if (tipo) query = query.eq('tipo', tipo)

    const { data, error } = await query
    if (error) throw error

    return ((data ?? []) as CategorySupabaseRow[]).map((row) => ({
      id: row.id,
      negocioId: row.negocioId,
      tipo: row.tipo,
      name: row.nombre,
      status: row.estado,
      createdAt: row.fechaCreacion,
      deletedAt: row.fechaEliminacion,
    }))
  }

  async create(input: CreateItemInput): Promise<Item> {
    const categoryId = await this.ensureCategory(input.negocioId, input.tipo, input.categoria)
    const { data, error } = await supabase
      .from('ProductosServicios')
      .insert({
        negocioId: input.negocioId,
        categoriaId: categoryId,
        tipo: input.tipo,
        nombre: normalize(input.name),
        precio: input.price,
        moneda: input.currency ?? 'USD',
        estado: 'ACTIVE',
      })
      .select()
      .single()
    if (error) throw error

    const itemId = (data as ItemSupabaseRow).id
    await this.replaceCharacteristics(itemId, input.characteristics ?? [])
    const created = await this.getById(input.negocioId, itemId)
    if (!created) throw new Error('No se pudo recuperar el producto creado')
    if (input.images && input.images.length > 0) {
      return this.addImages(input.negocioId, itemId, input.images)
    }
    return created
  }

  async importItems(inputs: ImportItemInput[]): Promise<void> {
    if (inputs.length === 0) return
    const businessId = inputs[0].negocioId
    if (inputs.some((input) => input.negocioId !== businessId)) throw new Error('El inventario debe pertenecer al mismo negocio.')
    if (inputs.some((input) => !['CREATE', 'UPDATE'].includes(input.action))) throw new Error('Acción de inventario inválida.')
    if (new Set(inputs.map((input) => input.id)).size !== inputs.length) throw new Error('La selección contiene registros repetidos.')
    const updateIds = inputs.filter((input) => input.action === 'UPDATE').map((input) => input.id)
    if (updateIds.length > 0) {
      // A match is a hint, not authorization. Never turn a missing/inaccessible
      // UPDATE into an INSERT, even when the catalog has changed since scanning.
      const { data, error } = await supabase.from('ProductosServicios')
        .select('id').in('id', updateIds).eq('negocioId', businessId).eq('estado', 'ACTIVE')
      if (error) throw error
      const foundIds = new Set((data ?? []).map((row: { id: string }) => row.id))
      if (updateIds.some((id) => !foundIds.has(id))) throw new Error('Un elemento a actualizar ya no está disponible en tu negocio. Vuelve a escanear.')
    }
    const categoryIds = new Map<string, string>()
    const rows: Omit<ItemSupabaseRow, 'fechaCreacion' | 'fechaEliminacion'>[] = []
    for (const input of inputs) {
      const key = `${input.tipo}:${normalize(input.categoria).toLocaleLowerCase()}`
      let categoryId = categoryIds.get(key)
      if (!categoryId) {
        categoryId = await this.ensureCategory(businessId, input.tipo, input.categoria)
        categoryIds.set(key, categoryId)
      }
      rows.push({
        id: input.id,
        negocioId: businessId,
        categoriaId: categoryId,
        tipo: input.tipo,
        nombre: normalize(input.name),
        precio: input.price,
        moneda: input.currency,
        estado: 'ACTIVE',
      })
    }
    const createIds = new Set(inputs.filter((input) => input.action === 'CREATE').map((input) => input.id))
    const createRows = rows.filter((row) => createIds.has(row.id))
    // CREATE uses stable IDs for safe retries. UPDATE uses scoped PATCH only,
    // preserving the existing item ID, images, references and creation date.
    if (createRows.length > 0) {
      const { error } = await supabase.from('ProductosServicios')
        .upsert(createRows, { onConflict: 'id', ignoreDuplicates: true })
      if (error) throw error
    }
    for (const row of rows.filter((row) => !createIds.has(row.id))) {
      const { error } = await supabase.from('ProductosServicios')
        .update({ categoriaId: row.categoriaId, tipo: row.tipo, nombre: row.nombre, precio: row.precio, moneda: row.moneda })
        .eq('id', row.id).eq('negocioId', businessId).eq('estado', 'ACTIVE')
        .select('id').single()
      if (error) throw error
    }
    const characteristics = inputs.flatMap((input) => input.characteristics
      .filter((value) => value.text.trim())
      .map((value, order) => ({
        id: value.id,
        productoServicioId: input.id,
        texto: value.text.trim(),
        orden: order,
        estado: 'ACTIVE',
      })))
    if (characteristics.length > 0) {
      const { error: characteristicsError } = await supabase.from('CaracteristicasProductosServicios')
        .upsert(characteristics, { onConflict: 'id', ignoreDuplicates: true })
      if (characteristicsError) throw characteristicsError
    }
    if (updateIds.length > 0) {
      // Install the new snapshot first, then retire only old features.
      // Retrying never retires features already saved by this same import.
      const { data, error } = await supabase.from('CaracteristicasProductosServicios')
        .select('id,productoServicioId').in('productoServicioId', updateIds).eq('estado', 'ACTIVE')
      if (error) throw error
      const desiredIds = new Set(characteristics.map((feature) => feature.id))
      const staleIds = (data ?? []).filter((row: { id: string }) => !desiredIds.has(row.id)).map((row: { id: string }) => row.id)
      if (staleIds.length > 0) {
        const { error: retireError } = await supabase.from('CaracteristicasProductosServicios')
          .update({ estado: 'DELETED', fechaEliminacion: new Date().toISOString() })
          .in('id', staleIds).in('productoServicioId', updateIds).eq('estado', 'ACTIVE')
        if (retireError) throw retireError
      }
    }
  }

  async update(input: UpdateItemInput): Promise<Item> {
    const current = await this.getById(input.negocioId, input.id)
    if (!current) throw new Error('No se encontró el producto o servicio')

    const changes: Partial<Pick<ItemSupabaseRow, 'categoriaId' | 'nombre' | 'precio' | 'moneda'>> = {}
    if (input.categoria !== undefined) {
      changes.categoriaId = await this.ensureCategory(input.negocioId, current.tipo, input.categoria)
    }
    if (input.name !== undefined) changes.nombre = normalize(input.name)
    if (input.price !== undefined) changes.precio = input.price
    if (input.currency !== undefined) changes.moneda = input.currency

    if (Object.keys(changes).length > 0) {
      const { error } = await supabase
        .from('ProductosServicios')
        .update(changes)
        .eq('id', input.id)
        .eq('negocioId', input.negocioId)
        .eq('estado', 'ACTIVE')
      if (error) throw error
    }

    if (input.characteristics !== undefined) {
      await this.replaceCharacteristics(input.id, input.characteristics)
    }

    const updated = await this.getById(input.negocioId, input.id)
    if (!updated) throw new Error('No se pudo recuperar el producto actualizado')
    return updated
  }

  async delete(negocioId: string, id: string): Promise<void> {
    const deletedAt = new Date().toISOString()
    const { error } = await supabase
      .from('ProductosServicios')
      .update({ estado: 'DELETED', fechaEliminacion: deletedAt })
      .eq('id', id)
      .eq('negocioId', negocioId)
      .eq('estado', 'ACTIVE')
    if (error) throw error

    const [characteristicsResult, imagesResult] = await Promise.all([
      supabase
        .from('CaracteristicasProductosServicios')
        .update({ estado: 'DELETED', fechaEliminacion: deletedAt })
        .eq('productoServicioId', id)
        .eq('estado', 'ACTIVE'),
      supabase
        .from('ImagenesProductosServicios')
        .update({ estado: 'DELETED', fechaEliminacion: deletedAt, esPrincipal: false })
        .eq('productoServicioId', id)
        .eq('estado', 'ACTIVE'),
    ])
    if (characteristicsResult.error) throw characteristicsResult.error
    if (imagesResult.error) throw imagesResult.error
  }

  async addImage(input: CreateItemImageInput): Promise<Item> {
    const item = await this.getById(input.negocioId, input.productoServicioId)
    if (!item) throw new Error('No se encontró el producto o servicio')

    if (input.isPrimary) {
      const { error: resetError } = await supabase
        .from('ImagenesProductosServicios')
        .update({ esPrincipal: false })
        .eq('productoServicioId', input.productoServicioId)
        .eq('estado', 'ACTIVE')
      if (resetError) throw resetError
    }

    const { error } = await supabase
      .from('ImagenesProductosServicios')
      .insert({
        productoServicioId: input.productoServicioId,
        url: normalize(input.url),
        orden: input.order ?? item.images.length,
        esPrincipal: input.isPrimary ?? item.images.length === 0,
        estado: 'ACTIVE',
      })
    if (error) throw error

    const updated = await this.getById(input.negocioId, input.productoServicioId)
    if (!updated) throw new Error('No se pudo recuperar el producto actualizado')
    return updated
  }

  async addImages(negocioId: string, productoServicioId: string, files: File[]): Promise<Item> {
    const item = await this.getById(negocioId, productoServicioId)
    if (!item) throw new Error('No se encontró el producto o servicio')
    return this.uploadImages(negocioId, productoServicioId, files, item.images.length)
  }

  async deleteImage(_negocioId: string, imageId: string): Promise<void> {
    const { error } = await supabase
      .from('ImagenesProductosServicios')
      .update({ estado: 'DELETED', fechaEliminacion: new Date().toISOString(), esPrincipal: false })
      .eq('id', imageId)
      .eq('estado', 'ACTIVE')
    if (error) throw error
  }

  private async uploadImages(negocioId: string, itemId: string, files: File[], initialOrder = 0): Promise<Item> {
    for (const [index, file] of files.entries()) {
      if (!['image/png', 'image/jpeg', 'image/svg+xml'].includes(file.type)) {
        throw new Error('Las imágenes deben ser PNG, JPG o SVG')
      }
      if (file.size > 5 * 1024 * 1024) {
        throw new Error('Cada imagen no puede superar 5 MB')
      }

      const imageLocation = `${negocioId}/products/${itemId}/${crypto.randomUUID()}.${fileExtension(file)}`
      const { error: uploadError } = await supabase.storage.from(bucketName).upload(imageLocation, file, {
        contentType: file.type,
        upsert: false,
        cacheControl: '3600',
      })
      if (uploadError) throw uploadError

      const { data: publicUrlData } = supabase.storage.from(bucketName).getPublicUrl(imageLocation)
      const { error } = await supabase.from('ImagenesProductosServicios').insert({
        productoServicioId: itemId,
        url: publicUrlData.publicUrl,
        orden: initialOrder + index,
        esPrincipal: initialOrder === 0 && index === 0,
        estado: 'ACTIVE',
      })
      if (error) throw error
    }

    const updated = await this.getById(negocioId, itemId)
    if (!updated) throw new Error('No se pudo recuperar el producto con sus imágenes')
    return updated
  }

  private async mapItems(rows: ItemSupabaseRow[], negocioId: string): Promise<Item[]> {
    if (rows.length === 0) return []

    const ids = rows.map((row) => row.id)
    const [categories, characteristicsResult, imagesResult] = await Promise.all([
      this.getCategoryRows(negocioId),
      supabase
        .from('CaracteristicasProductosServicios')
        .select('*')
        .in('productoServicioId', ids)
        .eq('estado', 'ACTIVE')
        .order('orden'),
      supabase
        .from('ImagenesProductosServicios')
        .select('*')
        .in('productoServicioId', ids)
        .eq('estado', 'ACTIVE')
        .order('orden'),
    ])

    if (characteristicsResult.error) throw characteristicsResult.error
    if (imagesResult.error) throw imagesResult.error

    const characteristics = groupBy(
      (characteristicsResult.data ?? []) as CharacteristicSupabaseRow[],
      (row) => row.productoServicioId,
    )
    const images = groupBy(
      (imagesResult.data ?? []) as ImageSupabaseRow[],
      (row) => row.productoServicioId,
    )

    return rows.map((row) => ItemMapper.toEntity(
      row,
      categories.get(row.categoriaId) ?? null,
      characteristics.get(row.id) ?? [],
      images.get(row.id) ?? [],
    ))
  }

  private async getCategoryRows(negocioId: string): Promise<CategoryLookup> {
    const { data, error } = await supabase
      .from('CategoriasProductosServicios')
      .select('*')
      .eq('estado', 'ACTIVE')

    if (error) throw error

    return ((data ?? []) as CategorySupabaseRow[]).reduce((categories, category) => {
      if (category.negocioId === null || category.negocioId === negocioId) categories.set(category.id, category)
      return categories
    }, new Map<string, CategorySupabaseRow>())
  }

  private async ensureCategory(negocioId: string, tipo: ItemType, name: string): Promise<string> {
    const normalizedName = normalize(name)
    if (!normalizedName) throw new Error('La categoría es obligatoria')

    const categories = await this.getCategoryRows(negocioId)
    const match = [...categories.values()]
      .filter((category) => category.tipo === tipo && category.nombre.toLocaleLowerCase() === normalizedName.toLocaleLowerCase())
      .sort((left, right) => Number(right.negocioId === negocioId) - Number(left.negocioId === negocioId))[0]
    if (match) return match.id

    const { data, error } = await supabase
      .from('CategoriasProductosServicios')
      .insert({
        negocioId,
        tipo,
        nombre: normalizedName,
        estado: 'ACTIVE',
      })
      .select()
      .single()
    if (error) throw error
    return (data as CategorySupabaseRow).id
  }

  private async replaceCharacteristics(itemId: string, values: string[]): Promise<void> {
    const deletedAt = new Date().toISOString()
    const { error: deleteError } = await supabase
      .from('CaracteristicasProductosServicios')
      .update({ estado: 'DELETED', fechaEliminacion: deletedAt })
      .eq('productoServicioId', itemId)
      .eq('estado', 'ACTIVE')
    if (deleteError) throw deleteError

    const characteristics = values
      .map(normalize)
      .filter(Boolean)
      .map((texto, orden) => ({
        productoServicioId: itemId,
        texto,
        orden,
        estado: 'ACTIVE',
      }))
    if (characteristics.length === 0) return

    const { error } = await supabase
      .from('CaracteristicasProductosServicios')
      .insert(characteristics)
    if (error) throw error
  }
}
