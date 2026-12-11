import type { Bank, CreatePaymentMethodInput, PaymentMethod } from '@/data/entities/PaymentMethod'
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/data/config/supabase/SupabaseConfig'
import { PaymentMethodMapper, type BankSupabaseRow, type PaymentMethodSupabaseRow } from '@/data/mappers/supabase/PaymentMethodMapper'
import type { PaymentMethodRepository } from '@/data/repositories/PaymentMethodRepository'

function clean(value: string | null): string | null {
  const normalized = value?.trim() ?? ''
  return normalized.length > 0 ? normalized : null
}

export class SupabasePaymentMethodRepository implements PaymentMethodRepository {
  constructor(private readonly client: SupabaseClient = supabase) {}

  async getBanks(): Promise<Bank[]> {
    const { data, error } = await this.client
      .from('Bancos')
      .select('id, codigoSudeban, nombre')
      .eq('activo', true)
      .order('nombre')

    if (error) throw error
    return (data ?? []).map((row) => PaymentMethodMapper.bankToEntity(row as BankSupabaseRow))
  }

  async getByBusiness(businessId: string): Promise<PaymentMethod[]> {
    const [methodsResult, banksResult] = await Promise.all([
      this.client
        .from('MetodosPagoNegocios')
        .select('id, negocioId, tipo, bancoId, tipoIdentificacion, identificacion, telefono, beneficiario, numeroCuenta, fechaRegistro')
        .eq('negocioId', businessId)
        .order('fechaRegistro'),
      this.client.from('Bancos').select('id, codigoSudeban, nombre').eq('activo', true),
    ])

    if (methodsResult.error) throw methodsResult.error
    if (banksResult.error) throw banksResult.error

    const banks = (banksResult.data ?? []) as BankSupabaseRow[]
    return (methodsResult.data ?? [])
      .map((row) => {
        const method = row as PaymentMethodSupabaseRow
        const bank = banks.find((item) => item.id === method.bancoId)
        return bank ? PaymentMethodMapper.toEntity(method, bank) : null
      })
      .filter((method): method is PaymentMethod => method !== null)
  }

  async create(input: CreatePaymentMethodInput): Promise<PaymentMethod> {
    const payload = {
      negocioId: input.businessId,
      tipo: input.type,
      bancoId: input.bankId,
      tipoIdentificacion: input.identificationType,
      identificacion: input.identification.trim().toUpperCase(),
      telefono: input.type === 'PAGO_MOVIL' ? clean(input.phone)?.replace(/\D/g, '') ?? null : null,
      beneficiario: input.type === 'TRANSFERENCIA' ? clean(input.beneficiary) : null,
      numeroCuenta: input.type === 'TRANSFERENCIA' ? clean(input.accountNumber)?.replace(/\D/g, '') ?? null : null,
    }
    const { data, error } = await this.client
      .from('MetodosPagoNegocios')
      .insert(payload)
      .select('id, negocioId, tipo, bancoId, tipoIdentificacion, identificacion, telefono, beneficiario, numeroCuenta, fechaRegistro')
      .single()

    if (error) throw error
    const { data: bank, error: bankError } = await this.client
      .from('Bancos')
      .select('id, codigoSudeban, nombre')
      .eq('id', input.bankId)
      .single()
    if (bankError) throw bankError
    return PaymentMethodMapper.toEntity(data as PaymentMethodSupabaseRow, bank as BankSupabaseRow)
  }

  async delete(businessId: string, paymentMethodId: string): Promise<void> {
    const { error } = await this.client
      .from('MetodosPagoNegocios')
      .delete()
      .eq('negocioId', businessId)
      .eq('id', paymentMethodId)

    if (error) throw error
  }

  async update(businessId: string, paymentMethodId: string, input: Omit<CreatePaymentMethodInput, 'businessId'>): Promise<PaymentMethod> {
    const payload = {
      tipo: input.type,
      bancoId: input.bankId,
      tipoIdentificacion: input.identificationType,
      identificacion: input.identification.trim().toUpperCase(),
      telefono: input.type === 'PAGO_MOVIL' ? clean(input.phone)?.replace(/\D/g, '') ?? null : null,
      beneficiario: input.type === 'TRANSFERENCIA' ? clean(input.beneficiary) : null,
      numeroCuenta: input.type === 'TRANSFERENCIA' ? clean(input.accountNumber)?.replace(/\D/g, '') ?? null : null,
    }
    const { data, error } = await this.client
      .from('MetodosPagoNegocios')
      .update(payload)
      .eq('negocioId', businessId)
      .eq('id', paymentMethodId)
      .select('id, negocioId, tipo, bancoId, tipoIdentificacion, identificacion, telefono, beneficiario, numeroCuenta, fechaRegistro')
      .single()

    if (error) throw error
    const { data: bank, error: bankError } = await this.client
      .from('Bancos')
      .select('id, codigoSudeban, nombre')
      .eq('id', input.bankId)
      .single()
    if (bankError) throw bankError
    return PaymentMethodMapper.toEntity(data as PaymentMethodSupabaseRow, bank as BankSupabaseRow)
  }
}
