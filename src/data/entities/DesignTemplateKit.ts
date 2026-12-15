export interface DesignTemplateKitInput {
  name: string
  description: string
  templateIds: string[]
  /** Source template -> initial digital target template, editable by the business. */
  qrTargets?: Record<string, string>
}

/** A reusable group of templates, not a kit of business-owned designs. */
export interface DesignTemplateKit extends DesignTemplateKitInput {
  id: string
  createdAt: string
  updatedAt: string
}
