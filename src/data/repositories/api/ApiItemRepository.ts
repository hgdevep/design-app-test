import type { Category, ItemType } from '@/data/entities/Category'
import type { Item } from '@/data/entities/Item'
import { ItemMapper, type ItemApiResponse } from '@/data/mappers/api/ItemMapper'
import { CategoryMapper, type CategoryApiResponse } from '@/data/mappers/api/CategoryMapper'
import type { CreateItemInput, CreateItemImageInput, ItemRepository, UpdateItemInput } from '@/data/repositories/ItemRepository'
import { HttpClient } from '@/data/http/HttpClient'

export class ApiItemRepository implements ItemRepository {
  constructor(private readonly httpClient = new HttpClient()) {}

  async getAll(negocioId: string): Promise<Item[]> {
    const response = await this.httpClient.get<ItemApiResponse[]>(`/items?businessId=${encodeURIComponent(negocioId)}`)
    return response.map(ItemMapper.toEntity)
  }

  async getById(negocioId: string, id: string): Promise<Item | null> {
    const response = await this.httpClient.get<ItemApiResponse | null>(`/items/${encodeURIComponent(id)}?businessId=${encodeURIComponent(negocioId)}`)
    return response ? ItemMapper.toEntity(response) : null
  }

  async getCategories(negocioId: string, tipo?: ItemType): Promise<Category[]> {
    const suffix = tipo ? `&type=${encodeURIComponent(tipo)}` : ''
    const response = await this.httpClient.get<CategoryApiResponse[]>(`/categories?businessId=${encodeURIComponent(negocioId)}${suffix}`)
    return response.map(CategoryMapper.toEntity)
  }

  async create(input: CreateItemInput): Promise<Item> {
    const response = await this.httpClient.post<ItemApiResponse>('/items', input)
    return ItemMapper.toEntity(response)
  }

  async update(input: UpdateItemInput): Promise<Item> {
    const response = await this.httpClient.put<ItemApiResponse>(`/items/${encodeURIComponent(input.id)}`, input)
    return ItemMapper.toEntity(response)
  }

  async delete(negocioId: string, id: string): Promise<void> {
    await this.httpClient.delete<void>(`/items/${encodeURIComponent(id)}?businessId=${encodeURIComponent(negocioId)}`)
  }

  async addImages(negocioId: string, productoServicioId: string, files: File[]): Promise<Item> {
    const response = await this.httpClient.post<ItemApiResponse>(`/items/${encodeURIComponent(productoServicioId)}/images`, {
      negocioId,
      files,
    })
    return ItemMapper.toEntity(response)
  }

  async addImage(input: CreateItemImageInput): Promise<Item> {
    const response = await this.httpClient.post<ItemApiResponse>(`/items/${encodeURIComponent(input.productoServicioId)}/images`, input)
    return ItemMapper.toEntity(response)
  }

  async deleteImage(negocioId: string, imageId: string): Promise<void> {
    await this.httpClient.delete<void>(`/item-images/${encodeURIComponent(imageId)}?businessId=${encodeURIComponent(negocioId)}`)
  }
}
