import React, { useEffect, useRef } from 'react'

const SNOWFLAKES = [
  { id: 'sf-1', left: '6%', top: '18%', size: 18, color: '#38BDF8', delay: '0s', duration: '14s' },
  { id: 'sf-2', left: '14%', top: '62%', size: 14, color: '#F59E0B', delay: '-3s', duration: '17s' },
  { id: 'sf-3', left: '24%', top: '30%', size: 22, color: '#E2E8F0', delay: '-6s', duration: '16s' },
  { id: 'sf-4', left: '36%', top: '76%', size: 15, color: '#38BDF8', delay: '-2s', duration: '13s' },
  { id: 'sf-5', left: '48%', top: '20%', size: 16, color: '#F59E0B', delay: '-8s', duration: '18s' },
  { id: 'sf-6', left: '58%', top: '68%', size: 20, color: '#38BDF8', delay: '-4s', duration: '15s' },
  { id: 'sf-7', left: '72%', top: '16%', size: 14, color: '#E2E8F0', delay: '-7s', duration: '16s' },
  { id: 'sf-8', left: '84%', top: '44%', size: 22, color: '#F59E0B', delay: '-1s', duration: '19s' },
  { id: 'sf-9', left: '92%', top: '72%', size: 16, color: '#38BDF8', delay: '-5s', duration: '14s' },
  { id: 'sf-10', left: '42%', top: '48%', size: 12, color: '#E2E8F0', delay: '-9s', duration: '15s' },
  { id: 'sf-11', left: '10%', top: '40%', size: 14, color: '#E2E8F0', delay: '-1.5s', duration: '12s' },
  { id: 'sf-12', left: '18%', top: '82%', size: 18, color: '#38BDF8', delay: '-4.5s', duration: '15s' },
  { id: 'sf-13', left: '28%', top: '12%', size: 13, color: '#F59E0B', delay: '-7.5s', duration: '16s' },
  { id: 'sf-14', left: '33%', top: '56%', size: 16, color: '#E2E8F0', delay: '-2.2s', duration: '13s' },
  { id: 'sf-15', left: '53%', top: '84%', size: 15, color: '#38BDF8', delay: '-6.2s', duration: '14s' },
  { id: 'sf-16', left: '64%', top: '34%', size: 19, color: '#E2E8F0', delay: '-3.8s', duration: '17s' },
  { id: 'sf-17', left: '69%', top: '78%', size: 13, color: '#F59E0B', delay: '-8.4s', duration: '15s' },
  { id: 'sf-18', left: '79%', top: '24%', size: 17, color: '#38BDF8', delay: '-0.8s', duration: '13s' },
  { id: 'sf-19', left: '88%', top: '58%', size: 14, color: '#E2E8F0', delay: '-5.5s', duration: '16s' },
  { id: 'sf-20', left: '95%', top: '28%', size: 15, color: '#38BDF8', delay: '-9.2s', duration: '14s' },
]

const SNOW_CHUNKS = [
  { id: 'sc-1', left: '8%', size: 6, delay: '0s', duration: '7s' },
  { id: 'sc-2', left: '19%', size: 4, delay: '-2s', duration: '9s' },
  { id: 'sc-3', left: '31%', size: 7, delay: '-4s', duration: '8s' },
  { id: 'sc-4', left: '46%', size: 5, delay: '-1s', duration: '7.5s' },
  { id: 'sc-5', left: '62%', size: 6, delay: '-3.5s', duration: '8.5s' },
  { id: 'sc-6', left: '77%', size: 4, delay: '-5s', duration: '9.5s' },
  { id: 'sc-7', left: '89%', size: 7, delay: '-2.5s', duration: '7.8s' },
  { id: 'sc-8', left: '14%', size: 5, delay: '-1.8s', duration: '6.8s' },
  { id: 'sc-9', left: '25%', size: 4, delay: '-4.2s', duration: '8.2s' },
  { id: 'sc-10', left: '39%', size: 6, delay: '-0.6s', duration: '7.2s' },
  { id: 'sc-11', left: '54%', size: 5, delay: '-3.1s', duration: '8.8s' },
  { id: 'sc-12', left: '68%', size: 6, delay: '-5.6s', duration: '7.4s' },
  { id: 'sc-13', left: '83%', size: 4, delay: '-2.9s', duration: '9.1s' },
  { id: 'sc-14', left: '94%', size: 5, delay: '-4.7s', duration: '7.6s' },
]

// Dense continuous snowfall particles across the hero
const FALLING_SNOW = Array.from({ length: 64 }, (_, i) => ({
  id: `fs-${i}`,
  left: `${((i * 17 + 7) % 98) + 1}%`,
  size: (i % 4) + 2.5,
  delay: `${-((i * 0.73) % 10).toFixed(2)}s`,
  duration: `${5.5 + (i % 6) * 1.1}s`,
  opacity: 0.45 + (i % 4) * 0.14,
}))

