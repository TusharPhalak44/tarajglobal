import { useState, useEffect, useCallback } from 'react'

const STORAGE_KEY = 'taraj_antigravity_mode'

/**
 * Hook to manage the festive Anti-Gravity Mode state with localStorage persistence.
 * Also supports pausing/resuming particle & levitation animations in place.
 */
export function useAntiGravityMode() {
  const [enabled, setEnabled] = useState(() => {
    if (typeof window === 'undefined') return true
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (saved === 'false') return false
      if (saved === 'true') return true
      return true
    } catch {
      return true
    }
  })

  const [paused, setPaused] = useState(false)

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(enabled))
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [enabled])

  const toggleEnabled = useCallback(() => {
    setEnabled((prev) => !prev)
  }, [])

  const togglePaused = useCallback(() => {
    setPaused((prev) => !prev)
  }, [])

  return {
    enabled,
    paused,
    toggleEnabled,
    togglePaused,
  }
}

