import type { PaymentMethodRepository } from '@/data/repositories/PaymentMethodRepository'

export class DeletePaymentMethod {
  constructor(private readonly repository: PaymentMethodRepository) {}

  execute(businessId: string, paymentMethodId: string): Promise<void> {
    return this.repository.delete(businessId, paymentMethodId)
  }
}
