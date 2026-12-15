import type { ExportPage } from './designExportDocument.ts'
import { ExportFontResources } from './browserExportFonts.ts'
import { withExportDocument } from './browserExportResources.ts'
import { prepareFlatPrintLayout } from './flatPrintLayout.ts'

export async function prepareFlatPrintPreview(page: ExportPage, signal: AbortSignal): Promise<string> {
  const fonts = new ExportFontResources(signal)
  try {
    await fonts.prepare([page])
    return await withExportDocument(page.html, { width: page.width * 96 / 25.4, height: page.height * 96 / 25.4 }, async (doc) => {
      await prepareFlatPrintLayout(doc, fonts.embed(doc), signal)
      signal.throwIfAborted()
      return `<!doctype html>${doc.documentElement.outerHTML}`
    }, { skipFontLoading: true, signal })
  } finally { fonts.dispose() }
}
