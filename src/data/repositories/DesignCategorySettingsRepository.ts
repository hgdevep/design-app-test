import type { DesignCategorySetting } from '../entities/DesignCategorySetting.ts'

export interface DesignCategorySettingsRepository {
  getByCategory(categoryId: string): Promise<DesignCategorySetting[]>
}
