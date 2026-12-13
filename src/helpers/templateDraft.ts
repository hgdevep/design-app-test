import type { DesignTemplate, DesignTemplateInput, TemplateData, TemplateValue } from '../data/entities/DesignTemplate.ts'
import { collectTemplateImageBindings, isRecord, parseTemplateDocument, safeImageSource, templateValue } from './templateDocument.ts'

const isLocalImage = (value: string) => /^data:image\//i.test(value)

function mapStrings(value: unknown, map: (text: string) => string): unknown {
  if (typeof value === 'string') return map(value)
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, map))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, mapStrings(item, map)]))
  return value
}

/** Keep the previous persisted URL until its local replacement is published. */
export function createTemplateDraft(input: DesignTemplateInput, baseline?: Pick<DesignTemplateInput, 'document' | 'sampleData'>): DesignTemplateInput {
  const withoutImages = (value: unknown, previous: unknown): unknown => {
    if (typeof value === 'string') return isLocalImage(value)
      ? previous === null ? null : typeof previous === 'string' && !isLocalImage(previous) ? previous : ''
      : value
    if (Array.isArray(value)) {
      return value.map((item, index) => {
        const id = item && typeof item === 'object' && 'id' in item ? item.id : undefined
        const before = Array.isArray(previous)
          ? typeof id === 'string' ? previous.find((entry) => entry && typeof entry === 'object' && entry.id === id) : previous[index]
          : undefined
        return withoutImages(item, before)
      })
    }
    if (value && typeof value === 'object') {
      const before = previous && typeof previous === 'object' ? previous as Record<string, unknown> : {}
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutImages(item, before[key])]))
    }
    return value
  }
  return {
    ...input,
    document: withoutImages(input.document, baseline?.document) as DesignTemplateInput['document'],
    sampleData: withoutImages(input.sampleData, baseline?.sampleData) as DesignTemplateInput['sampleData'],
  }
}

/** Recover published preview assets, not the published geometry or dummy inventory. */
export function restorePublishedTemplateAssets(template: DesignTemplate): DesignTemplate {
  const preview = template.previewDocument
  if (!preview) return template
  const draft = createTemplateDraft(template, { document: preview.templateDocument, sampleData: preview.sampleData })
  let paths: string[]
  try { paths = collectTemplateImageBindings(parseTemplateDocument(draft.document)) }
  catch { return { ...template, ...draft } } // Invalid documents remain individually inspectable in the catalog.
  let data = draft.sampleData
  const remoteImage = (value: TemplateValue | undefined) => typeof value === 'string'
    && !isLocalImage(value) ? safeImageSource(value) : undefined
  for (const path of paths) {
    const current = templateValue(data, path)
    // null is an explicit removal; legacy empty strings/missing slots need recovery.
    if (current === null || (current !== undefined && (typeof current !== 'string' || current.trim()))) continue
    const logo = /^brand\.logo(?:Url)?$/.test(path)
    const alias = path === 'brand.logo' ? 'brand.logoUrl' : 'brand.logo'
    const saved = (logo ? remoteImage(templateValue(data, alias)) : undefined)
      ?? remoteImage(templateValue(preview.sampleData, path))
      ?? (logo ? remoteImage(templateValue(preview.sampleData, alias)) : undefined)
    if (!saved) continue
    if (Object.hasOwn(data, path)) data = { ...data, [path]: saved }
    else {
      const next = { ...data }
      let branch: TemplateData = next
      const parts = path.split('.')
      for (const part of parts.slice(0, -1)) {
        branch[part] = isRecord(branch[part]) ? { ...branch[part] } : {}
        branch = branch[part] as TemplateData
      }
      branch[parts.at(-1)!] = saved
      data = next
    }
  }
  return { ...template, ...draft, sampleData: data }
}

export function hasLocalTemplateImages(input: Pick<DesignTemplateInput, 'document' | 'sampleData'> | null): boolean {
  const visit = (value: unknown): boolean => {
    if (typeof value === 'string') return isLocalImage(value)
    if (Array.isArray(value)) return value.some(visit)
    return Boolean(value && typeof value === 'object' && Object.values(value).some(visit))
  }
  return Boolean(input && (visit(input.document) || visit(input.sampleData)))
}

/** Match the exact uploaded bytes, not paths that may have been edited in flight. */
export function publishedTemplateImages(source: DesignTemplateInput, published: DesignTemplateInput): ReadonlyMap<string, string> {
  const images = new Map<string, string>()
  const visit = (before: unknown, after: unknown) => {
    if (typeof before === 'string' && isLocalImage(before) && typeof after === 'string' && /^https?:\/\//i.test(after)) {
      images.set(before, after)
    } else if (Array.isArray(before) && Array.isArray(after)) {
      before.forEach((item, index) => visit(item, after[index]))
    } else if (before && after && typeof before === 'object' && typeof after === 'object') {
      for (const [key, value] of Object.entries(before)) visit(value, (after as Record<string, unknown>)[key])
    }
  }
  visit(source.document, published.document)
  visit(source.sampleData, published.sampleData)
  return images
}

/** Preserve edits made during publication and any newer, unpublished image. */
export function promoteTemplateImages<T>(value: T, images: ReadonlyMap<string, string>): T {
  return mapStrings(value, (text) => images.get(text) ?? text) as T
}
