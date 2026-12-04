type BusinessProfileSkeletonProps = {
  variant: 'profile' | 'edit'
}

function SkeletonBlock({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-xl bg-neutral ${className}`} />
}

export function BusinessProfileSkeleton({ variant }: BusinessProfileSkeletonProps) {
  if (variant === 'profile') {
    return (
      <main className="min-h-screen bg-paper pb-8 text-ink" aria-label="Cargando negocio" role="status">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-10">
          <header className="flex items-center gap-4">
            <SkeletonBlock className="h-12 w-12" />
            <SkeletonBlock className="h-7 w-36" />
          </header>
          <section className="mt-4 rounded-3xl bg-neutral p-4 sm:p-5">
            <div className="flex items-center gap-3">
              <SkeletonBlock className="h-16 w-16 shrink-0 rounded-2xl bg-paper" />
              <div className="min-w-0 flex-1 space-y-2">
                <SkeletonBlock className="h-6 w-44 bg-paper" />
                <SkeletonBlock className="h-4 w-56 bg-paper" />
              </div>
            </div>
            <SkeletonBlock className="mt-3 h-12 w-full rounded-xl bg-paper" />
          </section>
          <section className="mt-6">
            <div className="flex items-center justify-between">
              <SkeletonBlock className="h-7 w-44" />
              <SkeletonBlock className="h-8 w-8 rounded-lg" />
            </div>
            <SkeletonBlock className="mt-2 h-4 w-64" />
            <SkeletonCard />
            <SkeletonCard />
          </section>
          <section className="mt-6">
            <SkeletonBlock className="h-7 w-52" />
            <div className="mt-2 divide-y divide-border">
              {Array.from({ length: 4 }, (_, index) => <SkeletonRow key={index} />)}
            </div>
          </section>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-paper px-4 pb-8 pt-5 text-ink sm:px-8 sm:pt-8" aria-label="Cargando formulario" role="status">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between">
          <SkeletonBlock className="h-12 w-12" />
          <SkeletonBlock className="h-4 w-20" />
        </header>
        <SkeletonBlock className="mt-4 h-1 w-full rounded-full" />
        <section className="mt-8">
          <SkeletonBlock className="h-10 w-72" />
          <SkeletonBlock className="mt-3 h-4 w-80" />
          <div className="mt-7 space-y-5">
            <SkeletonField />
            <SkeletonField />
            <SkeletonField />
            <SkeletonField className="h-24" />
          </div>
        </section>
        <SkeletonBlock className="mt-8 h-14 w-full rounded-xl bg-ink/15" />
      </div>
    </main>
  )
}

function SkeletonCard() {
  return (
    <section className="mt-4 rounded-2xl border border-border p-3">
      <div className="mb-3 flex items-center justify-between">
        <SkeletonBlock className="h-5 w-28" />
        <SkeletonBlock className="h-9 w-16 rounded-full" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <SkeletonBlock className="aspect-square rounded-xl" />
        <SkeletonBlock className="aspect-square rounded-xl" />
        <SkeletonBlock className="aspect-square rounded-xl" />
      </div>
    </section>
  )
}

function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 py-4">
      <SkeletonBlock className="h-11 w-11 shrink-0" />
      <div className="min-w-0 flex-1 space-y-2">
        <SkeletonBlock className="h-5 w-40" />
        <SkeletonBlock className="h-3 w-56" />
      </div>
      <SkeletonBlock className="h-5 w-5 rounded-full" />
    </div>
  )
}

function SkeletonField({ className = '' }: { className?: string }) {
  return (
    <div className="space-y-2">
      <SkeletonBlock className="h-4 w-36" />
      <SkeletonBlock className={`h-14 w-full rounded-xl ${className}`} />
    </div>
  )
}
