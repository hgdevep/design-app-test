import type { TemplateData, TemplateDocument, TemplateLayer } from '@/data/entities/DesignTemplate'
import { parseTemplateDocument, resolveTemplateString } from '@/helpers/templateDocument'
import { isAdaptiveTextGroup, supportsTextFit } from '@/helpers/templateText'
import { EditorField, JsonField } from './EditorFields'
import { tagCatalog } from '../examples'
import { resolveQrBackgroundColor } from '@/helpers/designQrCode'

export function LayerInspector({ layer, document, sampleData, onPatch, onDelete, onDuplicate, onAlign, onImageUpload }: {
  layer: TemplateLayer; document: TemplateDocument
  sampleData: TemplateData
  onPatch: (patch: Partial<TemplateLayer>) => void
  onDelete: () => void; onDuplicate: () => void
  onAlign: (alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void
  onImageUpload: (file: File) => void
}) {
  const field = (key: keyof TemplateLayer, label: string, fallback = 0, min?: number, max?: number) => <EditorField key={key} label={label} type="number" value={Number(layer[key] ?? fallback)} min={min} max={max} step={key === 'opacity' || key === 'lineHeight' || key === 'scaleX' || key === 'scaleY' ? 0.1 : 1} onChange={(value) => onPatch({ [key]: key === 'columns' || key === 'limit' ? Math.round(Number(value)) : Number(value) })} />
  const resolvedTint = resolveTemplateString(layer.tint ?? '', sampleData)
  const qrBackground = resolveQrBackgroundColor(layer.qrBackgroundColor)
  return <>
    <section className="ae-section">
      <div className="ae-section-title"><h2>Propiedades</h2><span className="ae-badge">{layer.type}</span></div>
      <EditorField label="Nombre de capa" value={layer.name ?? layer.id} onChange={(name) => onPatch({ name })} />
      <div className="ae-button-row">
        <button onClick={() => onPatch({ locked: !layer.locked })}>{layer.locked ? 'Desbloquear' : 'Bloquear'}</button>
        <button onClick={() => onPatch({ visible: layer.visible === false })}>{layer.visible === false ? 'Mostrar' : 'Ocultar'}</button>
      </div>
      {layer.locked && <p className="ae-hint">Capa bloqueada. Desbloquéala para editarla.</p>}
    </section>
    <fieldset disabled={layer.locked} className="ae-property-fields">
      <section className="ae-section">
        <h3>Transformación</h3>
        <div className="ae-grid-two">{field('x', 'X')}{field('y', 'Y')}
          {layer.type === 'circle' ? field('radius', 'Radio', 100, 1) : layer.type === 'qrCode'
            ? <EditorField label="Lado QR (px)" type="number" value={Number(layer.width ?? 240)} min={1} onChange={(value) => onPatch({ width: Number(value), height: Number(value) })} />
            : <>{field('width', 'Ancho', 320, 1)}{field('height', 'Alto', 160, 1)}</>}
          {field('rotation', 'Rotación (°)')}{field('opacity', 'Opacidad (0–1)', 1, 0, 1)}
          {layer.type === 'qrCode' ? <EditorField label="Escala QR" type="number" min={0.001} value={Number(layer.scaleX ?? 1)} onChange={(value) => onPatch({ scaleX: Number(value), scaleY: Number(value) })} />
            : <>{field('scaleX', 'Escala X', 1, 0.001)}{field('scaleY', 'Escala Y', 1, 0.001)}</>}
        </div>
        <h3>Alinear al lienzo</h3><div className="ae-grid-three">
          {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((align, index) => <button key={align} onClick={() => onAlign(align)}>{['Izquierda', 'Centro H', 'Derecha', 'Arriba', 'Centro V', 'Abajo'][index]}</button>)}
        </div>
      </section>
      {supportsTextFit(layer) && <section className="ae-section">
        <h3>Fondo adaptable al texto</h3>
        <label className="ae-check"><input type="checkbox" checked={isAdaptiveTextGroup(layer)} onChange={(event) => onPatch({ fitText: event.target.checked })} />Ajustar fondo al contenido</label>
        <p className="ae-hint">Crece en ancho hasta el límite del grupo. Si el título ocupa varias líneas, crece en alto y desplaza el contenido siguiente en listados flow.</p>
        {isAdaptiveTextGroup(layer) && <div className="ae-grid-two">{field('contentPaddingX', 'Margen horizontal', Math.max(20, (layer.children?.find((child) => child.type === 'text')?.x ?? 0) - (layer.children?.find((child) => child.type !== 'text')?.x ?? 0)), 0)}{field('contentPaddingY', 'Margen vertical mínimo', Math.max(8, Math.ceil((layer.children?.find((child) => child.type === 'text')?.fontSize ?? 32) * 0.35)), 0)}</div>}
      </section>}
      {layer.type === 'text' && <section className="ae-section">
        <h3>Texto y tipografía</h3>
        <EditorField id="ae-layer-text" label="Contenido / metatags" value={layer.text ?? ''} multiline onChange={(text) => onPatch({ text })} />
        <label className="ae-field"><span>Asignar metatag al texto</span><select value="" onChange={(event) => { if (event.target.value) onPatch({ text: `{{${event.target.value}}}` }) }}><option value="">Seleccionar variable…</option>{tagCatalog.filter((tag) => !/Lists|Categories|products$/.test(tag)).map((tag) => <option key={tag}>{tag}</option>)}</select></label>
        <label className="ae-field"><span>Fuente de la cuenta</span><select value={layer.fontRole ?? 'custom'} onChange={(event) => onPatch({ fontRole: event.target.value as TemplateLayer['fontRole'] })}><option value="custom">Familia fija / personalizada</option><option value="title">Títulos de marca</option><option value="subtitle">Subtítulos de marca</option><option value="body">Textos de marca</option></select></label>
        <EditorField label="Familia / respaldo (debe estar cargada)" value={layer.fontFamily ?? 'Inter'} onChange={(fontFamily) => onPatch({ fontFamily })} />
        <div className="ae-grid-two">{field('fontSize', 'Tamaño', 32, 1)}{field('lineHeight', 'Interlineado', 1.2, 0.1)}{field('letterSpacing', 'Espaciado')}</div>
        <label className="ae-field"><span>Estilo / peso</span><select value={layer.fontStyle ?? 'normal'} onChange={(event) => onPatch({ fontStyle: event.target.value })}>{['normal', 'bold', 'italic', 'bold italic', '500', '600', '700', '900'].map((style) => <option key={style}>{style}</option>)}</select></label>
        <label className="ae-field"><span>Alineación</span><select value={layer.align ?? 'left'} onChange={(event) => onPatch({ align: event.target.value })}><option value="left">Izquierda</option><option value="center">Centro</option><option value="right">Derecha</option><option value="justify">Justificado</option></select></label>
      </section>}
      {layer.type === 'image' && <section className="ae-section">
        <h3>Imagen</h3>
        <EditorField label="URL o metatag" value={layer.src ?? ''} multiline onChange={(src) => onPatch({ src })} />
        <label className="ae-field"><span>Ajuste</span><select value={layer.fit ?? (layer.objectFit === 'fill' ? 'stretch' : layer.objectFit) ?? 'contain'} onChange={(event) => onPatch({ fit: event.target.value as TemplateLayer['fit'] })}><option value="contain">Contener</option><option value="cover">Cubrir / recortar</option><option value="stretch">Estirar</option></select></label>
        <EditorField label="Color de imagen / SVG (tint o metatag)" value={layer.tint ?? ''} onChange={(tint) => onPatch({ tint })} />
        <EditorField label="Seleccionar color de imagen / SVG" type="color" value={/^#[\da-f]{6}$/i.test(resolvedTint) ? resolvedTint : '#000000'} onChange={(tint) => onPatch({ tint })} />
        <label className="ae-field"><span>Vincular color de marca</span><select value={/^\{\{brand\.color[012]\}\}$/.test(layer.tint ?? '') ? layer.tint : ''} onChange={(event) => { if (event.target.value) onPatch({ tint: event.target.value }) }}><option value="">Color fijo / personalizado</option>{[0, 1, 2].map((index) => <option key={index} value={`{{brand.color${index}}}`}>Color {index}</option>)}</select></label>
        {layer.tint && <button type="button" onClick={() => onPatch({ tint: '' })}>Restaurar colores originales</button>}
        <p className="ae-hint">El color reemplaza los colores de la imagen y conserva su transparencia. El selector fija un color; el metatag usa el color de marca.</p>
        <label className="ae-upload">Subir imagen fija a Storage<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(event) => { const file = event.target.files?.[0]; if (file) onImageUpload(file); event.target.value = '' }} /></label>
        <p className="ae-hint">La imagen fija se sube a Supabase Storage y su URL reemplaza el metatag. Máximo 5 MB. Las imágenes de vista previa no se suben a Storage.</p>
      </section>}
      {['repeat', 'list'].includes(layer.type) && <section className="ae-section">
        <h3>Listado dinámico</h3>
        <EditorField label="Origen del listado" value={layer.source ?? ''} onChange={(source) => onPatch({ source })} />
        <label className="ae-field"><span>Asignar listado</span><select value="" onChange={(event) => { if (event.target.value) onPatch({ source: `{{${event.target.value}}}` }) }}><option value="">Seleccionar…</option>{['product.productList', 'product.productLists', 'product.productWithCategories', 'service.serviceList', 'service.serviceLists', 'inventory.inventoryLists', 'item.products'].map((tag) => <option key={tag}>{tag}</option>)}</select></label>
        <div className="ae-grid-two">{field('columns', 'Columnas', 1, 1, 100)}{field('rowHeight', 'Alto de fila', 100, 1)}{field('gap', 'Separación', 16, 0)}</div>
        <EditorField label="Máximo de esta capa (vacío = sin límite)" type="number" value={layer.limit ?? ''} min={1} max={1000} step={1} allowEmpty integer onChange={(value) => onPatch({ limit: value ? Number(value) : null })} />
        <p className="ae-hint">Cada fila dispone de {'{{item.name}}'}, {'{{item.price}}'}, {'{{item.image}}'} y {'{{item.description}}'}. Para categorías: título {'{{category.name}}'} y un repetidor anidado con origen {'{{item.products}}'}. El alto recorta el contenido; no hay paginación automática.</p>
      </section>}
      {layer.type === 'qrCode' && <>
        <section className="ae-section"><h3>Fondo del QR</h3>
          <label className="ae-check"><input type="checkbox" checked={Boolean(qrBackground)} onChange={(event) => onPatch({ qrBackgroundColor: event.target.checked ? '#ffffff' : '' })} />Usar color de fondo</label>
          {qrBackground && <><EditorField label="Color de fondo del QR" type="color" value={qrBackground} onChange={(qrBackgroundColor) => onPatch({ qrBackgroundColor })} />
            <button type="button" onClick={() => onPatch({ qrBackgroundColor: '' })}>Fondo transparente</button></>}
          <p className="ae-hint">{qrBackground ? 'Fondo aplicado dentro del QR, sin margen añadido. Los módulos siguen siendo negros.' : 'Fondo transparente. Activa un color si lo necesitas.'}</p>
        </section>
        <section className="ae-section"><h3>Código QR vinculado</h3><code>{'{{design.qrCode}}'}</code><p className="ae-hint">El negocio elige un diseño digital. Si el kit define un destino obligatorio, se enlaza a su copia del menú digital sin permitir cambiarlo. La vista previa usa un enlace de ejemplo. No se admite tinte, recorte ni reemplazo por imagen.</p></section>
      </>}
      {!['group', 'repeat', 'qrCode'].includes(layer.type) && <section className="ae-section">
        <h3>Apariencia</h3>
        {layer.type !== 'image' && <EditorField label="Relleno / metatag de color" value={layer.fill ?? ''} onChange={(fill) => onPatch({ fill })} />}
        <EditorField label="Borde / metatag de color" value={layer.stroke ?? ''} onChange={(stroke) => onPatch({ stroke })} />
        <div className="ae-grid-two">{field('strokeWidth', 'Grosor de borde', 0, 0)}{['rect', 'image'].includes(layer.type) && field('cornerRadius', 'Radio de esquina', 0, 0)}</div>
        <label className="ae-check"><input type="checkbox" checked={Boolean(layer.hasShadow)} onChange={(event) => onPatch({ hasShadow: event.target.checked })} />Sombra</label>
      </section>}
      <section className="ae-section"><details><summary>JSON avanzado de la capa</summary>
        <p className="ae-hint">Edita también las capas internas de grupos y listados. Conserva el id y el tipo.</p>
        <JsonField label="Definición completa" value={layer} onApply={(value) => {
          const validated = parseTemplateDocument({ ...document, layers: [value] }).layers[0]
          if (validated.id !== layer.id || validated.type !== layer.type) throw new Error('Conserva el id y el tipo de la capa.')
          parseTemplateDocument({ ...document, layers: document.layers.map((entry) => entry.id === layer.id ? validated : entry) })
          onPatch(validated)
        }} />
      </details></section>
      <section className="ae-section ae-button-row"><button onClick={onDuplicate}>Duplicar</button><button onClick={onDelete}>Eliminar capa</button></section>
    </fieldset>
  </>
}
