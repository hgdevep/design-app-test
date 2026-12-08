import type { BusinessFont } from '@/data/entities/BusinessFont'

export interface FontPage {
  items: BusinessFont[]
  hasMore: boolean
}

export interface FontRepository {
  getPage(businessId: string, search: string, page: number, pageSize: number): Promise<FontPage>
  getCatalog(search?: string): Promise<BusinessFont[]>
}
