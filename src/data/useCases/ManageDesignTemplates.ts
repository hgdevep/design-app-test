import type { DesignTemplateInput } from '@/data/entities/DesignTemplate'
import type { DesignInventoryType, DesignUniqueItemType } from '@/data/entities/Design'
import type { DesignTemplateRepository } from '@/data/repositories/DesignTemplateRepository'
import { parseTemplateDocument } from '../../helpers/templateDocument.ts'
import { configureTemplateInventory, createPublishedTemplatePreview, validateTemplateConfiguration } from '../../helpers/templatePublication.ts'
import { createTemplateDraft, restorePublishedTemplateAssets } from '../../helpers/templateDraft.ts'

export class ManageDesignTemplates {
  constructor(private readonly repository: DesignTemplateRepository) {}

  getCategories() { return this.repository.getCategories() }
  async getAll() {
    const templates = await this.repository.getAll()
    return templates.map(restorePublishedTemplateAssets)
  }
  getPublished() { return this.repository.getPublished() }
  uploadImage(file: File) {
    if (!file.size || file.size > 5 * 1024 * 1024) throw new Error('La imagen debe pesar entre 1 byte y 5 MB.')
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) {
      throw new Error('Usa una imagen PNG, JPEG, WebP o SVG.')
    }
    return this.repository.uploadImage(file)
  }
  delete(id: string) {
    if (!id) throw new Error('No se encontró la plantilla.')
    return this.repository.delete(id)
  }

  async save(input: DesignTemplateInput, current?: { id: string; revision: number; baseline?: DesignTemplateInput }) {
    validateTemplateConfiguration(input)
    const document = parseTemplateDocument(input.document)
    const sampleData = configureTemplateInventory(input.sampleData, input)
    return this.repository.save(createTemplateDraft({ ...input, document, sampleData }, current?.baseline), current)
  }

  async publish(input: DesignTemplateInput, current?: { id: string; revision: number }) {
    const preview = await createPublishedTemplatePreview(input, (file) => this.uploadImage(file))
    // Publish the snapshot only after all uploads and the draft save succeed.
    const saved = await this.save({ ...input, document: preview.templateDocument, sampleData: preview.sampleData }, current)
    return this.repository.publish(saved.id, preview)
  }

  getInventory(categoryId: string, type: DesignInventoryType, uniqueType: DesignUniqueItemType | null) {
    if (!categoryId) throw new Error('Selecciona una categoría de diseño para cargar el inventario dummy.')
    return this.repository.getInventory(categoryId, type, uniqueType)
  }
}
