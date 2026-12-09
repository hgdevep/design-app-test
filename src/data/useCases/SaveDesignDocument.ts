import type { DesignRepository } from '../repositories/DesignRepository.ts'
import type { DesignDocumentMiniatures } from '../entities/Design.ts'
import type { TemplateDocument } from '../entities/DesignTemplate.ts'
import { parseTemplateDocument } from '../../helpers/templateDocument.ts'

export class SaveDesignDocument {
  private readonly repository: Pick<DesignRepository, 'saveDocument'>

  constructor(repository: Pick<DesignRepository, 'saveDocument'>) {
    this.repository = repository
  }

  async execute(businessId: string, designId: string, document: TemplateDocument, documentMiniatures?: DesignDocumentMiniatures): Promise<void> {
    if (!businessId || !designId) throw new Error('No se encontró el diseño del negocio.')
    const validated = parseTemplateDocument(document)
    await this.repository.saveDocument(businessId, designId, validated, documentMiniatures)
  }
}
