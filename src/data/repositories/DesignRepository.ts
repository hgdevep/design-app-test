import type { Design } from '@/data/entities/Design'

export interface DesignRepository {
  getAll(businessId: string): Promise<Design[]>
  getRecent(businessId: string, limit: number): Promise<Design[]>
  getById(businessId: string, id: string): Promise<Design | null>
}
