import type { CreatePaymentMethodInput, PaymentMethod } from '@/data/entities/PaymentMethod'
import type { PaymentMethodRepository } from '@/data/repositories/PaymentMethodRepository'

export class UpdatePaymentMethod {
  constructor(private readonly repository: PaymentMethodRepository) {}

  execute(businessId: string, paymentMethodId: string, input: Omit<CreatePaymentMethodInput, 'businessId'>): Promise<PaymentMethod> {
    return this.repository.update(businessId, paymentMethodId, input)
  }
}
