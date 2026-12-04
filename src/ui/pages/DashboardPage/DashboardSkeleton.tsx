function SkeletonBlock({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-xl bg-neutral ${className}`} />
}

export function DashboardSkeleton() {
  return (
    <main className="min-h-screen bg-paper pb-24 text-ink md:pb-8" aria-label="Cargando inicio" role="status">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-10">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <SkeletonBlock className="h-10 w-10 rounded-xl" />
            <div className="space-y-2">
              <SkeletonBlock className="h-3 w-16" />
              <SkeletonBlock className="h-5 w-32" />
            </div>
          </div>
          <SkeletonBlock className="h-10 w-10 rounded-full" />
        </header>
        <section className="mt-8 space-y-3">
          <SkeletonBlock className="h-4 w-48" />
          <SkeletonBlock className="h-10 w-72" />
          <SkeletonBlock className="h-4 w-80" />
        </section>
        <section className="mt-6 rounded-3xl bg-neutral p-4 sm:p-6">
          <div className="grid grid-cols-2 gap-3">
            <SkeletonBlock className="aspect-[3/4] rounded-2xl bg-paper" />
            <SkeletonBlock className="aspect-[3/4] rounded-2xl bg-paper" />
          </div>
          <SkeletonBlock className="mt-5 h-8 w-56 bg-paper" />
          <SkeletonBlock className="mt-3 h-4 w-72 bg-paper" />
          <SkeletonBlock className="mt-5 h-12 w-full max-w-md bg-paper" />
        </section>
        <section className="mt-7">
          <SkeletonBlock className="h-6 w-40" />
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <SkeletonBlock className="h-24 rounded-2xl" />
            <SkeletonBlock className="h-24 rounded-2xl" />
          </div>
        </section>
      </div>
    </main>
  )
}
