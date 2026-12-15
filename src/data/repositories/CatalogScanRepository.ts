import type { ScannedCatalog } from '../entities/ScannedCatalog'

export interface CatalogScanRepository {
  scan(businessId: string, image: File): Promise<ScannedCatalog>
}
