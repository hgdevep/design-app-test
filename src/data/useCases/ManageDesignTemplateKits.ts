import type { DesignTemplateKitInput } from '../entities/DesignTemplateKit.ts'
import type { DesignTemplateKitRepository } from '../repositories/DesignTemplateKitRepository.ts'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class ManageDesignTemplateKits {
  constructor(private readonly repository: DesignTemplateKitRepository) {}

  getAll() { return this.repository.getAll() }
  getAvailable() {
    if (!this.repository.getAvailable) throw new Error('El catálogo de kits disponibles no está configurado.')
    return this.repository.getAvailable()
  }

  async save(input: DesignTemplateKitInput, id?: string) {
    const name = input.name.trim()
    const description = input.description.trim()
    if (!name || name.length > 180) throw new Error('Escribe un nombre para el kit de hasta 180 caracteres.')
    if (description.length > 2000) throw new Error('La descripción admite hasta 2000 caracteres.')
    if (input.templateIds.length < 2 || input.templateIds.length > 100) {
      throw new Error('Selecciona entre 2 y 100 plantillas para el kit.')
    }
    if (input.templateIds.some((value) => !uuid.test(value)) || (id !== undefined && !uuid.test(id))) {
      throw new Error('El kit o una de sus plantillas no tiene un identificador válido.')
    }
    const templateIds = input.templateIds.map((value) => value.toLowerCase())
    if (new Set(templateIds).size !== templateIds.length) throw new Error('No puedes repetir una plantilla dentro del kit.')
    const qrTargets: Record<string, string> = {}
    for (const [source, target] of Object.entries(input.qrTargets ?? {})) {
      if (!uuid.test(source) || !uuid.test(target) || source.toLowerCase() === target.toLowerCase()
        || !templateIds.includes(source.toLowerCase()) || !templateIds.includes(target.toLowerCase())) {
        throw new Error('El QR debe apuntar a otro elemento del mismo kit.')
      }
      qrTargets[source.toLowerCase()] = target.toLowerCase()
    }
    return this.repository.save({ name, description, templateIds, ...(input.qrTargets ? { qrTargets } : {}) }, id)
  }
}
