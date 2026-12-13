import type { DesignKitRepository } from '../repositories/DesignKitRepository.ts'

export class CreateDesignKitFromTemplate {
  constructor(private readonly repository: DesignKitRepository) {}
  execute(businessId: string, templateKitId: string, requestId: string) {
    if (!businessId || !templateKitId || !requestId) throw new Error('Selecciona un negocio y un kit.')
    return this.repository.createFromTemplate(businessId, templateKitId, requestId)
  }
}
