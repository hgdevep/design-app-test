import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Circle, Group, Image as KonvaImage, Layer, Line, Rect, Stage, Text, Transformer } from 'react-konva'
import Konva from 'konva'
import type { TemplateData, TemplateDocument, TemplateLayer } from '@/data/entities/DesignTemplate'
import { expandTemplateLayers, resolveTemplateString, safeImageSource } from '@/helpers/templateDocument'
import { templateTextContent } from '@/helpers/templateText'
import { configureTemplateInventory } from '@/helpers/templatePublication'
import { designPositionPatch } from '@/helpers/designPosition'
import { isQrCodeUrl, qrGeometry, resolveQrBackgroundColor } from '@/helpers/designQrCode'
import type { TemplatePrintConfiguration } from '@/data/entities/TemplateExportConfiguration'
import { flatPrintGeometry, flatShapeSvg } from '@/helpers/flatPrintGeometry'

function color(value: unknown, fallback = 'transparent'): string {
  return typeof value === 'string' && CSS.supports('color', value) && !value.startsWith('var(') ? value : fallback
}

function CanvasImage({ layer }: { layer: TemplateLayer }) {
  const binding = /\{\{[^{}]+\}\}/.test(layer.src ?? '')
  const src = binding ? undefined : safeImageSource(layer.src ?? '')
  const [loaded, setLoaded] = useState<{ src: string; image: HTMLImageElement } | null>(null)
  const width = typeof layer.width === 'number' ? layer.width : 300
  const height = typeof layer.height === 'number' ? layer.height : 300
  useEffect(() => {
    if (!src) { setLoaded(null); return }
    let active = true
    const image = new window.Image()
    image.crossOrigin = 'anonymous'
    image.onload = () => { if (active) setLoaded({ src, image }) }
    image.onerror = () => { if (active) setLoaded(null) }
    image.src = src
    return () => { active = false }
  }, [src])
  const image = loaded && loaded.src === src ? loaded.image : null
  const fit = layer.fit ?? (layer.objectFit === 'fill' ? 'stretch' : layer.objectFit)
  const scale = image ? (fit === 'cover'
    ? Math.max(width / image.width, height / image.height)
    : Math.min(width / image.width, height / image.height)) : 1
  const w = image ? fit === 'stretch' ? width : image.width * scale : width
  const h = image ? fit === 'stretch' ? height : image.height * scale : height
  const tint = color(layer.tint, '')
  const painted = useMemo(() => {
    if (!image || !tint) return image
    const canvas = window.document.createElement('canvas')
    canvas.width = Math.max(1, Math.ceil(w))
    canvas.height = Math.max(1, Math.ceil(h))
    const context = canvas.getContext('2d')
    if (!context) return image
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    context.globalCompositeOperation = 'source-in'
    context.fillStyle = tint
    context.fillRect(0, 0, canvas.width, canvas.height)
    return canvas
  }, [image, tint, w, h])
  if (layer.src === '') return null
  const clipPath = layer.clipPath
  return (
    <Group clipFunc={(ctx) => {
      ctx.beginPath()
      if (clipPath?.type === 'ellipse') ctx.ellipse(clipPath.cx ?? width / 2, clipPath.cy ?? height / 2, clipPath.rx ?? width / 2, clipPath.ry ?? height / 2, 0, 0, Math.PI * 2)
      else ctx.roundRect(0, 0, width, height, layer.cornerRadius ?? 0)
      ctx.closePath()
    }}>
      <Rect width={width} height={height} fill={image ? 'transparent' : '#EDE3FF'} stroke={binding ? '#9361E8' : undefined} strokeWidth={binding ? 2 : 0} />
      {painted
        ? <KonvaImage image={painted} x={(width - w) / 2} y={(height - h) / 2} width={w} height={h} />
        : <Text x={12} y={Math.max(12, height / 2 - 16)} width={Math.max(20, width - 24)} text={layer.src?.includes('{{') ? layer.src : 'Imagen no disponible\nRevisa URL / CORS'} align="center" fontSize={Math.min(24, width / 10)} fill="#111111" />}
    </Group>
  )
}

