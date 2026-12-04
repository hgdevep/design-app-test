import type { DesignKit } from '@/data/entities/DesignKit'

type KitDesignCategoryRow = {
  nombre: string
}

type KitDesignRow = {
  nombre: string
  modalidad: DesignKit['items'][number]['modality']
  categoria: KitDesignCategoryRow | KitDesignCategoryRow[] | null
}

export type DesignKitItemSupabaseRow = {
  id: string
  disenoId: string
  orden: number
  cantidad: number
  obligatorio: boolean
  diseno: KitDesignRow | KitDesignRow[] | null
}

export type DesignKitSupabaseRow = {
  id: string
  negocioId: string
  nombre: string
  descripcion: string | null
  estado: DesignKit['status']
  fechaCreacion: string
  fechaActualizacion: string
  elementos: DesignKitItemSupabaseRow[] | null
}

function one<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? value[0] ?? null : value
}

export class DesignKitMapper {
  static toEntity(row: DesignKitSupabaseRow): DesignKit {
    return {
      id: row.id,
      businessId: row.negocioId,
      name: row.nombre,
      description: row.descripcion ?? '',
      status: row.estado,
      createdAt: row.fechaCreacion,
      updatedAt: row.fechaActualizacion,
      items: (row.elementos ?? [])
        .map((item) => {
          const design = one(item.diseno)
          return {
            id: item.id,
            designId: item.disenoId,
            designName: design?.nombre ?? 'Diseño',
            categoryName: one(design?.categoria ?? null)?.nombre ?? 'Sin categoría',
            modality: design?.modalidad ?? 'DIGITAL',
            quantity: item.cantidad,
            required: item.obligatorio,
            order: item.orden,
          }
        })
        .sort((left, right) => left.order - right.order),
    }
  }
}
