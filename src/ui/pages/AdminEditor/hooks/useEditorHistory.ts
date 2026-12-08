import { useCallback, useState } from 'react'
import type { TemplateDocument } from '@/data/entities/DesignTemplate'
import { fitTemplateBackground } from '@/helpers/templateDocument'

export function useEditorHistory() {
  const [state, setState] = useState<{ past: TemplateDocument[]; present: TemplateDocument | null; future: TemplateDocument[] }>({ past: [], present: null, future: [] })
  const reset = useCallback((document: TemplateDocument) => {
    setState({ past: [], present: fitTemplateBackground(structuredClone(document)), future: [] })
  }, [])
  const commit = useCallback((update: TemplateDocument | ((document: TemplateDocument) => TemplateDocument)) => {
    setState((current) => {
      if (!current.present) return current
      const next = fitTemplateBackground(typeof update === 'function' ? update(current.present) : update)
      if (JSON.stringify(next) === JSON.stringify(current.present)) return current
      return { past: [...current.past.slice(-59), current.present], present: next, future: [] }
    })
  }, [])
  const undo = useCallback(() => setState((current) => {
    const previous = current.past.at(-1)
    return previous && current.present ? { past: current.past.slice(0, -1), present: previous, future: [current.present, ...current.future] } : current
  }), [])
  const redo = useCallback(() => setState((current) => {
    const next = current.future[0]
    return next && current.present ? { past: [...current.past, current.present], present: next, future: current.future.slice(1) } : current
  }), [])
  const clear = useCallback(() => setState({ past: [], present: null, future: [] }), [])
  return { document: state.present, commit, reset, clear, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 }
}
