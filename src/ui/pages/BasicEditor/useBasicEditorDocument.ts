import { useCallback, useEffect, useRef, useState } from 'react'
import type { TemplateDocument } from '@/data/entities/DesignTemplate'
import { createDocumentSaveQueue } from '@/helpers/documentSaveQueue'
import { useDebounce } from '@/ui/hooks/useDebounce'

export function useBasicEditorDocument(initial: TemplateDocument, onSave: (document: TemplateDocument) => Promise<void>) {
  const [document, setDocument] = useState(initial)
  const latest = useRef(initial)
  const callback = useRef(onSave)
  const mounted = useRef(false)
  const closing = useRef(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [savedKey, setSavedKey] = useState(() => JSON.stringify(initial))
  const saved = useRef(savedKey)
  useEffect(() => { callback.current = onSave }, [onSave])
  const persist = useCallback(async (snapshot: TemplateDocument) => {
    if (mounted.current) { setSaving(true); setError('') }
    try { await callback.current(snapshot) }
    finally { if (mounted.current) setSaving(false) }
  }, [])
  const [writer] = useState(() => createDocumentSaveQueue(initial))
  const write = useCallback(async (snapshot: TemplateDocument) => {
    try {
      await writer.save(snapshot, persist)
      saved.current = JSON.stringify(snapshot)
      if (mounted.current) { setSavedKey(saved.current); setError('') }
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : 'No se pudo guardar el diseño.')
      throw cause
    }
  }, [writer, persist])
  const debounced = useDebounce(document, 600)
  useEffect(() => {
    if (closing.current || debounced !== latest.current) return
    void write(debounced).catch(() => undefined)
  }, [debounced, write])
  useEffect(() => {
    mounted.current = true
    const warn = (event: BeforeUnloadEvent) => {
      if (JSON.stringify(latest.current) === saved.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      mounted.current = false
      window.removeEventListener('beforeunload', warn)
      // Also flush when browser navigation unmounts the editor during debounce.
      void write(latest.current).catch(() => undefined)
    }
  }, [write])

  return {
    document, saving, error,
    pending: JSON.stringify(document) !== savedKey,
    change: (next: TemplateDocument) => {
      if (closing.current) return
      latest.current = next
      setDocument(next)
    },
    retry: () => write(latest.current),
    flush: async (leaving = true) => {
      closing.current = true
      try { await write(latest.current); if (!leaving) closing.current = false }
      catch (cause) { closing.current = false; throw cause }
    },
  }
}
