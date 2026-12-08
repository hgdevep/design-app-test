import type { DesignTemplate, DesignTemplateInput, PublishedTemplatePreview, TemplateCategory, TemplateInventoryItem } from '@/data/entities/DesignTemplate'
import type { DesignInventoryType, DesignUniqueItemType } from '@/data/entities/Design'

export interface DesignTemplateRepository {
  getCategories(): Promise<TemplateCategory[]>
  getAll(): Promise<DesignTemplate[]>
  save(input: DesignTemplateInput, current?: { id: string; revision: number }): Promise<DesignTemplate>
  delete(id: string): Promise<void>
  getInventory(categoryId: string, type: DesignInventoryType, uniqueType: DesignUniqueItemType | null): Promise<TemplateInventoryItem[]>
  uploadImage(file: File): Promise<string>
  publish(id: string, preview: PublishedTemplatePreview): Promise<DesignTemplate>
  getPublished(): Promise<DesignTemplate[]>
}
