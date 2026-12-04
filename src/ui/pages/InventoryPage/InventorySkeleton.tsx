function SkeletonBlock({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-xl bg-neutral ${className}`} />
}

export function InventorySkeleton() {
  return (
    <main className="min-h-screen overflow-hidden bg-paper px-4 pb-0 pt-5 text-ink sm:px-8 sm:pt-8" aria-label="Cargando productos y servicios" role="status">
      <div className="mx-auto flex h-full max-w-5xl flex-col">
        <header className="flex items-center gap-4">
          <SkeletonBlock className="h-12 w-12" />
          <SkeletonBlock className="h-7 w-56" />
        </header>
        <SkeletonBlock className="mt-6 h-11 w-full rounded-2xl" />
        <div className="mt-3 flex gap-2">
          <SkeletonBlock className="h-7 w-14 rounded-full" />
          <SkeletonBlock className="h-7 w-20 rounded-full" />
          <SkeletonBlock className="h-7 w-20 rounded-full" />
        </div>
        <div className="mt-6 space-y-6">
          {Array.from({ length: 3 }, (_, groupIndex) => (
            <section key={groupIndex}>
              <SkeletonBlock className="h-12 w-full rounded-2xl" />
              <div className="divide-y divide-border">
                {Array.from({ length: 2 }, (_, itemIndex) => (
                  <div key={itemIndex} className="flex items-center gap-3 py-4">
                    <SkeletonBlock className="h-14 w-14 shrink-0 rounded-2xl" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <SkeletonBlock className="h-4 w-40" />
                      <SkeletonBlock className="h-3 w-56" />
                    </div>
                    <SkeletonBlock className="h-4 w-14" />
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}
