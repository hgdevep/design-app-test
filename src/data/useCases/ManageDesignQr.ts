import type { DesignQrRepository } from '../repositories/DesignQrRepository.ts'
import { isQrRedirectUrl } from '../../helpers/qrRedirect.ts'

export class ManageDesignQr {
  constructor(private readonly repository: DesignQrRepository) {}
  ensureCode(businessId: string, sourceId: string) {
    if (!businessId || !sourceId) throw new Error('El diseño no está disponible.')
    return this.repository.ensureCode(businessId, sourceId)
  }
  getByCode(businessId: string, code: string) {
    if (!businessId || !/^\d{16,40}$/.test(code)) throw new Error('Código QR no válido.')
    return this.repository.getByCode(businessId, code)
  }
  getTargets(businessId: string, sourceId: string, search = '', page = 0) {
    if (!businessId || !sourceId || !Number.isInteger(page) || page < 0 || search.length > 180) throw new Error('Consulta de diseños no válida.')
    return this.repository.getTargets(businessId, sourceId, search, page)
  }
  saveTarget(businessId: string, sourceId: string, targetId: string, externalUrl?: string) {
    if (!businessId || !sourceId) throw new Error('El diseño no está disponible.')
    if (externalUrl !== undefined) {
      if (targetId || !isQrRedirectUrl(externalUrl)) throw new Error('Escribe un enlace HTTP o HTTPS válido, sin credenciales ni espacios.')
    } else if (!targetId || sourceId === targetId) throw new Error('Selecciona otro diseño digital de tu negocio.')
    return this.repository.saveTarget(businessId, sourceId, targetId, externalUrl)
  }
}
