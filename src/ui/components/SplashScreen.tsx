export function SplashScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-ink text-paper" aria-label="Cargando Design">
      <div className="flex flex-col items-center">
        <span className="font-display text-3xl font-bold tracking-[-0.05em]">
          design<span className="text-acid-green">.</span>
        </span>
        <span className="mt-5 h-1.5 w-16 overflow-hidden rounded-full bg-paper/20">
          <span className="block h-full w-1/2 animate-pulse rounded-full bg-acid-green" />
        </span>
      </div>
    </main>
  )
}
