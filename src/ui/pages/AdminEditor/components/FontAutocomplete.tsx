import { useEffect, useId, useState } from 'react'
import type { BusinessFont } from '@/data/entities/BusinessFont'
import { useDebounce } from '@/ui/hooks/useDebounce'

export function FontAutocomplete({ label, value, searchFonts, onSelect }: {
  label: string
  value: string
  searchFonts: (search: string) => Promise<BusinessFont[]>
  onSelect: (font: BusinessFont) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebounce(query, 300)
  const [items, setItems] = useState<BusinessFont[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [active, setActive] = useState(-1)
  useEffect(() => {
    if (!open || query !== debouncedQuery) return
    let cancelled = false
    setLoading(true)
    setError('')
    void searchFonts(debouncedQuery).then((fonts) => {
      if (cancelled) return
      setItems([...new Map(fonts.map((font) => [font.cssFamily, font])).values()])
      setActive(-1)
    }).catch(() => {
      if (!cancelled) { setItems([]); setError('No se pudieron cargar las fuentes. Cierra y vuelve a abrir para reintentar.') }
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [open, query, debouncedQuery, searchFonts])
  const pending = loading || query !== debouncedQuery
  const select = (font: BusinessFont) => { onSelect(font); setOpen(false) }
  return <div className="ae-font-autocomplete" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <label className="ae-field" htmlFor={id}><span>{label}</span>
      <input id={id} role="combobox" aria-autocomplete="list" aria-expanded={open}
        aria-controls={`${id}-list`} aria-activedescendant={open && !pending && active >= 0 ? `${id}-option-${active}` : undefined}
        autoComplete="off" value={open ? query : value} placeholder={value || 'Buscar tipografía…'}
        onFocus={() => { setQuery(''); setOpen(true); setActive(-1) }}
        onClick={() => { if (!open) { setQuery(''); setOpen(true) } }}
        onChange={(event) => { setQuery(event.target.value); setActive(-1); setOpen(true) }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') { event.preventDefault(); setOpen(false) }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
            if (!pending) setActive((index) => Math.max(0, Math.min(items.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))))
          }
          if (event.key === 'Enter' && open) {
            event.preventDefault()
            if (!pending && active >= 0 && items[active]) select(items[active])
          }
        }} />
    </label>
    {open && <div className="ae-font-results">
      <div role="status" className="ae-hint">{pending ? 'Buscando…' : error || (items.length ? 'Hasta 20 resultados. Escribe para filtrar.' : 'No se encontraron tipografías.')}</div>
      <div id={`${id}-list`} role="listbox" aria-label={label} aria-busy={pending}>
        {!pending && items.map((font, index) => <button key={font.cssFamily} id={`${id}-option-${index}`}
          type="button" role="option" aria-selected={value === font.cssFamily}
          className={active === index ? 'is-active' : ''} tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()} onClick={() => select(font)}>
          {font.name}<small>{font.cssFamily}</small>
        </button>)}
      </div>
    </div>}
  </div>
}
