export type DesignModality = 'PHYSICAL' | 'DIGITAL' | 'BOTH'
export type DesignStatus = 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED' | 'DELETED'

export interface DesignStats {
  totalViews: number
  uniqueVisitors: number
  totalClicks: number
  totalShares: number
  totalDownloads: number
  lastViewedAt: string | null
}

export interface Design {
  id: string
  publicCode: string
  hasInventory: boolean
  uniqueProductService: boolean
  inventoryProductIds: string[]
  businessId: string
  categoryId: string
  categoryName: string
  categorySlug: string
  name: string
  description: string
  modality: DesignModality
  status: DesignStatus
  htmlContent: string | null
  cssContent: string | null
  showPaymentMethods: boolean | null
  thumbnailUrl: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  stats: DesignStats | null
}
