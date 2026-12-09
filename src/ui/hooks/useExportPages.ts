import { useMemo } from 'react'
import type { Design } from '@/data/entities/Design'
import type { DesignExportConfiguration } from '@/data/entities/DesignExport'
import type { Item } from '@/data/entities/Item'
import type { PublicDesignBranding } from '@/data/repositories/DesignRepository'
import { buildExportPages, type ExportPage } from '@/helpers/designExportDocument'

export function useExportPages(design: Design, products: Item[], configuration: DesignExportConfiguration | null, branding: PublicDesignBranding, enabled: boolean) {
  return useMemo((): { pages: ExportPage[]; error: string | null } => {
    if (!enabled || !configuration) return { pages: [], error: null }
    try { return { pages: buildExportPages(design, products, configuration, branding.fonts, branding.typography, branding), error: null } }
    catch (error) { return { pages: [], error: error instanceof Error ? error.message : 'No se pudo componer la exportación.' } }
  }, [design, products, configuration, branding, enabled])
}
