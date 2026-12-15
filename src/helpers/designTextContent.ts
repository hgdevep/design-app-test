import type { TemplateData, TemplateDocument, TemplateLayer } from '../data/entities/DesignTemplate.ts'
import { isTemplateTextPath, templateValue } from './templateDocument.ts'
import { updateDesignBranding } from './designBranding.ts'

export type EditableDesignText = { path: string; label: string; value: string; multiline: boolean }

/** One entry per text.* binding, never literals, brand fields or inventory values. */
export function getEditableDesignTexts(document: TemplateDocument, data: TemplateData = {}): EditableDesignText[] {
  const texts = new Map<string, EditableDesignText>()
  const visit = (layers: TemplateLayer[]) => {
    for (const layer of layers) {
      if (layer.type === 'text') {
        for (const match of (layer.text ?? '').matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
          const path = match[1].trim()
          if (!isTemplateTextPath(path) || texts.has(path)) continue
          const original = templateValue(data, path)
          const value = document.brandOverrides?.textValues?.[path]
            ?? (original !== null && original !== undefined && typeof original !== 'object' ? String(original) : '')
          const paragraph = /^text\.paragraph(\d+)$/.exec(path)
          const label = path === 'text.title' ? 'Título' : path === 'text.subtitle' ? 'Subtítulo'
            : paragraph ? `Párrafo ${paragraph[1]}` : layer.name || path.slice(5)
          texts.set(path, { path, label, value, multiline: Boolean(paragraph) || value.includes('\n') })
        }
      }
      if (layer.children) visit(layer.children)
    }
  }
  visit(document.layers)
  return [...texts.values()]
}

export function updateDesignTextValue(document: TemplateDocument, path: string, value: string): TemplateDocument {
  if (!getEditableDesignTexts(document).some((text) => text.path === path)) return document
  return updateDesignBranding(document, { textValues: { ...document.brandOverrides?.textValues, [path]: value } })
}
