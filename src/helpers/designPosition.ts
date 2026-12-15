import type { TemplateDocument, TemplateLayer } from '../data/entities/DesignTemplate.ts'

export type DesignPositionLayer = { id: string; label: string; depth: number; layer: TemplateLayer }

export function hasDesignPositionOffsets(document: TemplateDocument | null | undefined): boolean {
  const moved = (layers: TemplateLayer[]): boolean => layers.some((layer) =>
    Boolean(layer.positionOffsetX || layer.positionOffsetY) || Boolean(layer.children && moved(layer.children)))
  return moved(document?.layers ?? [])
}

/** Source layers only: never expose generated inventory instances as save targets. */
export function getDesignPositionLayers(document: TemplateDocument): DesignPositionLayer[] {
  const result: DesignPositionLayer[] = []
  const visit = (layers: TemplateLayer[], depth: number, locked = false) => {
    for (const layer of layers) {
      if (locked || layer.locked || layer.visible === false || layer.id === 'background') continue
      const logo = layer.isLogo === true || /\{\{\s*brand\.logo(?:Url)?\s*\}\}/.test(layer.src ?? '')
      const inventory = depth === 0 && /(?:product|service|inventory)\./.test(layer.source ?? '')
      const kind = logo ? 'Logotipo' : inventory ? 'Inventario completo' : {
        text: 'Texto', image: 'Imagen', qrCode: 'Código QR', group: 'Grupo', list: 'Listado', repeat: 'Listado',
        rect: 'Figura', circle: 'Figura', polygon: 'Figura', line: 'Línea',
      }[layer.type]
      result.push({ id: layer.id, label: layer.name || `${kind} · ${layer.id}`, depth, layer })
      if (layer.children) visit(layer.children, depth + 1)
    }
  }
  visit(document.layers, 0)
  return result
}

/** Delta is in the rendered parent's local coordinates, not screen pixels. */
export function designPositionPatch(layer: TemplateLayer, dx: number, dy: number, horizontalScale = 1): Partial<TemplateLayer> {
  if (![dx, dy, horizontalScale].every(Number.isFinite) || horizontalScale <= 0) throw new Error('Posición no válida.')
  const round = (value: number) => Number(value.toFixed(4))
  return {
    positionOffsetX: round((layer.positionOffsetX ?? 0) + dx / horizontalScale),
    positionOffsetY: round((layer.positionOffsetY ?? 0) + dy),
  }
}
