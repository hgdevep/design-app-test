import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import type { PaymentMethod } from '@/data/entities/PaymentMethod'
import type { BusinessFont, BusinessTypography } from '@/data/entities/BusinessFont'
import { DesignCanvasPage } from '../DesignCanvasPage'

export function MenuDesignPage({ design, products, paymentMethods, businessName, primaryColor, secondaryColor, fonts, typography, colors, onBack }: { design: Design; products: Item[]; paymentMethods: PaymentMethod[]; businessName: string; primaryColor: string; secondaryColor: string; fonts: BusinessFont[]; typography: BusinessTypography; colors: string[]; onBack: () => void }) {
  return <DesignCanvasPage design={design} products={products} paymentMethods={paymentMethods} businessName={businessName} primaryColor={primaryColor} secondaryColor={secondaryColor} fonts={fonts} typography={typography} colors={colors} onBack={onBack} />
}
