import { useEffect, useState } from 'react'

type UseFetchOptions = {
  enabled?: boolean
  cacheKey: string
}

type UseFetchResult<T> = {
  data: T | null
  error: Error | null
  isLoading: boolean
  refetch: () => void
  setData: (data: T | null) => void
}

/**
 * Executes a use case only when the owning screen enables it.
 * The cache key keeps data alive while navigating between screens and
 * invalidates it when the authenticated user changes.
 */
export function useFetch<T>(fetcher: () => Promise<T>, { enabled = true, cacheKey }: UseFetchOptions): UseFetchResult<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [loadedKey, setLoadedKey] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled || loadedKey === cacheKey) return

    let isMounted = true
    setIsLoading(true)
    setError(null)
    void fetcher()
      .then((result) => {
        if (!isMounted) return
        setData(result)
        setLoadedKey(cacheKey)
      })
      .catch((fetchError: unknown) => {
        if (!isMounted) return
        setError(fetchError instanceof Error ? fetchError : new Error('No se pudieron cargar los datos'))
        setLoadedKey(cacheKey)
      })
      .finally(() => {
        if (isMounted) setIsLoading(false)
      })

    return () => {
      isMounted = false
    }
  }, [cacheKey, enabled, loadedKey])

  return {
    data,
    error,
    isLoading,
    refetch: () => {
      setLoadedKey(null)
    },
    setData,
  }
}
