/** Serialize writes so a slower old request can never overwrite a newer one. */
export function createDocumentSaveQueue<T>(initial: T) {
  let savedKey = JSON.stringify(initial)
  let queue = Promise.resolve()
  return {
    save(value: T, persist: (value: T) => Promise<void>): Promise<void> {
      const snapshot = structuredClone(value)
      const key = JSON.stringify(snapshot)
      queue = queue.catch(() => undefined).then(async () => {
        if (key === savedKey) return
        await persist(snapshot)
        savedKey = key
      })
      return queue
    },
  }
}
