import type { CatalogScanRepository } from '../repositories/CatalogScanRepository'

export class ScanCatalog {
  constructor(private readonly repository: CatalogScanRepository) {}

  execute(businessId: string, image: File) {
    if (!businessId) throw new Error('No se encontró el negocio.')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) || image.size === 0 || image.size > 4 * 1024 * 1024) {
      throw new Error('La fotografía debe ser JPG, PNG o WebP y no superar 4 MB.')
    }
    return this.repository.scan(businessId, image)
  }
}
