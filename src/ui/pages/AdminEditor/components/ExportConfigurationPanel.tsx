import type { ExportSize, ExportSizeOptions, TemplateExportConfiguration } from '@/data/entities/TemplateExportConfiguration'
import type { TemplateDocument } from '@/data/entities/DesignTemplate'
import { createImageConfiguration, createPrintConfiguration, createTableTentConfiguration, parseTemplateExportConfiguration, PAPER_SIZES } from '@/helpers/templateExportConfiguration'
import { EditorField, JsonField } from './EditorFields'

export function ExportConfigurationPanel({ value, onChange, document }: {
  value: TemplateExportConfiguration
  onChange: (value: TemplateExportConfiguration) => void
  document: TemplateDocument
}) {
  const print = value.print
  const image = value.image
  const patchPrint = (patch: Partial<NonNullable<typeof print>>) => { if (print) onChange({ ...value, print: { ...print, ...patch } }) }
  return <section className="ae-section">
    <h3>Exportación de la plantilla</h3>
    <p className="ae-hint">Define salidas permitidas, no categorías. El primer valor de cada lista es el predeterminado. Se aplican al publicar; los diseños existentes conservan su copia hasta actualizarla expresamente.</p>
    <label className="ae-check"><input type="checkbox" checked={Boolean(print)} onChange={(event) => onChange({ ...value, print: event.target.checked ? createPrintConfiguration() : null })} />Imprimible (PDF)</label>
    {print && <div className="ae-export-group">
      {print.flatArtwork && <>
        <p className="ae-hint">El lienzo representa el corte. El fondo se extiende al sangrado, sin ampliar texto ni logo. Solo combina tamaños con la misma proporción del lienzo; otra proporción necesita otra composición.</p>
        {print.sizes.presets.some((size) => Math.abs(size.width / size.height - document.width / document.height) > 0.001)
          && <p className="ae-error">Hay tamaños cuya proporción no coincide con el lienzo. Corrige las medidas o crea otra variante antes de publicar.</p>}
      </>}
      <label className="ae-check"><input type="checkbox" checked={Boolean(print.tableTent)} onChange={(event) => {
        if (event.target.checked) patchPrint({
          flatArtwork: undefined,
          tableTent: createTableTentConfiguration(), layouts: ['TABLE_TENT'], orientations: ['ORIGINAL'], shapes: ['RECTANGLE'],
          sizes: { presets: [{ id: 'TENT_100_140', name: 'Cara 100 × 140', width: 100, height: 140 }], min: 10, max: 500, allowCustom: true },
          bleedMm: 3, safeZoneMm: 5, cropMarks: 'REQUIRED',
          sheet: { sizes: [structuredClone(PAPER_SIZES.find((size) => size.id === 'TABLOID')!)], marginMm: 5, gapMm: 3 },
        })
        else { const { tableTent: _removed, ...rest } = print; onChange({ ...value, print: { ...rest, layouts: print.layouts.filter((layout) => layout !== 'TABLE_TENT').length ? print.layouts.filter((layout) => layout !== 'TABLE_TENT') : ['SINGLE_PAGE'] } }) }
      }} />Hablador triangular · editar una sola cara</label>
      {print.tableTent && <>
        <p className="ae-hint">El PDF monta la misma cara a 0° y 180°, añade base, reserva de pegado y marcas exteriores. Las medidas siguientes son de la cara, no del molde ni del papel.</p>
        {(['base', 'glueTab'] as const).map((key) => <div key={key}>
          <h4>{key === 'base' ? 'Base de apoyo' : 'Pestaña sin impresión'}</h4>
          <EditorField label="Medida predeterminada (mm)" type="number" min={print.tableTent![key].min} max={print.tableTent![key].max} value={print.tableTent![key].value}
            onChange={(number) => patchPrint({ tableTent: { ...print.tableTent!, [key]: { ...print.tableTent![key], value: Number(number) } } })} />
          <label className="ae-check"><input type="checkbox" checked={print.tableTent![key].allowCustom} onChange={(event) => patchPrint({ tableTent: { ...print.tableTent!, [key]: { ...print.tableTent![key], allowCustom: event.target.checked } } })} />El negocio puede cambiar esta medida al exportar</label>
          <div className="ae-grid-two">{(['min', 'max'] as const).map((bound) => <EditorField key={bound} label={`${bound === 'min' ? 'Mínimo' : 'Máximo'} (mm)`} type="number" min={1} max={500} value={print.tableTent![key][bound]}
            onChange={(number) => patchPrint({ tableTent: { ...print.tableTent!, [key]: { ...print.tableTent![key], [bound]: Number(number) } } })} />)}</div>
        </div>)}
        <label className="ae-field"><span>Marcas exteriores de hendido</span><select value={print.tableTent.foldMarks} onChange={(event) => patchPrint({ tableTent: { ...print.tableTent!, foldMarks: event.target.value as typeof print.cropMarks } })}>
          <option value="OFF">No incluir</option><option value="OPTIONAL">El negocio elige</option><option value="REQUIRED">Incluir siempre</option>
        </select></label>
      </>}
      <h4>Composición permitida</h4>
      <Checks values={print.layouts} choices={[['SINGLE_PAGE', 'Pieza única · un diseño completo'], ['REPEATED_GRID', 'Hoja repetible · varias copias'], ...(print.tableTent ? [['TABLE_TENT', 'Molde triangular del hablador'] as ['TABLE_TENT', string]] : []), ...(value.pagination && !print.flatArtwork ? [['PAGINATED', 'Documento paginado'] as ['PAGINATED', string]] : [])]} onChange={(layouts) => patchPrint({ layouts })} />
      <SizeOptions label="Tamaños terminados de la pieza" unit="mm" value={print.sizes} onChange={(sizes) => patchPrint({ sizes })} paper />
      <h4>Orientaciones permitidas</h4>
      <Checks values={print.orientations} choices={[['ORIGINAL', 'Conservar medidas · sin orientación'], ['PORTRAIT', 'Vertical'], ['LANDSCAPE', 'Horizontal']]} onChange={(orientations) => patchPrint({ orientations })} />
      <p className="ae-hint">Si solo hay una, no se muestra un selector al exportar. En piezas cuadradas no tiene efecto.</p>
      <h4>Formas permitidas</h4>
      <Checks values={print.shapes} choices={[['RECTANGLE', 'Rectangular'], ['SQUARE', 'Cuadrada'], ['CIRCLE', 'Circular'], ['ROUNDED', 'Redondeada']]} onChange={(shapes) => patchPrint({ shapes })} />
      <label className="ae-field"><span>Marcas de corte</span><select value={print.cropMarks} onChange={(event) => patchPrint({ cropMarks: event.target.value as typeof print.cropMarks })}>
        <option value="OFF">No incluir</option><option value="OPTIONAL">El usuario elige</option><option value="REQUIRED">Incluir siempre</option>
      </select></label>
      <p className="ae-hint">Marcas exteriores de guillotina. No son contornos de troquel/plotter ni líneas dibujadas encima del diseño.</p>
      <div className="ae-grid-two">
        <EditorField label="Sangrado por lado (mm)" type="number" min={0} max={20} step={0.5} value={print.bleedMm} onChange={(number) => patchPrint({ bleedMm: Number(number) })} />
        <EditorField label="Zona segura (mm)" type="number" min={0} max={50} step={0.5} value={print.safeZoneMm} onChange={(number) => patchPrint({ safeZoneMm: Number(number) })} />
      </div>
      <EditorField label="Resolución objetivo (ppp)" type="number" min={72} max={1200} value={print.rasterDpi} onChange={(number) => patchPrint({ rasterDpi: Number(number) })} />
      <p className="ae-hint">{print.tableTent || print.flatArtwork ? 'Este modo genera sangrado real del fondo y conserva QR/marcas como vectores en un PDF híbrido RGB. No certifica PDF/X ni CMYK. Revisa el archivo con tu imprenta.' : 'Estos requisitos se guardan. Fuera de pieza plana o molde triangular, las salidas con sangrado mayor que cero continúan bloqueadas.'}</p>
      {(print.layouts.includes('REPEATED_GRID') || print.tableTent) && <>
        <h4>Hoja de repetición (distinta de la pieza)</h4>
        <SizeList value={print.sheet.sizes} unit="mm" paper onChange={(sizes) => patchPrint({ sheet: { ...print.sheet, sizes } })} />
        <div className="ae-grid-two">
          <EditorField label="Margen de hoja (mm)" type="number" min={0} max={100} step={0.5} value={print.sheet.marginMm} onChange={(number) => patchPrint({ sheet: { ...print.sheet, marginMm: Number(number) } })} />
          <EditorField label="Separación entre sangrados (mm)" type="number" min={0} max={100} step={0.5} value={print.sheet.gapMm} onChange={(number) => patchPrint({ sheet: { ...print.sheet, gapMm: Number(number) } })} />
        </div>
        <p className="ae-hint">La grilla reserva el espacio adicional de sangrado y marcas para cada pieza. Llena una hoja, no modifica el diseño.</p>
      </>}
    </div>}
    <label className="ae-check"><input type="checkbox" checked={Boolean(image)} onChange={(event) => onChange({ ...value, image: event.target.checked ? createImageConfiguration() : null })} />Imagen</label>
    {image && <div className="ae-export-group">
      <h4>Tipos permitidos</h4>
      <Checks values={image.formats} choices={[['PNG', 'PNG'], ['JPG', 'JPG'], ['WEBP', 'WebP']]} onChange={(formats) => onChange({ ...value, image: { ...image, formats } })} />
      <SizeOptions label="Lienzos de imagen" unit="px" value={image.sizes} onChange={(sizes) => onChange({ ...value, image: { ...image, sizes } })} />
    </div>}
    <label className="ae-check"><input type="checkbox" checked={value.social.story} onChange={(event) => onChange({ ...value, social: { ...value.social, story: event.target.checked } })} />Historias / estados</label>
    <label className="ae-check"><input type="checkbox" checked={value.social.post} onChange={(event) => onChange({ ...value, social: { ...value.social, post: event.target.checked } })} />Publicaciones para redes</label>
    <p className="ae-hint">Las redes usan tamaños centrales predefinidos, sin medidas por plantilla. La modalidad física/digital describe su uso y es independiente de los formatos de archivo.</p>
    <PaginationPanel value={value} document={document} onChange={onChange} />
    <details><summary>Configuración JSON</summary>
      <p className="ae-hint">Las capacidades y medidas se declaran en el JSON de cada plantilla, sin catálogos de diseños propios del editor.</p>
      <JsonField label="Capacidades de exportación" value={value} onApply={(json) => onChange(parseTemplateExportConfiguration(json))} />
    </details>
  </section>
}

