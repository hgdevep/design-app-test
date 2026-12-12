import type { RequestOrderInput } from '@/data/entities/Order'
import type { OrderRepository } from '@/data/repositories/OrderRepository'
import { validateCustomerIdentification } from '../../helpers/orders.ts'

export class ManageOrders {
  constructor(private readonly repository: OrderRepository) {}

  customerExists(publicCode: string, identification: string) {
    return this.repository.customerExists(publicCode, validateCustomerIdentification(identification))
  }

  lookupCustomer(publicCode: string, identification: string) {
    return this.repository.lookupCustomer(publicCode, validateCustomerIdentification(identification))
  }

  request(input: RequestOrderInput) {
    const identification = validateCustomerIdentification(input.identification)
    const customerName = input.customerName?.trim()
    if (customerName !== undefined && (customerName.length < 3 || customerName.length > 160)) {
      throw new Error('Ingresa tu nombre y apellido en un solo campo (3 a 160 caracteres).')
    }
    if (!input.requestId || !input.items.length || input.items.length > 100
      || new Set(input.items.map((item) => item.itemId)).size !== input.items.length
      || input.items.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 999)) {
      throw new Error('Selecciona productos o servicios con cantidades válidas.')
    }
    return this.repository.request({ ...input, identification, customerName })
  }

  getCustomerOrders(publicCode: string, identification: string) {
    return this.repository.getCustomerOrders(publicCode, validateCustomerIdentification(identification))
  }

  getPage(businessId: string, page = 0, pageSize = 20) {
    if (!businessId || !Number.isInteger(page) || page < 0 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
      throw new Error('No se pudo consultar la página de pedidos.')
    }
    return this.repository.getPage(businessId, page, pageSize)
  }

  getById(businessId: string, orderId: string) {
    return this.repository.getById(businessId, orderId)
  }
}
