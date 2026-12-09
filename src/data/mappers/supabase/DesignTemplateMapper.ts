import type { DesignTemplate, DesignTemplateInput, PublishedTemplatePreview, TemplateCategory, TemplateData, TemplateDocument } from '@/data/entities/DesignTemplate'
import { parseTemplateExportConfiguration } from '@/helpers/templateExportConfiguration'

export interface DesignTemplateRow {
  id: string
  nombre: string
  descripcion: string | null
  categoriaId: string
  tieneInventario: boolean
  unicoProductoServicio: boolean
  modalidad: DesignTemplateInput['modality']
  tipoInventario: DesignTemplateInput['inventoryType']
  tipoElementoUnico: DesignTemplateInput['uniqueItemType']
  publicada: boolean
  documentoVistaPrevia: PublishedTemplatePreview | null
  documento: TemplateDocument
  datosPrueba: TemplateData
  revision: number
  fechaCreacion: string
  fechaActualizacion: string
  exportacion?: { configuracion: unknown } | { configuracion: unknown }[] | null
}

export class DesignTemplateMapper {
  static toEntity(row: DesignTemplateRow): DesignTemplate {
    const exportRow = Array.isArray(row.exportacion) ? row.exportacion[0] : row.exportacion
    return {
      id: row.id, name: row.nombre, description: row.descripcion ?? '',
      categoryId: row.categoriaId, hasInventory: row.tieneInventario,
      uniqueProductService: row.unicoProductoServicio, document: row.documento,
      modality: row.modalidad ?? 'DIGITAL',
      inventoryType: row.tieneInventario ? row.tipoInventario ?? 'BOTH' : null,
      uniqueItemType: row.unicoProductoServicio ? row.tipoElementoUnico ?? 'PRODUCT' : null,
      published: row.publicada ?? false, previewDocument: row.documentoVistaPrevia ?? null,
      sampleData: row.datosPrueba, revision: row.revision,
      createdAt: row.fechaCreacion, updatedAt: row.fechaActualizacion,
      exportConfiguration: exportRow ? parseTemplateExportConfiguration(exportRow.configuracion) : null,
    }
  }

  static toRow(input: DesignTemplateInput) {
    return {
      nombre: input.name.trim(), descripcion: input.description.trim(),
      categoriaId: input.categoryId, tieneInventario: input.hasInventory,
      unicoProductoServicio: input.uniqueProductService,
      modalidad: input.modality, tipoInventario: input.inventoryType, tipoElementoUnico: input.uniqueItemType,
      documento: input.document, datosPrueba: input.sampleData,
      configuracionExportacion: input.exportConfiguration,
    }
  }

  static category(row: { id: string; nombre: string; slug: string }): TemplateCategory {
    return { id: row.id, name: row.nombre, slug: row.slug }
  }
}
