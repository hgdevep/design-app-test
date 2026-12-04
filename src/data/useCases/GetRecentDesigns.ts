import type { Design } from '@/data/entities/Design'
import type { DesignRepository } from '@/data/repositories/DesignRepository'

export class GetRecentDesigns {
  constructor(private readonly repository: DesignRepository) {}

  execute(businessId: string, limit = 5): Promise<Design[]> {
    return this.repository.getRecent(businessId, limit)
  }
}
