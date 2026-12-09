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
  const [loadedKey, setLoadedKey] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled || loadedKey === cacheKey) return

    let isMounted = true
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

    return () => {
      isMounted = false
    }
  }, [cacheKey, enabled, loadedKey])

  const updateData = (value: T | null) => {
    setData(value)
    setError(null)
    setLoadedKey(cacheKey)
  }

  return {
    // Do not expose a previous design/business while the key is changing or
    // being refreshed. Disabled requests must not keep a screen loading.
    data: loadedKey === cacheKey ? data : null,
    error: loadedKey === cacheKey ? error : null,
    isLoading: enabled && loadedKey !== cacheKey,
    refetch: () => {
      setLoadedKey(null)
    },
    setData: updateData,
  }
}
