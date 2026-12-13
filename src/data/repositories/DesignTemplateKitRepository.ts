import type { DesignTemplateKit, DesignTemplateKitInput } from '../entities/DesignTemplateKit.ts'

export interface DesignTemplateKitRepository {
  getAll(): Promise<DesignTemplateKit[]>
  getAvailable?(): Promise<DesignTemplateKit[]>
  save(input: DesignTemplateKitInput, id?: string): Promise<DesignTemplateKit>
}
