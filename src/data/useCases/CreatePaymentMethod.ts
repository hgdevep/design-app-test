import type { CreatePaymentMethodInput, PaymentMethod } from '@/data/entities/PaymentMethod'
import type { PaymentMethodRepository } from '@/data/repositories/PaymentMethodRepository'

export class CreatePaymentMethod {
  constructor(private readonly repository: PaymentMethodRepository) {}

  execute(input: CreatePaymentMethodInput): Promise<PaymentMethod> {
    return this.repository.create(input)
  }
}
