import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import type { PublicDesignBranding } from '@/data/repositories/DesignRepository'
import { buildDesignDocument } from '@/helpers/designDocument'
import type { PaymentMethod } from '@/data/entities/PaymentMethod'
import { PaymentMethodsSheet } from '@/ui/pages/DesignPages/DesignCanvasPage'
import { contrastTextColor } from '@/helpers/imageTone'
import { useState } from 'react'

export function PublicDesignPage({ design, products, branding, paymentMethods, onPaymentMethods }: { design: Design; products: Item[]; branding: PublicDesignBranding; paymentMethods: PaymentMethod[]; onPaymentMethods: () => void }) {
  const [showPaymentMethods, setShowPaymentMethods] = useState(false)
  const primaryColor = branding.colors[0] ?? '#A3F52B'
  const secondaryColor = branding.colors[1] ?? '#111111'

  return (
    <main className="min-h-screen bg-white">
      <iframe
        title={design.name}
        srcDoc={buildDesignDocument(design, { products, fonts: branding.fonts, typography: branding.typography, colors: branding.colors, businessName: branding.businessName, logoUrl: branding.logoUrl, useBusinessBranding: true, mobileTypography: true, hideScroll: true, includePaymentSpace: paymentMethods.length > 0 })}
        sandbox=""
        className="block min-h-screen w-full border-0"
      />
      {paymentMethods.length > 0 && <button type="button" onClick={() => { onPaymentMethods(); setShowPaymentMethods(true) }} className="fixed inset-x-0 bottom-0 z-20 flex min-h-14 w-full items-center justify-center px-5 py-3 text-sm font-bold" style={{ backgroundColor: primaryColor, color: contrastTextColor(primaryColor), boxShadow: `0 -4px 16px ${secondaryColor}33`, paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>Métodos de pago</button>}
      {showPaymentMethods && <PaymentMethodsSheet methods={paymentMethods} businessName={branding.businessName} onClose={() => setShowPaymentMethods(false)} />}
    </main>
  )
}