function PaginationPanel({ value, document, onChange }: { value: TemplateExportConfiguration; document: TemplateDocument; onChange: (value: TemplateExportConfiguration) => void }) {
  const p = value.pagination
  const lists = document.layers.filter((layer) => ['list', 'repeat'].includes(layer.type))
  const assign = (id: string) => {
    const content = lists.find((layer) => layer.id === id)
    const rest = document.layers.filter((layer) => layer.id !== 'background' && layer.id !== id)
    return { contentLayerId: id, headerLayerIds: rest.filter((layer) => layer.y < (content?.y ?? 0)).map((layer) => layer.id),
      footerLayerIds: rest.filter((layer) => layer.y >= (content?.y ?? 0)).map((layer) => layer.id) }
  }
  const patch = (changes: Partial<NonNullable<typeof p>>) => { if (p) onChange({ ...value, pagination: { ...p, ...changes } }) }
  return <div className="ae-export-group">
    <h4>Documento paginado</h4>
    <label className="ae-check"><input type="checkbox" checked={Boolean(p)} disabled={!p && !lists.length} onChange={(event) => {
      if (event.target.checked) onChange({ ...value,
        pagination: { ...assign(lists[0]?.id ?? ''), repeatHeader: true, repeatFooter: true, marginMm: 10, marginPx: 48, image: true, social: true },
        print: value.print ? { ...value.print, layouts: ['PAGINATED', ...value.print.layouts], shapes: value.print.shapes.includes('RECTANGLE') ? value.print.shapes : ['RECTANGLE', ...value.print.shapes] } : null })
      else {
        const { pagination: _removed, ...rest } = value
        onChange({ ...rest, print: value.print ? { ...value.print, layouts: value.print.layouts.filter((layout) => layout !== 'PAGINATED').length ? value.print.layouts.filter((layout) => layout !== 'PAGINATED') : ['SINGLE_PAGE'] } : null })
      }
    }} />Habilitar distribución por páginas</label>
    <p className="ae-hint">No se activa por longitud ni por categoría. Distribuye filas completas de una lista vertical, conservando marca, tipografía y arte. Un bloque demasiado alto se rechaza, no se recorta.</p>
    {!lists.length && <p className="ae-hint">Añade una lista de primer nivel para definir el contenido paginado.</p>}
    {p && <>
      <label className="ae-field"><span>Lista de contenido</span><select value={p.contentLayerId} onChange={(event) => patch(assign(event.target.value))}>
        <option value="">Selecciona la lista…</option>{lists.map((layer) => <option key={layer.id} value={layer.id}>{layer.name ?? layer.id}</option>)}
      </select></label>
      {document.layers.filter((layer) => layer.id !== 'background' && layer.id !== p.contentLayerId).map((layer) => <label key={layer.id} className="ae-field"><span>{layer.name ?? layer.id}</span><select value={p.headerLayerIds.includes(layer.id) ? 'header' : p.footerLayerIds.includes(layer.id) ? 'footer' : ''} onChange={(event) => patch({
        headerLayerIds: [...p.headerLayerIds.filter((id) => id !== layer.id), ...(event.target.value === 'header' ? [layer.id] : [])],
        footerLayerIds: [...p.footerLayerIds.filter((id) => id !== layer.id), ...(event.target.value === 'footer' ? [layer.id] : [])],
      })}><option value="">Sin asignar</option><option value="header">Encabezado</option><option value="footer">Pie</option></select></label>)}
      <label className="ae-check"><input type="checkbox" checked={p.repeatHeader} onChange={(event) => patch({ repeatHeader: event.target.checked })} />Repetir encabezado (si no, solo primera página)</label>
      <label className="ae-check"><input type="checkbox" checked={p.headerInset ?? false} onChange={(event) => patch({ headerInset: event.target.checked })} />Aplicar margen interior también al encabezado</label>
      <label className="ae-check"><input type="checkbox" checked={p.repeatFooter} onChange={(event) => patch({ repeatFooter: event.target.checked })} />Repetir pie (si no, solo última página)</label>
      <div className="ae-grid-two">
        <EditorField label="Margen interior PDF (mm)" type="number" min={0} max={100} value={p.marginMm} onChange={(v) => patch({ marginMm: Number(v) })} />
        <EditorField label="Margen interior imagen/redes (px)" type="number" min={0} max={1000} value={p.marginPx} onChange={(v) => patch({ marginPx: Number(v) })} />
      </div>
      <label className="ae-check"><input type="checkbox" checked={p.image} onChange={(event) => patch({ image: event.target.checked })} />Permitir imágenes por páginas</label>
      <label className="ae-check"><input type="checkbox" checked={p.social} onChange={(event) => patch({ social: event.target.checked })} />Permitir historias/publicaciones por páginas</label>
      <p className="ae-hint">Cada formato se compone a su tamaño. El primer modo imprimible es el predeterminado; imagen/redes usan páginas por defecto cuando están habilitadas. La web no cambia. Asigna todas las capas para evitar perder contenido.</p>
    </>}
  </div>
}

