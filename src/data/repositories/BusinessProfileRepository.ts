import type { BusinessProfile, BusinessProfileDraft } from '@/data/entities/BusinessProfile'

export interface BusinessProfileRepository {
  get(): Promise<BusinessProfile | null>
  save(input: BusinessProfileDraft): Promise<BusinessProfile>
  deleteVisualResource(resourceId: string): Promise<BusinessProfile>
}
