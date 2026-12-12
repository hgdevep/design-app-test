import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { CreatePaymentMethodInput, PaymentMethod } from '../../src/data/entities/PaymentMethod'
import { pointOfSaleInput } from '../../src/helpers/paymentMethods'
import { PaymentMethodsPage } from '../../src/ui/pages/BusinessProfilePage/PaymentMethodsPage'
import { PaymentMethodDetailPage } from '../../src/ui/pages/BusinessProfilePage/PaymentMethodDetailPage'
import { PaymentMethodsSheet } from '../../src/ui/pages/DesignPages/DesignCanvasPage'
import '../../src/index.css'

const saved: Omit<CreatePaymentMethodInput, 'businessId'>[] = []
export function Fixture() {
  const [methods, setMethods] = useState<PaymentMethod[]>([])
  const [detail, setDetail] = useState(false)
  const [showPublic, setShowPublic] = useState(false)
  return <>
    <button type="button" id="show-public" onClick={() => setShowPublic(true)}>Ver pagos del cliente</button>
    {detail && methods[0]
      ? <PaymentMethodDetailPage method={methods[0]} onBack={() => setDetail(false)} onEdit={() => { throw new Error('POS has nothing to edit') }}
        onDelete={async () => { setMethods([]); setDetail(false) }} />
      : <PaymentMethodsPage banks={[]} methods={methods} onBack={() => {}} onOpenPaymentMethod={() => setDetail(true)}
        onCreate={async (input) => {
          saved.push(input)
          const created: PaymentMethod = { id: 'pos', businessId: 'business', type: 'PUNTO_VENTA', bank: null, identificationType: null,
            identification: null, phone: null, beneficiary: null, accountNumber: null, registeredAt: 'today' }
          setMethods([created])
          return created
        }} />}
    {showPublic && <PaymentMethodsSheet methods={methods} businessName="Negocio local" onClose={() => setShowPublic(false)} />}
  </>
}
createRoot(document.getElementById('fixture')!).render(<Fixture />)
const checks: string[] = []
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
async function until(predicate: () => boolean) {
  const end = Date.now() + 5000
  while (!predicate()) { if (Date.now() > end) throw new Error('Timeout'); await frame() }
  await frame()
}
function check(value: unknown, label: string) {
  if (!value) throw new Error(label)
  checks.push(label)
}
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.trim() === text || node.querySelector('strong')?.textContent === text)!
async function run() {
  await until(() => Boolean(button('Agregar método de pago')))
  check(!button('Agregar método de pago').disabled, 'Se puede agregar punto de venta aunque no haya bancos')
  button('Agregar método de pago').click()
  await until(() => Boolean(document.querySelector('button strong')))
  const card = () => [...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.querySelector('strong')?.textContent === 'Punto de venta')!
  check(Boolean(card()), 'Punto de venta aparece como tercer método')
  check(document.body.textContent?.includes('Pago móvil') && document.body.textContent?.includes('Transferencia'), 'Pago móvil y transferencia siguen disponibles en el selector')
  card().click()
  await until(() => Boolean(button('Guardar método de pago')))
  check(document.querySelectorAll('input,select').length === 0, 'Punto de venta no pide datos bancarios, identificación ni teléfono')
  check(document.body.textContent?.includes('Acércate a la caja para pagar.'), 'El alta explica el pago presencial en caja')
  check(!button('Guardar método de pago').disabled, 'Guardar está habilitado sin datos adicionales')
  button('Guardar método de pago').click()
  await until(() => Boolean(button('Agregar método de pago')))
  check(JSON.stringify(saved[0]) === JSON.stringify(pointOfSaleInput()), 'Solo se guarda disponibilidad, con campos bancarios nulos')
  check(saved.length === 1, 'El alta produce una sola escritura')
  check(Boolean(document.querySelector('article[role="button"]')), 'Punto de venta aparece en la lista de métodos guardados')
  button('Agregar método de pago').click()
  await until(() => Boolean(card()))
  check(card().disabled, 'No se puede agregar un punto de venta duplicado')
  document.querySelector<HTMLButtonElement>('[aria-label="Volver"]')!.click()
  await until(() => Boolean(button('Agregar método de pago')))
  button('Ver pagos del cliente').click()
  await until(() => Boolean(document.querySelector('[role="dialog"]')))
  const sheet = document.querySelector('[role="dialog"]')!
  check(sheet.textContent?.includes('Punto de venta'), 'La vista del cliente muestra Punto de venta')
  check(sheet.textContent?.includes('Acércate a la caja para pagar.'), 'La vista del cliente indica que puede pagar en caja')
  check(!sheet.textContent?.includes('Copiar') && !sheet.textContent?.includes('Cédula') && !sheet.textContent?.includes('Cuenta'), 'Punto de venta no muestra información bancaria ni botones Copiar')
  document.querySelector<HTMLButtonElement>('[aria-label="Cerrar"]')!.click()
  await until(() => !document.querySelector('[role="dialog"]'))
  document.querySelector<HTMLElement>('article[role="button"]')!.click()
  await until(() => Boolean(button('Eliminar método de pago')))
  check(!button('Información del método'), 'El detalle no ofrece editar datos inexistentes')
  button('Eliminar método de pago').click()
  await until(() => Boolean(document.querySelector('[role="dialog"]')))
  const confirm = document.querySelector('[role="dialog"]')!
  const deleteButton = [...confirm.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent === 'Eliminar método de pago')!
  deleteButton.click()
  await until(() => document.body.textContent?.includes('Aún no tienes métodos de pago') === true)
  check(true, 'Punto de venta se puede quitar como cualquier método de pago')
  const result = document.getElementById('results')!
  result.textContent = `${checks.length}/${checks.length} correctos\n${checks.join('\n')}`
  result.dataset.passed = 'true'
}
void run().catch((error: unknown) => {
  const result = document.getElementById('results')!
  result.textContent = `${checks.length} correctos\n${checks.join('\n')}\nERROR: ${error instanceof Error ? error.stack : String(error)}`
  result.dataset.passed = 'false'
})
