import { createRoot } from 'react-dom/client'
import { BasicEditor } from '../../src/ui/pages/BasicEditor/BasicEditor'
import type { BusinessProfile } from '../../src/data/entities/BusinessProfile'
import type { Design } from '../../src/data/entities/Design'
import type { TemplateDocument } from '../../src/data/entities/DesignTemplate'
import { publicDesignUrl } from '../../src/helpers/designQrCode'
import '../../src/index.css'
import QRCode from 'qrcode'

const doc: TemplateDocument = { version: 1, width: 400, height: 600, background: '#FFFFFF', layers: [] }
const business = {
  id: 'business', slug: 'crispapas', name: 'Cris-papas', resources: [], availableFonts: [],
  visualIdentity: { colors: [], logoUrl: null, typography: { titleFontId: null, subtitleFontId: null, bodyFontId: null } },
} as unknown as BusinessProfile
const design = {
  id: 'design', businessId: business.id, businessSlug: business.slug, publicCode: 'menu01', name: 'Menú',
  categoryId: 'menus', modality: 'DIGITAL', status: 'ACTIVE', hasInventory: false, document: doc,
  previewDocument: null, documentMiniatures: {}, inventoryProductIds: [],
} as Design & { document: TemplateDocument }
const events: string[] = []
let copied = ''
let qrUrl = ''
Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => { copied = text } } })
const toDataURL = QRCode.toDataURL.bind(QRCode)
QRCode.toDataURL = ((url: string, options: QRCode.QRCodeToDataURLOptions) => {
  qrUrl = url
  return toDataURL(url, options)
}) as typeof QRCode.toDataURL
let unblock: (() => void) | undefined
let gate: Promise<void> | null = null
let fail = false
let blocked = false
const tabs: { opener: unknown; closed: boolean; url: string; location: { replace: (url: string) => void }; close: () => void }[] = []
window.open = ((_url: string, target: string) => {
  events.push(`open:${target}`)
  if (blocked) return null
  const tab = { opener: window as unknown, closed: false, url: '',
    location: { replace: (url: string) => { events.push('navigate'); tab.url = url } },
    close: () => { tab.closed = true },
  }
  tabs.push(tab)
  return tab as unknown as Window
}) as typeof window.open
createRoot(document.getElementById('fixture')!).render(<BasicEditor design={design} business={business}
  products={[]} inventoryItems={[]} onBack={() => {}} onExport={() => {}}
  onSave={async () => { events.push('save'); if (gate) await gate; if (fail) throw new Error('Guardado simulado fallido') }}
  onSaveInventory={async () => {}} onSavePaymentMethodsVisibility={async () => {}} onSaveOrderRequests={async () => {}}
  loadSettings={async () => ['EXCHANGE_RATE']} />)
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((node) => node.textContent?.trim() === text)!
const check = (value: unknown, message: string) => { if (!value) throw new Error(message) }
const until = async (predicate: () => boolean) => {
  const deadline = Date.now() + 6000
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('Timeout: ' + document.body.innerText)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
async function changeSetting() {
  if (!button('Configuración')) { button('Más').click(); await until(() => Boolean(button('Configuración'))) }
  button('Configuración').click()
  await until(() => Boolean(document.querySelector('[role=switch]')))
  document.querySelector<HTMLButtonElement>('[role=switch]')!.click()
  document.querySelector<HTMLButtonElement>('button[aria-label="Cerrar Configuración"]')!.click()
  await until(() => Boolean(button('Más')))
  button('Más').click()
  await until(() => Boolean(button('Vista previa')))
}
try {
  await until(() => Boolean(button('Más')))
  button('Más').click()
  await until(() => Boolean(button('Compartir')))
  button('Compartir').click()
  await until(() => Boolean(button('Copiar enlace')))
  button('Copiar enlace').click()
  await until(() => Boolean(copied))
  check(new URL(copied).searchParams.get('shared') === 'app', 'Copy/share must use shared=app')
  document.querySelector<HTMLButtonElement>('button[aria-label="Cerrar compartir"]')!.click()
  await until(() => !document.querySelector('#basic-share-title'))
  if (!button('QR')) { button('Más').click(); await until(() => Boolean(button('QR'))) }
  button('QR').click()
  await until(() => Boolean(qrUrl))
  check(new URL(qrUrl).searchParams.get('shared') === 'qr', 'QR payload must use shared=qr')
  document.querySelector<HTMLButtonElement>('button[aria-label="Cerrar Código QR"]')!.click()
  await until(() => !document.querySelector('#basic-qr-title'))
  await changeSetting()
  gate = new Promise<void>((resolve) => { unblock = resolve })
  button('Vista previa').click()
  check(events[0] === 'open:_blank' && tabs[0].url === '', 'Tab must open synchronously before save')
  await until(() => events.includes('save'))
  check(tabs[0].url === '', 'Public page must not load before save finishes')
  unblock!(); gate = null
  await until(() => Boolean(tabs[0].url))
  check(tabs[0].opener === null, 'Preview must disconnect opener')
  check(tabs[0].url === publicDesignUrl('menu01', 'crispapas'), 'Preview needs the configured live host and slug')
  check(!button('Más').disabled, 'Editor must stay enabled after preview')
  await changeSetting()
  fail = true
  button('Vista previa').click()
  await until(() => tabs.length === 2 && tabs[1].closed)
  check(!tabs[1].url && !button('Más').disabled, 'Save error must close empty tab and restore editing')
  fail = false; blocked = true
  button('Vista previa').click()
  await until(() => document.body.textContent?.includes('Permite abrir pestañas emergentes') === true)
  check(!button('Más').disabled, 'Popup blocking must not leave editor locked')
  document.getElementById('result')!.textContent = 'PASS: copiar/compartir shared=app, QR shared=qr, _blank, guardado previo, edición posterior y errores.'
  document.documentElement.dataset.result = 'passed'
} catch (cause) {
  document.getElementById('result')!.textContent = String(cause)
  document.documentElement.dataset.result = 'failed'
  console.error(cause)
}
