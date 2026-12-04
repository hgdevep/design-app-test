import type { BusinessProfile } from '@/data/entities/BusinessProfile'
import type { BusinessProfileRepository } from '@/data/repositories/BusinessProfileRepository'

export class GetBusinessProfile {
  constructor(private readonly repository: BusinessProfileRepository) {}

  execute(): Promise<BusinessProfile | null> {
    return this.repository.get()
  }
}