function GeometricSnowflake({ size, color }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ filter: `drop-shadow(0 0 6px ${color}88)` }}
    >
      <path
        d="M12 2V22M2 12H22M4.93 4.93L19.07 19.07M19.07 4.93L4.93 19.07"
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M9.5 4.5L12 7L14.5 4.5M9.5 19.5L12 17L14.5 19.5M4.5 9.5L7 12L4.5 14.5M19.5 9.5L17 12L19.5 14.5"
        stroke={color}
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Isolated, non-blocking Christmas & Anti-Gravity overlay for the Hero section.
 * Strictly pointer-events: none; uses GPU-accelerated transform & opacity only.
 */
export default function ChristmasAntiGravityOverlay({ enabled, paused }) {
  const playState = paused ? 'paused' : 'running'
  const snowVideoRef = useRef(null)
  const santaVideoRef = useRef(null)
  const santaBoxRef = useRef(null)

  const dragStateRef = useRef({
    active: false,
    longPressed: false,
    timerId: null,
    rafId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    originX: 0,
    originY: 0,
    x: 0,
    y: 0,
    facing: 1,
    tilt: 0,
    spin: 0,
  })

  const applySantaTransform = () => {
    const el = santaBoxRef.current
    if (!el) return
    const ds = dragStateRef.current
    el.style.transform = `translate3d(${ds.x}px, ${ds.y}px, 0) rotate(${ds.spin + ds.tilt}deg) scaleX(${ds.facing})`
  }

  const handleSantaPointerDown = (e) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const ds = dragStateRef.current
    ds.active = true
    ds.longPressed = false
    ds.startX = e.clientX
    ds.startY = e.clientY
    ds.lastX = e.clientX
    ds.lastY = e.clientY
    ds.originX = ds.x
    ds.originY = ds.y

    if (ds.timerId) window.clearTimeout(ds.timerId)
    ds.timerId = window.setTimeout(() => {
      if (!ds.active) return
      ds.longPressed = true
      ds.spin += 360
      if (santaBoxRef.current) {
        santaBoxRef.current.style.cursor = 'grabbing'
        santaBoxRef.current.style.transition = 'transform 0.35s cubic-bezier(0.22, 1, 0.36, 1)'
      }
      applySantaTransform()
    }, 220)
  }

  const handleSantaPointerMove = (e) => {
    const ds = dragStateRef.current
    if (!ds.active) return

    const totalDist = Math.hypot(e.clientX - ds.startX, e.clientY - ds.startY)
    if (!ds.longPressed && totalDist > 6) {
      if (ds.timerId) window.clearTimeout(ds.timerId)
      ds.longPressed = true
      ds.spin += 360
      if (santaBoxRef.current) {
        santaBoxRef.current.style.cursor = 'grabbing'
        santaBoxRef.current.style.transition = 'none'
      }
    }

    if (!ds.longPressed) return

    const dx = e.clientX - ds.lastX
    const dy = e.clientY - ds.lastY
    ds.lastX = e.clientX
    ds.lastY = e.clientY

    ds.x = ds.originX + (e.clientX - ds.startX)
    ds.y = ds.originY + (e.clientY - ds.startY)
    if (Math.abs(dx) > 1.5) {
      ds.facing = dx < 0 ? -1 : 1
    }
    ds.tilt = Math.max(-22, Math.min(22, dy * 1.4))

    if (!ds.rafId) {
      ds.rafId = window.requestAnimationFrame(() => {
        ds.rafId = null
        applySantaTransform()
      })
    }
  }

  const handleSantaPointerUp = (e) => {
    const ds = dragStateRef.current
    if (ds.timerId) {
      window.clearTimeout(ds.timerId)
      ds.timerId = null
    }
    if (ds.rafId) {
      window.cancelAnimationFrame(ds.rafId)
      ds.rafId = null
    }
    ds.active = false
    ds.longPressed = false
    ds.tilt = 0
    if (santaBoxRef.current) {
      santaBoxRef.current.style.cursor = 'grab'
      santaBoxRef.current.style.transition = 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)'
    }
    applySantaTransform()
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    const videos = [snowVideoRef.current, santaVideoRef.current].filter(Boolean)
    videos.forEach((vid) => {
      if (enabled && !paused) {
        vid.play().catch(() => {})
      } else {
        vid.pause()
      }
    })
  }, [enabled, paused])

  return (
    <>
      <style>{`
        @keyframes tg-spin-slow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes tg-drift-up {
          0% { transform: translate3d(0, 24px, 0) rotate(0deg); opacity: 0; }
          15% { opacity: 0.75; }
          85% { opacity: 0.75; }
          100% { transform: translate3d(12px, -90px, 0) rotate(180deg); opacity: 0; }
        }
        @keyframes tg-snow-fall {
          0% { transform: translate3d(0, -10vh, 0); opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { transform: translate3d(22px, 105vh, 0); opacity: 0; }
        }
        @keyframes tg-chunk-rise {
          0% { transform: translate3d(0, 0, 0) scale(0.8); opacity: 0; }
          20% { opacity: 0.85; }
          100% { transform: translate3d(6px, -68px, 0) scale(1.1); opacity: 0; }
        }
        @keyframes tg-hero-levitate {
          0%, 100% { transform: translate3d(0, 0px, 0) rotate(0deg); }
          50% { transform: translate3d(0, -10px, 0) rotate(0.45deg); }
        }
        @keyframes tg-merry-hang {
          0%, 100% { transform: perspective(700px) rotateX(8deg) rotateZ(-1.2deg) translate3d(0, 0px, 0); }
          50% { transform: perspective(700px) rotateX(4deg) rotateZ(1.2deg) translate3d(0, 4px, 0); }
        }
      `}</style>

      {/* Full-screen 100% transparent snow_fall.mp4 video */}
      {enabled && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
          style={{ mixBlendMode: 'screen' }}
        >
          <video
            ref={snowVideoRef}
            src="/snow_fall.mp4"
            autoPlay
            loop
            muted
            playsInline
            className="h-full w-full object-cover"
            style={{
              opacity: 0.45,
              filter: 'contrast(1.3) brightness(0.96)',
              maskImage: 'linear-gradient(to bottom, #000 0%, #000 65%, transparent 90%)',
              WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, #000 65%, transparent 90%)',
            }}
          />
        </div>
      )}

      {/* Bottom-pinned interactive Santa video (long-press to spin & drag anywhere) */}
      {enabled && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed right-2 sm:right-6 bottom-0 z-30 overflow-visible"
          style={{ mixBlendMode: 'screen' }}
        >
          <div
            ref={santaBoxRef}
            onPointerDown={handleSantaPointerDown}
            onPointerMove={handleSantaPointerMove}
            onPointerUp={handleSantaPointerUp}
            onPointerCancel={handleSantaPointerUp}
            title="Long-press & drag Santa anywhere"
            className="pointer-events-auto touch-none select-none w-[220px] sm:w-[320px] lg:w-[400px] cursor-grab"
            style={{
              transition: 'transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
              willChange: 'transform',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
            }}
          >
            <video
              ref={santaVideoRef}
              src="/santa_video.mp4"
              autoPlay
              loop
              muted
              playsInline
              className="w-full h-auto object-contain pointer-events-none"
              style={{
                filter: 'contrast(1.35) brightness(0.96)',
                maskImage: 'radial-gradient(ellipse 80% 74% at 47% 48%, #000 52%, transparent 90%)',
                WebkitMaskImage: 'radial-gradient(ellipse 80% 74% at 47% 48%, #000 52%, transparent 90%)',
              }}
            />
          </div>
        </div>
      )}

      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700 ${enabled ? 'opacity-100' : 'opacity-0'
          }`}
      >
        {/* 1. Floating Neon Snowflakes & Stardust */}
        <div className="absolute inset-0 z-[1]">
          {SNOWFLAKES.map((sf) => (
            <div
              key={sf.id}
              className="absolute"
              style={{
                left: sf.left,
                top: sf.top,
                animation: `tg-drift-up ${sf.duration} linear infinite`,
                animationDelay: sf.delay,
                animationPlayState: playState,
              }}
            >
              <GeometricSnowflake size={sf.size} color={sf.color} />
            </div>
          ))}
        </div>

        {/* 2. Minimal Snow-Gathering Bank at very bottom edge */}
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[21] h-6 sm:h-8 opacity-55">
          <svg
            viewBox="0 0 1440 120"
            preserveAspectRatio="none"
            className="h-full w-full"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id="tgSnowBankTop" x1="0" y1="0" x2="0" y2="120" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.22" />
                <stop offset="45%" stopColor="#94A3B8" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#06090E" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="tgSnowRim" x1="0" y1="0" x2="1440" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.15" />
                <stop offset="50%" stopColor="#F8FAFC" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.15" />
              </linearGradient>
            </defs>
            <path
              d="M0 68C180 34 340 82 540 54C740 26 920 78 1140 48C1290 28 1380 46 1440 58V120H0V68Z"
              fill="url(#tgSnowBankTop)"
            />
            <path
              d="M0 68C180 34 340 82 540 54C740 26 920 78 1140 48C1290 28 1380 46 1440 58"
              stroke="url(#tgSnowRim)"
              strokeWidth="1.5"
              fill="none"
            />
          </svg>

          {/* Levitating snow chunks */}
          {SNOW_CHUNKS.slice(0, 5).map((chunk) => (
            <span
              key={chunk.id}
              className="absolute bottom-3 rounded-full bg-white/80 shadow-[0_0_8px_rgba(56,189,248,0.65)]"
              style={{
                left: chunk.left,
                width: `${chunk.size}px`,
                height: `${chunk.size}px`,
                animation: `tg-chunk-rise ${chunk.duration} ease-in-out infinite`,
                animationDelay: chunk.delay,
                animationPlayState: playState,
              }}
            />
          ))}
        </div>
      </div>
    </>
  )
}

