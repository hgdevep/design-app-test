import type { Design } from '@/data/entities/Design'
import type { DesignRepository } from '@/data/repositories/DesignRepository'

export class GetDesign {
  constructor(private readonly repository: DesignRepository) {}

  execute(businessId: string, id: string): Promise<Design | null> {
    return this.repository.getById(businessId, id)
  }
}
