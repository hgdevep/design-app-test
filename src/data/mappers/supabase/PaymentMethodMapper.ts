import type { Bank, PaymentMethod } from '@/data/entities/PaymentMethod'

export type BankSupabaseRow = {
  id: string
  codigoSudeban: string
  nombre: string
}

export type PaymentMethodSupabaseRow = {
  id: string
  negocioId: string
  tipo: 'PAGO_MOVIL' | 'TRANSFERENCIA'
  bancoId: string
  tipoIdentificacion: 'CEDULA' | 'RIF'
  identificacion: string
  telefono: string | null
  beneficiario: string | null
  numeroCuenta: string | null
  fechaRegistro: string
}

export class PaymentMethodMapper {
  static bankToEntity(row: BankSupabaseRow): Bank {
    return {
      id: row.id,
      name: row.nombre,
      sudebanCode: row.codigoSudeban,
    }
  }

  static toEntity(row: PaymentMethodSupabaseRow, bank: BankSupabaseRow): PaymentMethod {
    return {
      id: row.id,
      businessId: row.negocioId,
      type: row.tipo,
      bank: PaymentMethodMapper.bankToEntity(bank),
      identificationType: row.tipoIdentificacion,
      identification: row.identificacion,
      phone: row.telefono,
      beneficiary: row.beneficiario,
      accountNumber: row.numeroCuenta,
      registeredAt: row.fechaRegistro,
    }
  }
}
