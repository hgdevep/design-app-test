import type { DesignModality, DesignStatus } from '@/data/entities/Design'

export interface DesignKitItem {
  id: string
  designId: string
  designName: string
  categoryName: string
  modality: DesignModality
  quantity: number
  required: boolean
  order: number
}

export interface DesignKit {
  id: string
  businessId: string
  name: string
  description: string
  status: DesignStatus
  createdAt: string
  updatedAt: string
  items: DesignKitItem[]
}
