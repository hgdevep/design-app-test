import type { DesignQrTarget } from '../entities/DesignQrCode.ts'

export interface DesignQrRepository {
  getTargets(businessId: string, sourceId: string, search: string, page: number): Promise<DesignQrTarget[]>
  saveTarget(businessId: string, sourceId: string, targetId: string): Promise<void>
}
