import type { DesignCategorySettingsRepository } from '../repositories/DesignCategorySettingsRepository.ts'

export class GetDesignCategorySettings {
  constructor(private readonly repository: DesignCategorySettingsRepository) {}

  execute(categoryId: string) {
    if (!categoryId) throw new Error('No se encontró la categoría del diseño.')
    return this.repository.getByCategory(categoryId)
  }
}
