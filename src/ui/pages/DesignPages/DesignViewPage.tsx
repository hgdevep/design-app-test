import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'
import type { PaymentMethod } from '@/data/entities/PaymentMethod'
import type { BusinessFont, BusinessTypography } from '@/data/entities/BusinessFont'
import { BannersDesignPage } from './Banners/BannersDesignPage'
import { FlyersDesignPage } from './Flyers/FlyersDesignPage'
import { MenuDesignPage } from './Menu/MenuDesignPage'
import { PresentationsDesignPage } from './Presentations/PresentationsDesignPage'
import { GenericDesignPage } from './Shared/GenericDesignPage'
import { DesignCanvasPage } from './DesignCanvasPage'

export function CategoryDesignViewPage(props: { design: Design; products: Item[]; paymentMethods: PaymentMethod[]; businessName: string; logoUrl?: string | null; primaryColor: string; secondaryColor: string; fonts: BusinessFont[]; typography: BusinessTypography; colors: string[]; onBack: () => void }) {
  if (props.design.document || props.design.previewDocument) return <DesignCanvasPage {...props} />
  switch (props.design.categorySlug) {
    case 'menus':
      return <MenuDesignPage {...props} />
    case 'flyers':
      return <FlyersDesignPage {...props} />
    case 'presentaciones':
      return <PresentationsDesignPage {...props} />
    case 'banners':
      return <BannersDesignPage {...props} />
    default:
      return <GenericDesignPage {...props} />
  }
}
