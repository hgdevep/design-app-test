import type { DesignRepository } from '@/data/repositories/DesignRepository'

export class CreateDesignFromTemplate {
  constructor(private readonly repository: DesignRepository) {}

  execute(businessId: string, templateId: string) {
    if (!businessId || !templateId) throw new Error('Selecciona un negocio y una plantilla.')
    return this.repository.createFromTemplate(businessId, templateId)
  }
}
