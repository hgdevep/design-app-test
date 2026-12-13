import type { DesignQrRepository } from '../repositories/DesignQrRepository.ts'

export class ManageDesignQr {
  constructor(private readonly repository: DesignQrRepository) {}
  getTargets(businessId: string, sourceId: string, search = '', page = 0) {
    if (!businessId || !sourceId || !Number.isInteger(page) || page < 0 || search.length > 180) throw new Error('Consulta de diseños no válida.')
    return this.repository.getTargets(businessId, sourceId, search, page)
  }
  saveTarget(businessId: string, sourceId: string, targetId: string) {
    if (!businessId || !sourceId || !targetId || sourceId === targetId) throw new Error('Selecciona otro diseño digital de tu negocio.')
    return this.repository.saveTarget(businessId, sourceId, targetId)
  }
}
