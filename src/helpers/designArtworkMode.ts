import type { Design } from '../data/entities/Design.ts'

/** A physical face never receives the responsive menu's automatic enlargement. */
export function usesReferenceArtwork(design: Pick<Design, 'modality' | 'previewDocument' | 'publishedTemplateExportConfiguration'>) {
  const print = (design.publishedTemplateExportConfiguration ?? design.previewDocument?.configuration?.exportConfiguration)?.print
  return design.modality === 'PHYSICAL' || Boolean(print?.tableTent || print?.flatArtwork)
}