function Checks<T extends string>({ values, choices, onChange }: { values: T[]; choices: [T, string][]; onChange: (values: T[]) => void }) {
  return <div>{choices.map(([key, label]) => <label key={key} className="ae-check"><input type="checkbox" checked={values.includes(key)} disabled={values.length === 1 && values.includes(key)} onChange={(event) => onChange(event.target.checked ? [...values, key] : values.filter((value) => value !== key))} />{label}</label>)}</div>
}

function SizeOptions({ value, onChange, label, unit, paper = false }: { value: ExportSizeOptions; onChange: (value: ExportSizeOptions) => void; label: string; unit: 'mm' | 'px'; paper?: boolean }) {
  return <div className="ae-export-sizes">
    <h4>{label} ({unit})</h4>
    <SizeList value={value.presets} onChange={(presets) => onChange({ ...value, presets })} unit={unit} paper={paper} />
    <label className="ae-check"><input type="checkbox" checked={value.allowCustom} onChange={(event) => onChange({ ...value, allowCustom: event.target.checked })} />Permitir tamaño personalizado</label>
    <div className="ae-grid-two">
      <EditorField label={`Mínimo (${unit})`} type="number" min={1} max={unit === 'px' ? 8192 : 2000} value={value.min} onChange={(min) => onChange({ ...value, min: Number(min) })} />
      <EditorField label={`Máximo (${unit})`} type="number" min={1} max={unit === 'px' ? 8192 : 2000} value={value.max} onChange={(max) => onChange({ ...value, max: Number(max) })} />
    </div>
  </div>
}

