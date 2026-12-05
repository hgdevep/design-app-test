import type { Bank } from '@/data/entities/PaymentMethod'
import type { PaymentMethodRepository } from '@/data/repositories/PaymentMethodRepository'

export class GetPaymentBanks {
  constructor(private readonly repository: PaymentMethodRepository) {}

  execute(): Promise<Bank[]> {
    return this.repository.getBanks()
  }
}
