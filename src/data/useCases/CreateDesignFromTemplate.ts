import type { DesignRepository } from '@/data/repositories/DesignRepository'

export class CreateDesignFromTemplate {
  constructor(private readonly repository: DesignRepository) {}

  execute(businessId: string, templateId: string, requestId?: string) {
    if (!businessId || !templateId) throw new Error('Selecciona un negocio y una plantilla.')
    return requestId ? this.repository.createFromTemplate(businessId, templateId, requestId) : this.repository.createFromTemplate(businessId, templateId)
  }
}
