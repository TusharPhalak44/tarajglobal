/**
 * Single master switch for the 3D Christmas overlay.
 * Set to `false` to disable the entire feature.
 */
export const CHRISTMAS_ENABLED = false

/**
 * Determine whether the 3D Christmas overlay should be active.
 * - Respects master switch `CHRISTMAS_ENABLED`
 * - Respects `prefers-reduced-motion: reduce`
 * - Supports `?xmas=1` (force on) and `?xmas=0` (force off)
 * - Otherwise active from 1 December to 6 January (inclusive)
 */
export function isChristmasActive() {
  if (!CHRISTMAS_ENABLED || typeof window === 'undefined') return false

  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return false
    }

    const params = new URLSearchParams(window.location.search)
    const override = params.get('xmas')
    if (override === '0') return false
    if (override === '1') return true

    const now = new Date()
    const month = now.getMonth() // 0 = Jan, 11 = Dec
    const day = now.getDate()
    return (month === 11 && day >= 1) || (month === 0 && day <= 6)
  } catch {
    return false
  }
}