interface EditorCanvasProps {
  document: TemplateDocument
  sampleData: TemplateData
  selectedId: string | null
  onSelect: (id: string | null) => void
  onPatch: (id: string, patch: Partial<TemplateLayer>) => void
  stageRef: React.RefObject<Konva.Stage | null>
  scale: number
  preview: boolean
  resolveMedia?: boolean
  printConfiguration?: TemplatePrintConfiguration | null
}

export function EditorCanvas({ document, sampleData, selectedId, onSelect, onPatch, stageRef, scale, preview, resolveMedia = false, printConfiguration }: EditorCanvasProps) {
  const transformerRef = useRef<Konva.Transformer>(null)
  const contentRef = useRef<Konva.Group>(null)
  const [contentHeight, setContentHeight] = useState(document.height)
  const [scrollTop, setScrollTop] = useState(0)
  const [fontRevision, setFontRevision] = useState(0)
  useEffect(() => {
    // Konva caches line widths when a Text node is created. A webfont loading
    // later does not invalidate that cache: glyphs change but alignment keeps
    // using fallback-font widths. Recreate only Text nodes after font loading.
    let active = true
    const refresh = () => { if (active) setFontRevision((revision) => revision + 1) }
    const fonts = window.document.fonts
    fonts.addEventListener('loadingdone', refresh)
    void fonts.ready.then(refresh)
    return () => {
      active = false
      fonts.removeEventListener('loadingdone', refresh)
    }
  }, [])
  const rendered = useMemo(() => expandTemplateLayers(document.layers, configureTemplateInventory(sampleData, {
    hasInventory: true, inventoryType: 'BOTH', uniqueItemType: null,
  }, document.inventoryLimits), {
    preserveLogoBindings: !preview && !resolveMedia, preserveTextBindings: !preview && !resolveMedia, preserveImageBindings: !preview && !resolveMedia,
    availableWidth: document.width,
    measureTextSize: (layer) => {
      const family = layer.fontFamily?.trim()
      const node = new Konva.Text({
        text: templateTextContent(layer),
        fontFamily: family && !family.includes('{{') ? family : 'Inter',
        fontSize: layer.fontSize ?? 32, fontStyle: layer.fontStyle ?? 'normal',
        lineHeight: layer.lineHeight ?? 1.2, letterSpacing: layer.letterSpacing ?? 0,
        width: typeof layer.width === 'number' ? layer.width : undefined,
        wrap: 'word',
      })
      const size = { width: node.getTextWidth(), height: node.height() }
      node.destroy()
      return size
    },
  }), [document.layers, document.width, document.inventoryLimits, sampleData, preview, resolveMedia, fontRevision])
  const backgroundLayer = rendered.find((layer) => layer.id === 'background' && ['rect', 'image'].includes(layer.type))
  const { sourceLayers, flowLayerIds } = useMemo(() => {
    const layersById = new Map<string, TemplateLayer>()
    const flowLayerIds = new Set<string>()
    const visit = (layers: TemplateLayer[], parentLocked = false) => {
      for (const layer of layers) {
        if (!layersById.has(layer.id)) layersById.set(layer.id, parentLocked ? { ...layer, locked: true } : layer)
        if (layer.children) {
          if (layer.layout === 'flow') layer.children.forEach((child) => flowLayerIds.add(child.id))
          visit(layer.children, parentLocked || Boolean(layer.locked))
        }
      }
    }
    visit(document.layers)
    return { sourceLayers: layersById, flowLayerIds }
  }, [document.layers])
  const selected = selectedId ? sourceLayers.get(selectedId) : undefined
  useLayoutEffect(() => {
    const measure = () => {
      const stage = stageRef.current
      const content = contentRef.current
      if (!stage || !content) return
      const bounds = content.getClientRect({ relativeTo: content.getParent() ?? stage })
      setContentHeight(printConfiguration?.flatArtwork ? document.height : Math.max(document.height, Math.ceil(bounds.y + bounds.height + 24)))
    }
    measure()
  }, [rendered, document.height, scale, stageRef, fontRevision, printConfiguration?.flatArtwork])
  useEffect(() => {
    const node = stageRef.current?.findOne((candidate: Konva.Node) => candidate.getAttr('sourceId') === selectedId || candidate.id() === selectedId)
    transformerRef.current?.nodes(node && !selected?.locked && selected?.visible !== false ? [node] : [])
    transformerRef.current?.getLayer()?.batchDraw()
  }, [selectedId, selected, rendered, preview, scale, stageRef, fontRevision])

  const renderNode = (entry: TemplateLayer, interactive: boolean, parentWidth?: number): React.ReactNode => {
    const sourceId = typeof entry.sourceId === 'string' ? entry.sourceId : entry.id
    const selectedLayer = interactive && selectedId === sourceId
    // Lists/repeaters render as groups. Only real source layers are editable;
    // generated row wrappers must never become persisted document layers.
    const selectable = sourceLayers.has(sourceId) && sourceId !== backgroundLayer?.id
    const selectedContainer = selectedLayer && entry.type === 'group'
    const textWidth = entry.type === 'text' && typeof entry.width !== 'number' ? parentWidth : undefined
    // Flow recalculates x/y on every render. Keep manual placement separate so
    // dragging either price remains effective after reflow, preview and reload.
    const positionPatch = (node: Konva.Node): Partial<TemplateLayer> => flowLayerIds.has(sourceId)
      ? designPositionPatch(sourceLayers.get(sourceId) ?? entry, node.x() - entry.x, node.y() - entry.y)
      : { x: Math.round(node.x()), y: Math.round(node.y()) }
    const common = {
      id: entry.id, x: entry.x, y: entry.y,
      width: typeof entry.width === 'number' ? entry.width : textWidth,
      height: typeof entry.height === 'number' ? entry.height : undefined,
      rotation: entry.rotation ?? 0, scaleX: entry.scaleX ?? 1, scaleY: entry.scaleY ?? 1,
      opacity: entry.opacity ?? 1, visible: entry.visible !== false,
      draggable: interactive && selectable && !entry.locked && (entry.type !== 'group' || selectedLayer),
      sourceId,
      onClick: interactive && selectable ? (event: Konva.KonvaEventObject<MouseEvent>) => { event.cancelBubble = true; onSelect(sourceId) } : undefined,
      onTap: interactive && selectable ? (event: Konva.KonvaEventObject<TouchEvent>) => { event.cancelBubble = true; onSelect(sourceId) } : undefined,
      onDragStart: interactive ? (event: Konva.KonvaEventObject<DragEvent>) => {
        if (event.target !== event.currentTarget) return
        event.cancelBubble = true
        onSelect(sourceId)
      } : undefined,
      onDragEnd: interactive ? (event: Konva.KonvaEventObject<DragEvent>) => {
        if (event.target !== event.currentTarget) return
        onPatch(sourceId, positionPatch(event.currentTarget))
      } : undefined,
      onTransformEnd: interactive ? (event: Konva.KonvaEventObject<Event>) => {
        if (event.target !== event.currentTarget) return
        event.cancelBubble = true
        const node = event.currentTarget
        onPatch(sourceId, {
          ...positionPatch(node), rotation: Math.round(node.rotation()),
          scaleX: Number(node.scaleX().toFixed(4)), scaleY: Number(node.scaleY().toFixed(4)),
          ...(entry.type === 'qrCode' ? { scaleY: Number(node.scaleX().toFixed(4)) } : {}),
        })
      } : undefined,
    }
    const paint = {
      fill: color(entry.fill), stroke: color(entry.stroke),
      strokeWidth: entry.strokeWidth ?? 0,
      shadowEnabled: Boolean(entry.hasShadow),
      shadowColor: color(entry.shadowColor, '#111111'),
      shadowBlur: Number(entry.shadowBlur ?? 20),
      shadowOffsetX: Number(entry.shadowOffsetX ?? 5),
      shadowOffsetY: Number(entry.shadowOffsetY ?? 10),
      shadowOpacity: 0.25,
    }
    switch (entry.type) {
      case 'qrCode': {
        const qr = isQrCodeUrl(entry.src ?? '') ? qrGeometry(entry.src!) : null
        const side = Math.min(Number(entry.width ?? 240), Number(entry.height ?? 240))
        return <Group key={entry.id} {...common}>
          <Rect width={side} height={side} fill={resolveQrBackgroundColor(entry.qrBackgroundColor) ?? 'transparent'} stroke="#111111" strokeWidth={qr ? 0 : 1} />
          {qr ? <Group scaleX={side / qr.size} scaleY={side / qr.size}>{qr.runs.map((run, index) => <Rect key={index} x={run.x} y={run.y} width={run.width} height={1} fill="#000000" />)}</Group>
            : <Text width={side} y={side / 2 - 12} text="{{design.qrCode}}" align="center" fontSize={Math.min(20, side / 12)} fill="#111111" />}
        </Group>
      }
      case 'rect': return <Rect key={entry.id} {...common} {...paint} cornerRadius={entry.cornerRadius ?? 0} />
      case 'circle': return <Circle key={entry.id} {...common} width={undefined} height={undefined} {...paint} radius={entry.radius ?? 100} />
      case 'polygon': return <Line key={entry.id} {...common} {...paint} points={(entry.points ?? []).flatMap((point) => point)} closed fill={color(entry.fill)} />
      case 'line': return <Line key={entry.id} {...common} {...paint} points={(entry.points ?? []).flatMap((point) => point)} />
      case 'text': {
        // Case styling applies to copy, never to the binding's case-sensitive key.
        const text = templateTextContent(entry)
        // An empty/unresolved family produces an invalid canvas font declaration:
        // the browser silently keeps its previous font, ignoring fontSize.
        const family = entry.fontFamily?.trim()
        return <Text key={`${entry.id}:font:${fontRevision}`} _useStrictMode {...common} {...paint} fill={color(entry.fill, '#111111')} text={text} fontFamily={family && !family.includes('{{') ? family : 'Inter'} fontStyle={entry.fontStyle ?? 'normal'} fontSize={entry.fontSize ?? 32} align={entry.align ?? 'left'} verticalAlign={typeof entry.verticalAlign === 'string' ? entry.verticalAlign : 'top'} lineHeight={entry.lineHeight ?? 1.2} letterSpacing={entry.letterSpacing ?? 0} />
      }
      case 'image': return <Group key={entry.id} {...common}><CanvasImage layer={entry} />{entry.strokeWidth && typeof entry.width === 'number' && typeof entry.height === 'number' ? <Rect width={entry.width} height={entry.height} fill="transparent" stroke={color(entry.stroke)} strokeWidth={entry.strokeWidth} cornerRadius={entry.cornerRadius ?? 0} /> : null}</Group>
      case 'group': return <Group key={entry.id} {...common} clipWidth={entry.overflow === 'clip' && typeof entry.width === 'number' ? entry.width : undefined} clipHeight={entry.overflow === 'clip' && typeof entry.height === 'number' ? entry.height : undefined}>
        {typeof entry.width === 'number' && typeof entry.height === 'number' ? <Rect width={entry.width} height={entry.height} fill="transparent" stroke={selectedLayer ? '#9361E8' : undefined} strokeWidth={selectedLayer ? 1 / scale : 0} /> : null}
         {/* A selected container owns the gesture, even when dragging over text.
             Its children remain directly editable when selected from the tree. */}
         {entry.children?.map((child) => renderNode(child, interactive && !selectedContainer && !entry.locked, typeof entry.width === 'number' ? entry.width : parentWidth))}
      </Group>
      default: return null
    }
  }

  return (
    <div style={{ position: 'relative', width: document.width * scale, height: document.height * scale }}>
    <div className="ae-artboard-scroll" aria-label="Hoja del diseño" tabIndex={0} onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)} style={{ width: document.width * scale, height: document.height * scale }}>
    <div style={{ height: contentHeight * scale }}>
    <div style={{ position: 'sticky', top: 0 }}>
    <Stage ref={stageRef} width={document.width * scale} height={document.height * scale} scaleX={scale} scaleY={scale}
      onMouseDown={(event) => { if (event.target === event.target.getStage() || event.target.name() === 'canvas-background') onSelect(null) }}
      onTouchStart={(event) => { if (event.target === event.target.getStage() || event.target.name() === 'canvas-background') onSelect(null) }}>
      <Layer name="editor-artwork" y={-scrollTop / scale} clipWidth={document.width}>
        <Rect name="canvas-background" width={document.width} height={contentHeight} fill={color(resolveTemplateString(document.background, sampleData), '#FFFFFF')} />
        {backgroundLayer && renderNode({ ...backgroundLayer, x: 0, y: 0, width: document.width, height: contentHeight, scaleX: 1, scaleY: 1, rotation: 0 }, true, document.width)}
        <Group ref={contentRef}>{rendered.filter((layer) => layer !== backgroundLayer).map((layer) => renderNode(layer as TemplateLayer, true, document.width))}</Group>
      </Layer>
      <Layer name="editor-controls">
        <Transformer ref={transformerRef} flipEnabled={false} rotateEnabled={selectedId !== backgroundLayer?.id} resizeEnabled={selectedId !== backgroundLayer?.id} borderStroke="#9361E8" anchorStroke="#9361E8" anchorFill="#FFFFFF" anchorSize={8} anchorCornerRadius={2} padding={2}
          boundBoxFunc={(oldBox, nextBox) => nextBox.width < 5 || nextBox.height < 5 ? oldBox : nextBox} />
      </Layer>
    </Stage>
    </div>
    </div>
    </div>
    {printConfiguration?.flatArtwork && <FlatPrintGuides document={document} print={printConfiguration} scale={scale} />}
    </div>
  )
}

