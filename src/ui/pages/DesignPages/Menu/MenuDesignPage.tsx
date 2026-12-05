import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import type { PaymentMethod } from '@/data/entities/PaymentMethod'
import { DesignCanvasPage } from '../DesignCanvasPage'

export function MenuDesignPage({ design, products, paymentMethods, businessName, primaryColor, secondaryColor, onBack }: { design: Design; products: Item[]; paymentMethods: PaymentMethod[]; businessName: string; primaryColor: string; secondaryColor: string; onBack: () => void }) {
  return <DesignCanvasPage design={design} products={products} paymentMethods={paymentMethods} businessName={businessName} primaryColor={primaryColor} secondaryColor={secondaryColor} onBack={onBack} />
}
