import type { DesignKit } from '@/data/entities/DesignKit'

export interface DesignKitRepository {
  getAll(businessId: string): Promise<DesignKit[]>
  createFromTemplate(businessId: string, templateKitId: string, requestId: string): Promise<string>
}
