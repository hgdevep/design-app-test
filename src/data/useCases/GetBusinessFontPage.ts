import type { FontPage, FontRepository } from '@/data/repositories/FontRepository'

export class GetBusinessFontPage {
  constructor(private readonly repository: FontRepository) {}

  execute(businessId: string, search: string, page: number, pageSize = 40): Promise<FontPage> {
    return this.repository.getPage(businessId, search, page, pageSize)
  }
}
