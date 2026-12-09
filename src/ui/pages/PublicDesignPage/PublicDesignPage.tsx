import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import type { PublicDesignBranding } from '@/data/repositories/DesignRepository'
import { buildDesignDocument, buildGoogleFontStylesheetUrl } from '@/helpers/designDocument'
import type { PaymentMethod } from '@/data/entities/PaymentMethod'
import { PaymentMethodsSheet } from '@/ui/pages/DesignPages/DesignCanvasPage'
import { contrastTextColor } from '@/helpers/imageTone'
import { parseTemplateBrandOverrides } from '@/helpers/templateDocument'
import { useState } from 'react'

export function PublicDesignPage({ design, products, branding, paymentMethods, onPaymentMethods }: { design: Design; products: Item[]; branding: PublicDesignBranding; paymentMethods: PaymentMethod[]; onPaymentMethods: () => void }) {
  const [showPaymentMethods, setShowPaymentMethods] = useState(false)
  const overrides = design.document?.brandOverrides ? parseTemplateBrandOverrides(design.document.brandOverrides) : null
  const palette = overrides?.colors?.length === 4 ? overrides.colors.slice(1) : overrides?.colors
  const primaryColor = palette?.[0] ?? branding.colors[0] ?? '#A3F52B'
  const secondaryColor = palette?.[1] ?? branding.colors[1] ?? '#111111'
  const titleFontId = overrides?.typography?.title ?? branding.typography.titleFontId
  const titleFont = branding.fonts.find((font) => font.id === titleFontId)
  const fontsUrl = buildGoogleFontStylesheetUrl(branding.fonts)

  return (
    <main className="min-h-screen bg-white">
      {fontsUrl && <link rel="stylesheet" href={fontsUrl} />}
      <iframe
        title={design.name}
        srcDoc={buildDesignDocument(design, { products, fonts: branding.fonts, typography: branding.typography, colors: branding.colors, businessName: branding.businessName, logoUrl: branding.logoUrl, useBusinessBranding: true, mobileTypography: true, fitInventoryToContainer: true, hideScroll: true, includePaymentSpace: design.showPaymentMethods === true && paymentMethods.length > 0 })}
        sandbox=""
        className="block min-h-screen w-full border-0"
      />
      {design.showPaymentMethods === true && paymentMethods.length > 0 && <button type="button" onClick={() => { onPaymentMethods(); setShowPaymentMethods(true) }} className="fixed inset-x-0 z-20 flex min-h-14 w-full items-center justify-center px-5 py-3 text-sm font-bold" style={{ bottom: 0, backgroundColor: primaryColor, color: contrastTextColor(primaryColor), boxShadow: `0 -4px 16px ${secondaryColor}33`, paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))', fontFamily: titleFont?.cssFamily, fontWeight: 700 }}>Métodos de pago</button>}
      {showPaymentMethods && <PaymentMethodsSheet methods={paymentMethods} businessName={branding.businessName} onClose={() => setShowPaymentMethods(false)} />}
    </main>
  )
}
