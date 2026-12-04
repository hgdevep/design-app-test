import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Logout, X } from 'reicon-react'

type UserMenuSheetProps = {
  onClose: () => void
  onSignOut: () => Promise<void>
}

export function UserMenuSheet({ onClose, onSignOut }: UserMenuSheetProps) {
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSigningOut) onClose()
    }

    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isSigningOut, onClose])

  const handleSignOut = async () => {
    setIsSigningOut(true)
    setError(null)
    try {
      await onSignOut()
    } catch (signOutError: unknown) {
      setError(signOutError instanceof Error ? signOutError.message : 'No se pudo cerrar la sesión')
      setIsSigningOut(false)
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-30 flex items-end bg-ink/40" role="presentation" onClick={() => !isSigningOut && onClose()}>
      <section
        className="sheet-enter w-full rounded-t-3xl bg-paper px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-3 shadow-2xl sm:mx-auto sm:max-w-lg"
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-menu-sheet-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto h-1.5 w-12 rounded-full bg-border" />
        <header className="mt-4 flex items-center justify-between">
          <h2 id="user-menu-sheet-title" className="text-xl font-bold tracking-[-0.03em]">Mi cuenta</h2>
          <button type="button" onClick={onClose} disabled={isSigningOut} className="rounded-full border border-ink/30 p-2 transition hover:bg-neutral disabled:opacity-40" aria-label="Cerrar">
            <X size={21} weight="Outline" aria-hidden />
          </button>
        </header>

        <div className="mt-5">
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={isSigningOut}
            className="flex w-full items-center gap-3 rounded-2xl border border-border px-4 py-4 text-left text-sm font-semibold text-ink transition hover:bg-neutral disabled:cursor-wait disabled:opacity-50"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral">
              <Logout size={19} weight="Outline" aria-hidden />
            </span>
            <span>{isSigningOut ? 'Cerrando sesión…' : 'Salir de mi cuenta'}</span>
          </button>
          {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
        </div>
      </section>
    </div>,
    document.body,
  )
}
