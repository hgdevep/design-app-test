import type { Design } from '@/data/entities/Design'
import type { DesignRepository } from '@/data/repositories/DesignRepository'

export class GetDesigns {
  constructor(private readonly repository: DesignRepository) {}

  execute(businessId: string): Promise<Design[]> {
    return this.repository.getAll(businessId)
  }
}
