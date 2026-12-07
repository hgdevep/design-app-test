import type { Design } from '@/data/entities/Design'
import type { BusinessFont, BusinessFontVariant, BusinessTypography } from '@/data/entities/BusinessFont'
import type { Item } from '@/data/entities/Item'
import { contrastTextColor } from '@/helpers/imageTone'

type DesignDocumentOptions = {
  products?: Item[]
  hideScroll?: boolean
  includePaymentSpace?: boolean
  fonts?: BusinessFont[]
  typography?: BusinessTypography
  colors?: string[]
}

export function buildDesignDocument(design: Design, { products = [], hideScroll = false, includePaymentSpace = false, fonts = [], typography, colors = [] }: DesignDocumentOptions = {}): string {
  const colorValues = colors.length > 0 ? colors : ['#A3F52B', '#111111', '#FFFFFF']
  const html = replaceDesignVariables((design.htmlContent ?? '').replaceAll('{{products}}', renderProducts(products)), colorValues)
  const scrollCss = hideScroll ? 'html,body{scrollbar-width:none}html::-webkit-scrollbar,body::-webkit-scrollbar{display:none}' : ''
  const paymentSpaceCss = includePaymentSpace ? 'body{padding-bottom:88px}' : ''
  const fontLinks = renderGoogleFontLinks(fonts)
  const fontCss = renderFontCss(fonts, typography)
  const contrastCss = colorValues.map((color, index) => `--design-on-color${index}:${contrastTextColor(color)};`).join('')

  const css = replaceDesignVariables(design.cssContent ?? '', colorValues)
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">${fontLinks}<style>:root{${contrastCss}}${css}${scrollCss}${paymentSpaceCss}</style>${fontCss ? `<style id="design-fonts">${fontCss}</style>` : ''}</head><body>${html}</body></html>`
}

function replaceDesignVariables(content: string, colors: string[]): string {
  return content.replace(/\{\{color(\d+)\}\}/gi, (_, index: string) => colors[Number(index)] ?? colors[0] ?? '#000000')
}

function renderGoogleFontLinks(fonts: BusinessFont[]): string {
  const stylesheetUrl = buildGoogleFontStylesheetUrl(fonts)
  if (!stylesheetUrl) return ''

  return `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${stylesheetUrl}">`
}

export function buildGoogleFontStylesheetUrl(fonts: BusinessFont[]): string | null {
  const googleFonts = fonts.filter((font) => font.provider === 'GOOGLE')
  if (googleFonts.length === 0) return null

  const params = new URLSearchParams()
  for (const font of googleFonts) {
    const variants = font.variants.length > 0 ? font.variants : [{ weight: 400, style: 'normal' } as BusinessFontVariant]
    const hasItalic = variants.some((variant) => variant.style === 'italic')
    const axisValues = variants
      .map((variant) => `${variant.style === 'italic' ? 1 : 0},${variant.weight}`)
      .sort()
      .filter((value, index, values) => values.indexOf(value) === index)

    const axis = hasItalic ? `ital,wght@${axisValues.join(';')}` : `wght@${axisValues.map((value) => value.split(',')[1]).join(';')}`
    params.append('family', `${font.providerKey}:${axis}`)
  }
  params.set('display', 'swap')

  return `https://fonts.googleapis.com/css2?${params.toString()}`
}

function renderFontCss(fonts: BusinessFont[], typography?: BusinessTypography): string {
  if (fonts.length === 0 || !typography) return ''

  const displayFont = fonts.find((font) => font.id === typography.titleFontId) ?? fonts[0]
  const subtitleFont = fonts.find((font) => font.id === typography.subtitleFontId) ?? displayFont
  const bodyFont = fonts.find((font) => font.id === typography.bodyFontId) ?? displayFont
  const displayFamily = quoteCssFamily(displayFont.cssFamily)
  const bodyFamily = quoteCssFamily(bodyFont.cssFamily)

  const subtitleFamily = quoteCssFamily(subtitleFont.cssFamily)
  return `:root{--design-font-title:${displayFamily};--design-font-subtitle:${subtitleFamily};--design-font-text:${bodyFamily}}body{font-family:var(--design-font-text),sans-serif}h1{font-family:var(--design-font-title),sans-serif}h2,h3,h4,h5,h6{font-family:var(--design-font-subtitle),sans-serif}`
}

function quoteCssFamily(family: string): string {
  return `'${family.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`
}

function renderProducts(products: Item[]): string {
  if (products.length === 0) return '<div class="product"><div class="product-info"><h3>Sin productos publicados</h3><p>Los productos del negocio aparecerán aquí.</p></div></div>'
  return products.map((product) => {
    const description = product.characteristics.map((characteristic) => characteristic.text).join(', ')
    return `<article class="product"><div class="product-info"><h3>${escapeHtml(product.name)}</h3><p>${escapeHtml(description || product.categoria)}</p></div><strong>${formatPrice(product.price, product.currency)}</strong></article>`
  }).join('')
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character)
}

function formatPrice(price: number, currency: string): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(price)
}
