import type { BusinessType } from '@/data/entities/BusinessType'

export interface BusinessTypeRepository {
  getAll(): Promise<BusinessType[]>
}
