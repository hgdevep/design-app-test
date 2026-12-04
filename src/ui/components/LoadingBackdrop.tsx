export function LoadingBackdrop({ label = 'Cargando' }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85" role="status" aria-live="polite" aria-label={label}>
      <span className="h-11 w-11 animate-spin rounded-full border-4 border-white/25 border-t-acid-green" aria-hidden />
    </div>
  )
}
