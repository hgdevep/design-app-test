import type { DesignTemplateKit, DesignTemplateKitInput } from '../../entities/DesignTemplateKit.ts'

export interface DesignTemplateKitRow {
  id: string
  nombre: string
  descripcion: string
  fechaCreacion: string
  fechaActualizacion: string
  elementos: { disenoPlantillaId: string; orden: number; qrDestinoPlantillaId?: string | null }[]
}

export class DesignTemplateKitMapper {
  static toEntity(row: DesignTemplateKitRow): DesignTemplateKit {
    return {
      id: row.id, name: row.nombre, description: row.descripcion,
      createdAt: row.fechaCreacion, updatedAt: row.fechaActualizacion,
      templateIds: [...row.elementos].sort((a, b) => a.orden - b.orden).map((item) => item.disenoPlantillaId),
      qrTargets: Object.fromEntries(row.elementos.filter((item) => item.qrDestinoPlantillaId).map((item) => [item.disenoPlantillaId, item.qrDestinoPlantillaId!])),
    }
  }

  static toParameters(input: DesignTemplateKitInput, id?: string) {
    return { p_id: id ?? null, p_nombre: input.name, p_descripcion: input.description, p_plantillas: input.templateIds,
      ...(input.qrTargets ? { p_qr_destinos: input.qrTargets } : {}) }
  }
}
