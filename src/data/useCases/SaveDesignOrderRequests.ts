import type { DesignRepository } from '@/data/repositories/DesignRepository'

export class SaveDesignOrderRequests {
  constructor(private readonly repository: DesignRepository) {}

  execute(businessId: string, designId: string, enabled: boolean) {
    return this.repository.saveOrderRequests(designId, businessId, enabled)
  }
}
