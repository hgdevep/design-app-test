import type { DesignCategorySetting } from '../../entities/DesignCategorySetting.ts'

export interface DesignCategorySettingRow {
  configuracion: string
}

export class DesignCategorySettingMapper {
  static toEntity(row: DesignCategorySettingRow): DesignCategorySetting {
    if (row.configuracion === 'PAYMENT_METHODS' || row.configuracion === 'ORDER_REQUESTS' || row.configuracion === 'EXCHANGE_RATE') return row.configuracion
    throw new Error('La categoría contiene una configuración no compatible.')
  }
}
