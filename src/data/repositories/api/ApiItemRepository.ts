import type { Item } from '@/data/entities/Item'
import { ItemMapper, type ItemApiResponse } from '@/data/mappers/api/ItemMapper'
import type { CreateItemInput, ItemRepository } from '@/data/repositories/ItemRepository'
import { HttpClient } from '@/data/http/HttpClient'

export class ApiItemRepository implements ItemRepository {
  constructor(private readonly httpClient = new HttpClient()) {}

  async create(input: CreateItemInput): Promise<Item> {
    const response = await this.httpClient.post<ItemApiResponse>('/items', input)
    return ItemMapper.toEntity(response)
  }
}
