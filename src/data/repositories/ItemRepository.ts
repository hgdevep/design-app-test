import type { Item } from '@/data/entities/Item'
import type { Category, ItemType } from '@/data/entities/Category'

export interface CreateItemInput {
  negocioId: string
  tipo: ItemType
  categoria: string
  name: string
  price: number | null
  currency?: string
  characteristics?: string[]
  images?: File[]
}

export interface ImportItemInput extends Omit<CreateItemInput, 'images' | 'characteristics'> {
  id: string
  action: 'CREATE' | 'UPDATE'
  currency: string
  characteristics: { id: string; text: string }[]
}

export interface UpdateItemInput {
  negocioId: string
  id: string
  categoria?: string
  name?: string
  price?: number | null
  currency?: string
  characteristics?: string[]
}

export interface CreateItemImageInput {
  negocioId: string
  productoServicioId: string
  url: string
  order?: number
  isPrimary?: boolean
}

export interface ItemRepository {
  getAll(negocioId: string): Promise<Item[]>
  getById(negocioId: string, id: string): Promise<Item | null>
  getCategories(negocioId: string, tipo?: ItemType): Promise<Category[]>
  create(input: CreateItemInput): Promise<Item>
  update(input: UpdateItemInput): Promise<Item>
  delete(negocioId: string, id: string): Promise<void>
  addImages(negocioId: string, productoServicioId: string, files: File[]): Promise<Item>
  addImage(input: CreateItemImageInput): Promise<Item>
  deleteImage(negocioId: string, imageId: string): Promise<void>
}
