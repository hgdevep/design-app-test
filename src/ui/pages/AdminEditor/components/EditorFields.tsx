import { useState } from 'react'

/** Commit on blur/Enter, not on every keystroke (one undo step per edit). */
export function EditorField({ label, value, onChange, type = 'text', min, max, step, multiline = false, disabled = false, id, allowEmpty = false, integer = false }: {
  label: string; value: string | number; onChange: (value: string) => void
  type?: string; min?: number; max?: number; step?: number
  multiline?: boolean; disabled?: boolean; id?: string
  allowEmpty?: boolean
  integer?: boolean
}) {
  const [draft, setDraft] = useState(String(value))
  const [previousValue, setPreviousValue] = useState(String(value))
  if (previousValue !== String(value)) {
    setPreviousValue(String(value))
    setDraft(String(value))
  }
  const commit = () => {
    if (allowEmpty && !draft.trim()) { if (String(value) !== '') onChange(''); return }
    if (type === 'number' && (!draft.trim() || !Number.isFinite(Number(draft)) || (integer && !Number.isInteger(Number(draft))) || (min !== undefined && Number(draft) < min) || (max !== undefined && Number(draft) > max))) {
      setDraft(String(value))
      return
    }
    if (draft !== String(value)) onChange(draft)
  }
  return <label className="ae-field"><span>{label}</span>{multiline
    ? <textarea id={id} value={draft} disabled={disabled} onChange={(event) => setDraft(event.target.value)} onBlur={commit} rows={3} />
    : <input id={id} type={type} min={min} max={max} step={step} value={draft} disabled={disabled} onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />}</label>
}

export function JsonField({ label, value, onApply, rows = 10 }: { label: string; value: unknown; onApply: (value: unknown) => void; rows?: number }) {
  const serialized = JSON.stringify(value, null, 2)
  const [text, setText] = useState(serialized)
  const [error, setError] = useState('')
  const [previousValue, setPreviousValue] = useState(serialized)
  if (previousValue !== serialized) {
    setPreviousValue(serialized)
    setText(serialized)
    setError('')
  }
  return <div className="ae-json-field"><label className="ae-field"><span>{label}</span><textarea spellCheck={false} rows={rows} value={text} onChange={(event) => setText(event.target.value)} /></label>
    {error && <p role="alert" className="ae-error">{error}</p>}
    <button type="button" onClick={() => {
      try { onApply(JSON.parse(text)); setError('') } catch (cause) { setError(cause instanceof Error ? cause.message : 'JSON inválido.') }
    }}>Aplicar JSON</button></div>
}
