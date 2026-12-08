import type { DesignRepository } from '@/data/repositories/DesignRepository'

export class GetDesign {
  constructor(private readonly repository: DesignRepository) {}

  execute(businessId: string, designId: string) {
    return this.repository.getById(businessId, designId)
  }
}
