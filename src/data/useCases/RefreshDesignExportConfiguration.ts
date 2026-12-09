import type { DesignRepository } from '../repositories/DesignRepository.ts'

export class RefreshDesignExportConfiguration {
  constructor(private readonly repository: DesignRepository) {}
  execute(businessId: string, designId: string) {
    if (!businessId || !designId) throw new Error('Selecciona un diseño de tu negocio.')
    return this.repository.refreshExportConfiguration(businessId, designId)
  }
}
