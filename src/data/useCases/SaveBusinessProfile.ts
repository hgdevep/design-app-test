import type { BusinessProfile, BusinessProfileDraft } from '@/data/entities/BusinessProfile'
import type { BusinessProfileRepository } from '@/data/repositories/BusinessProfileRepository'

export class SaveBusinessProfile {
  constructor(private readonly repository: BusinessProfileRepository) {}

  execute(input: BusinessProfileDraft): Promise<BusinessProfile> {
    return this.repository.save(input)
  }
}