function SizeList({ value, onChange, unit, paper }: { value: ExportSize[]; onChange: (value: ExportSize[]) => void; unit: 'mm' | 'px'; paper?: boolean }) {
  const patch = (index: number, changes: Partial<ExportSize>) => onChange(value.map((size, at) => at === index ? { ...size, ...changes } : size))
  return <div>
    {paper && <label className="ae-field"><span>Añadir formato estándar</span><select value="" onChange={(event) => {
      const size = PAPER_SIZES.find((entry) => entry.id === event.target.value)
      if (size) onChange([...value, structuredClone(size)])
    }}><option value="">Selecciona un formato…</option>{PAPER_SIZES.filter((size) => !value.some((entry) => entry.id === size.id)).map((size) => <option key={size.id} value={size.id}>{size.name} · {size.width} × {size.height} mm</option>)}</select></label>}
    {value.map((size, index) => <div key={size.id} className="ae-export-size">
      <div className="ae-section-title"><strong>{index + 1}. {size.name}</strong><button type="button" aria-label={`Quitar tamaño ${size.name}`} onClick={() => onChange(value.filter((_, at) => at !== index))}>×</button></div>
      <EditorField label="Nombre del tamaño" value={size.name} onChange={(name) => patch(index, { name })} />
      <div className="ae-grid-two">
        <EditorField label={`Ancho (${unit})`} type="number" min={1} max={unit === 'px' ? 8192 : 2000} step={unit === 'px' ? 1 : 0.1} value={size.width} onChange={(width) => patch(index, { width: Number(width) })} />
        <EditorField label={`Alto (${unit})`} type="number" min={1} max={unit === 'px' ? 8192 : 2000} step={unit === 'px' ? 1 : 0.1} value={size.height} onChange={(height) => patch(index, { height: Number(height) })} />
      </div>
    </div>)}
    <button type="button" disabled={value.length >= 30} onClick={() => onChange([...value, { id: `size_${crypto.randomUUID()}`, name: 'Nuevo tamaño', width: unit === 'px' ? 1080 : 30, height: unit === 'px' ? 1080 : 30 }])}>Añadir tamaño</button>
  </div>
}
