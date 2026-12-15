import type { CreatePaymentMethodInput, PaymentMethod } from '@/data/entities/PaymentMethod'
import type { PaymentMethodRepository } from '@/data/repositories/PaymentMethodRepository'
import { normalizePaymentMethodInput } from '../../helpers/paymentMethods.ts'

export class UpdatePaymentMethod {
  constructor(private readonly repository: PaymentMethodRepository) {}

  execute(businessId: string, paymentMethodId: string, input: Omit<CreatePaymentMethodInput, 'businessId'>): Promise<PaymentMethod> {
    return this.repository.update(businessId, paymentMethodId, normalizePaymentMethodInput(input))
  }
}
