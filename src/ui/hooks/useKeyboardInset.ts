import { useEffect } from 'react'

/**
 * Keeps fixed mobile actions above the part of the viewport covered by the
 * on-screen keyboard. On browsers that resize the visual viewport, the inset
 * remains zero and the fixed action follows that resized viewport naturally.
 */
export function useKeyboardInset() {
  useEffect(() => {
    const visualViewport = window.visualViewport
    if (!visualViewport) return

    const updateInset = () => {
      const keyboardInset = Math.max(0, window.innerHeight - visualViewport.height - visualViewport.offsetTop)
      document.documentElement.style.setProperty('--keyboard-offset', `${keyboardInset}px`)
    }

    updateInset()
    visualViewport.addEventListener('resize', updateInset)
    visualViewport.addEventListener('scroll', updateInset)
    window.addEventListener('resize', updateInset)

    return () => {
      visualViewport.removeEventListener('resize', updateInset)
      visualViewport.removeEventListener('scroll', updateInset)
      window.removeEventListener('resize', updateInset)
      document.documentElement.style.removeProperty('--keyboard-offset')
    }
  }, [])
}