function FlatPrintGuides({ document, print, scale }: { document: TemplateDocument; print: TemplatePrintConfiguration; scale: number }) {
  const size = print.sizes.presets[0]
  if (!size) return null
  let g: ReturnType<typeof flatPrintGeometry>
  try {
    g = flatPrintGeometry(size.width, size.height, print.shapes[0], print.bleedMm, print.safeZoneMm, print.flatArtwork!.cornerRadiusMm)
  } catch { return null }
  const k = document.width * scale / size.width
  return <svg data-role="editor-guide" aria-label="Guías: corte continuo, seguridad discontinua, sangrado exterior punteado"
      viewBox={`${g.bleed.x} ${g.bleed.y} ${g.bleed.width} ${g.bleed.height}`}
      style={{ position: 'absolute', pointerEvents: 'none', overflow: 'visible', left: -print.bleedMm * k, top: -print.bleedMm * k, width: g.bleed.width * k, height: g.bleed.height * k }}>
      <g fill="none" stroke="var(--color-creative-purple)" strokeWidth={1.5 / k} dangerouslySetInnerHTML={{ __html: flatShapeSvg(g.shape, g.trim) }} />
      <g fill="none" stroke="var(--color-ink)" strokeWidth={1 / k} strokeDasharray={`${4 / k} ${4 / k}`} dangerouslySetInnerHTML={{ __html: flatShapeSvg(g.shape, g.safe) }} />
      <g fill="none" stroke="var(--color-muted)" strokeWidth={1 / k} strokeDasharray={`${1 / k} ${4 / k}`} dangerouslySetInnerHTML={{ __html: flatShapeSvg(g.shape, g.bleed) }} />
    </svg>
}
