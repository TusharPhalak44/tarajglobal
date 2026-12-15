import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { CHRISTMAS_ENABLED, isChristmasActive } from './config'

export default function ChristmasLoader() {
  const { pathname } = useLocation()
  const controllerRef = useRef(null)
  const pathnameRef = useRef(pathname)
  pathnameRef.current = pathname

  useEffect(() => {
    if (controllerRef.current && typeof controllerRef.current.setRoute === 'function') {
      controllerRef.current.setRoute(pathname)
    }
  }, [pathname])

  useEffect(() => {
    if (!CHRISTMAS_ENABLED || !isChristmasActive()) return

    let cancelled = false
    let idleId = null
    let timeoutId = null

    const scheduleInit = () => {
      if (cancelled) return

      const start = () => {
        if (cancelled || controllerRef.current) return
        import('./ChristmasScene')
          .then(({ mountChristmasScene }) => {
            if (cancelled || controllerRef.current) return
            const ctrl = mountChristmasScene(pathnameRef.current)
            if (ctrl) {
              controllerRef.current = ctrl
            }
          })
          .catch(() => {
            // Fail silently if WebGL or Three.js fails
          })
      }

      if (typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(start, { timeout: 1500 })
      } else {
        timeoutId = window.setTimeout(start, 120)
      }
    }

    if (document.readyState === 'complete') {
      scheduleInit()
    } else {
      window.addEventListener('load', scheduleInit, { once: true })
    }

    return () => {
      cancelled = true
      window.removeEventListener('load', scheduleInit)
      if (idleId !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId)
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId)
      }
      if (controllerRef.current) {
        try {
          controllerRef.current.destroy()
        } catch {
          // ignore cleanup errors
        }
        controllerRef.current = null
      }
    }
  }, [])

  return null
}
