export type PaymentMethodType = 'PAGO_MOVIL' | 'TRANSFERENCIA'
export type IdentificationType = 'CEDULA' | 'RIF'

export interface Bank {
  id: string
  name: string
  sudebanCode: string
}

export interface PaymentMethod {
  id: string
  businessId: string
  type: PaymentMethodType
  bank: Bank
  identificationType: IdentificationType
  identification: string
  phone: string | null
  beneficiary: string | null
  accountNumber: string | null
  registeredAt: string
}

export interface CreatePaymentMethodInput {
  businessId: string
  type: PaymentMethodType
  bankId: string
  identificationType: IdentificationType
  identification: string
  phone: string | null
  beneficiary: string | null
  accountNumber: string | null
}
