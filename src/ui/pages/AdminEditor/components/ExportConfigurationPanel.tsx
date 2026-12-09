import type { ExportSize, ExportSizeOptions, TemplateExportConfiguration } from '@/data/entities/TemplateExportConfiguration'
import { createImageConfiguration, createPrintConfiguration, PAPER_SIZES } from '@/helpers/templateExportConfiguration'
import { EditorField } from './EditorFields'

export function ExportConfigurationPanel({ value, onChange }: {
  value: TemplateExportConfiguration
  onChange: (value: TemplateExportConfiguration) => void
}) {
  const print = value.print
  const image = value.image
  const patchPrint = (patch: Partial<NonNullable<typeof print>>) => { if (print) onChange({ ...value, print: { ...print, ...patch } }) }
  return <section className="ae-section">
    <h3>Exportación de la plantilla</h3>
    <p className="ae-hint">Define salidas permitidas, no categorías. El primer valor de cada lista es el predeterminado. Se aplican al publicar; los diseños existentes conservan su copia hasta actualizarla expresamente.</p>
    <label className="ae-check"><input type="checkbox" checked={Boolean(print)} onChange={(event) => onChange({ ...value, print: event.target.checked ? createPrintConfiguration() : null })} />Imprimible (PDF)</label>
    {print && <div className="ae-export-group">
      <h4>Composición permitida</h4>
      <Checks values={print.layouts} choices={[['SINGLE_PAGE', 'Único · una pieza por PDF'], ['REPEATED_GRID', 'Repetible · varias copias en una hoja']]} onChange={(layouts) => patchPrint({ layouts })} />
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
      <p className="ae-hint">Estos requisitos se guardan. El motor actual del navegador no certifica PDF/X, CMYK, resolución efectiva ni genera arte fuera del corte. Con sangrado mayor que cero, la descarga queda bloqueada hasta disponer de ese motor.</p>
      {print.layouts.includes('REPEATED_GRID') && <>
        <h4>Hoja de repetición (distinta de la pieza)</h4>
        <SizeList value={print.sheet.sizes} unit="mm" paper onChange={(sizes) => patchPrint({ sheet: { ...print.sheet, sizes } })} />
        <div className="ae-grid-two">
          <EditorField label="Margen de hoja (mm)" type="number" min={0} max={100} step={0.5} value={print.sheet.marginMm} onChange={(number) => patchPrint({ sheet: { ...print.sheet, marginMm: Number(number) } })} />
          <EditorField label="Separación entre piezas (mm)" type="number" min={0} max={100} step={0.5} value={print.sheet.gapMm} onChange={(number) => patchPrint({ sheet: { ...print.sheet, gapMm: Number(number) } })} />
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
  </section>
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
