import type { DesignInventoryType } from '@/data/entities/Design'
import type { TemplateInventoryLimits } from '@/data/entities/DesignTemplate'
import { EditorField } from './EditorFields'

export function InventoryLimitsFields({ value = {}, inventoryType, onChange }: {
  value?: TemplateInventoryLimits
  inventoryType: DesignInventoryType | null
  onChange: (limits: TemplateInventoryLimits) => void
}) {
  return <>
    {inventoryType !== 'SERVICES' && <EditorField label="Máximo de productos (vacío = sin límite)" type="number"
      value={value.products ?? ''} min={1} max={1000} step={1} allowEmpty integer
      onChange={(limit) => onChange({ ...value, products: limit ? Number(limit) : null })} />}
    {inventoryType !== 'PRODUCTS' && <EditorField label="Máximo de servicios (vacío = sin límite)" type="number"
      value={value.services ?? ''} min={1} max={1000} step={1} allowEmpty integer
      onChange={(limit) => onChange({ ...value, services: limit ? Number(limit) : null })} />}
    <p className="ae-hint">Vacío: se muestran todos los elementos añadidos. Con un máximo se muestran los primeros de cada tipo, sin borrar los demás. Se aplica a vista previa y diseños creados desde esta plantilla.</p>
  </>
}
