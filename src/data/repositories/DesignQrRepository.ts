import type { DesignQrCode, DesignQrTarget } from '../entities/DesignQrCode.ts'

export interface DesignQrRepository {
  getTargets(businessId: string, sourceId: string, search: string, page: number): Promise<DesignQrTarget[]>
  saveTarget(businessId: string, sourceId: string, targetId: string, externalUrl?: string): Promise<void>
  ensureCode(businessId: string, sourceId: string): Promise<string>
  getByCode(businessId: string, code: string): Promise<{ sourceId: string; binding: DesignQrCode } | null>
}
