import type { BusinessProfile } from '@/data/entities/BusinessProfile'
import type { BusinessProfileRepository } from '@/data/repositories/BusinessProfileRepository'

export class DeleteBusinessVisualResource {
  constructor(private readonly repository: BusinessProfileRepository) {}

  execute(resourceId: string): Promise<BusinessProfile> {
    return this.repository.deleteVisualResource(resourceId)
  }
}
