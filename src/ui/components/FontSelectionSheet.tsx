import { useEffect, useRef, useState } from 'react'
import { ArrowRight, CheckCircle, Search } from 'reicon-react'
import type { BusinessFont } from '@/data/entities/BusinessFont'
import type { FontPage } from '@/data/repositories/FontRepository'
import { buildGoogleFontStylesheetUrl } from '@/helpers/designDocument'
import { useDebounce } from '@/ui/hooks/useDebounce'
import { FullSheetMenu } from './FullSheetMenu'
import { Input } from './Input'

export type LoadFontPage = (search: string, page: number, pageSize: number) => Promise<FontPage>
type Props = {
  role: 'title' | 'subtitle' | 'body'
  fonts: BusinessFont[]
  loadFonts?: LoadFontPage
  selectedId: string | null
  onClose: () => void
  onSelect: (font: BusinessFont) => void
  onDefault?: () => void
}

export function FontSelectionSheet({ role, fonts: initialFonts, loadFonts, selectedId, onClose, onSelect, onDefault }: Props) {
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebounce(query, 300)
  const [result, setResult] = useState<{ query: string | null; items: BusinessFont[]; page: number; hasMore: boolean; error: string }>({
    query: null, items: initialFonts, page: 0, hasMore: false, error: '',
  })
  const [loadingMore, setLoadingMore] = useState(false)
  const request = useRef({ version: 0 })
  const loading = Boolean(loadFonts && result.query !== debouncedQuery)
  const roleLabel = role === 'title' ? 'títulos' : role === 'subtitle' ? 'subtítulos' : 'textos'
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!loadFonts) return
    const state = request.current
    const version = ++state.version
    let active = true
    void loadFonts(debouncedQuery, 0, 40).then(
      (page) => { if (active) setResult({ query: debouncedQuery, ...page, page: 0, error: '' }) },
      () => { if (active) setResult({ query: debouncedQuery, items: [], page: 0, hasMore: false, error: 'No se pudieron cargar las fuentes.' }) },
    ).finally(() => { if (active && state.version === version) setLoadingMore(false) })
    return () => { active = false; state.version++ }
  }, [loadFonts, debouncedQuery, retry])
  const fonts = loadFonts ? result.items : initialFonts.filter((font) => font.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  const stylesheet = buildGoogleFontStylesheetUrl(fonts)
  const loadNext = () => {
    if (!loadFonts || loading || loadingMore || !result.hasMore) return
    const version = request.current.version
    setLoadingMore(true)
    void loadFonts(debouncedQuery, result.page + 1, 40).then(
      (page) => {
        if (request.current.version === version) setResult((current) => ({
          query: debouncedQuery, items: [...new Map([...current.items, ...page.items].map((font) => [font.id, font])).values()],
          page: current.page + 1, hasMore: page.hasMore, error: '',
        }))
      },
      () => { if (request.current.version === version) setResult((current) => ({ ...current, error: 'No se pudieron cargar más fuentes.' })) },
    ).finally(() => { if (request.current.version === version) setLoadingMore(false) })
  }
  return <FullSheetMenu title={`Fuente para ${roleLabel}`} onClose={onClose}>
    {stylesheet && <link rel="stylesheet" href={stylesheet} />}
    <div className="relative mt-5 shrink-0">
      <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} weight="Outline" aria-hidden />
      <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar fuente" aria-label="Buscar fuente" className="h-11 pl-11 pr-4 text-sm" autoFocus />
    </div>
    <div className="inventory-scroll mt-4 min-h-0 flex-1 divide-y divide-border overflow-y-auto border-y border-border" aria-label="Fuentes disponibles" aria-busy={loading || loadingMore}
      onScroll={(event) => { const node = event.currentTarget; if (node.scrollHeight - node.scrollTop - node.clientHeight < 120) loadNext() }}>
      {onDefault && !query && <button type="button" onClick={onDefault} className="flex min-h-16 w-full items-center justify-between gap-4 py-4 text-left text-sm transition hover:bg-neutral/60">Predeterminada del negocio<ArrowRight size={19} weight="Outline" aria-hidden /></button>}
      {!loading && fonts.map((font) => <button key={font.id} type="button" aria-label={font.name} aria-pressed={font.id === selectedId} onClick={() => onSelect(font)} className="flex min-h-16 w-full items-center justify-between gap-4 py-4 text-left transition hover:bg-neutral/60">
        <span className={`text-sm ${font.id === selectedId ? 'font-semibold' : ''}`}>{font.name}</span>
        <span className="flex shrink-0 items-center gap-3"><span className="text-3xl font-normal tracking-[-0.08em]" style={{ fontFamily: font.cssFamily }} aria-hidden>Aa</span>{font.id === selectedId && <CheckCircle size={22} weight="Filled" aria-label="Seleccionada" />}</span>
      </button>)}
      {(loading || loadingMore) && <div role="status" className="animate-pulse py-5 text-sm text-muted">Cargando fuentes…</div>}
      {!loading && result.error && <div className="py-4 text-sm" role="alert">{result.error}<button type="button" onClick={() => result.page > 0 ? loadNext() : setRetry((value) => value + 1)} className="ml-3 font-semibold underline">Reintentar</button></div>}
      {!loading && !result.error && fonts.length === 0 && <p className="py-8 text-center text-sm text-muted">No encontramos esa fuente.</p>}
      {!loading && result.hasMore && <button type="button" disabled={loadingMore} onClick={loadNext} className="w-full py-4 text-sm font-semibold underline disabled:opacity-40">Cargar más fuentes</button>}
    </div>
  </FullSheetMenu>
}
