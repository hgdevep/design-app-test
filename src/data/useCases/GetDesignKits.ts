import type { DesignKit } from '@/data/entities/DesignKit'
import type { DesignKitRepository } from '@/data/repositories/DesignKitRepository'

export class GetDesignKits {
  constructor(private readonly repository: DesignKitRepository) {}

  execute(businessId: string): Promise<DesignKit[]> {
    return this.repository.getAll(businessId)
  }
}
