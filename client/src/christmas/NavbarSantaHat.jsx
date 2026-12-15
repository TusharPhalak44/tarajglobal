import React from 'react'

/**
 * Crisp, sharp-textured animated Santa's cap tilted neatly over the top-right corner
 * of the TG logo mark. Strictly pointer-events-none and absolutely positioned.
 */
export default function NavbarSantaHat() {
  return (
    <>
      <style>{`
        @keyframes tg-santa-cap-bob {
          0%, 100% { transform: rotate(16deg) translate3d(0, 0, 0); }
          50% { transform: rotate(19deg) translate3d(0, -1.5px, 0); }
        }
      `}</style>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-3 -right-2.5 z-20 w-7 h-7 sm:w-8 sm:h-8 select-none drop-shadow-[0_3px_6px_rgba(0,0,0,0.75)]"
        style={{
          animation: 'tg-santa-cap-bob 3.6s ease-in-out infinite',
        }}
      >
        <svg
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-full h-full"
        >
          <defs>
            <linearGradient id="tgSantaHatRed" x1="8" y1="8" x2="38" y2="32" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF3B3B" />
              <stop offset="50%" stopColor="#DC2626" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </linearGradient>
            <linearGradient id="tgSantaHatFur" x1="6" y1="29" x2="38" y2="37" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="65%" stopColor="#F1F5F9" />
              <stop offset="100%" stopColor="#CBD5E1" />
            </linearGradient>
          </defs>
          {/* Hat main red cone with sharp edge */}
          <path
            d="M9 31C11 18.5 18.5 9.5 29.5 8.5C34.5 8 38.5 11.5 39.5 16.5C35.5 15.5 32.5 17.5 30.5 20.5C29.5 23.5 31.5 27.5 35.5 31H9Z"
            fill="url(#tgSantaHatRed)"
            stroke="#450A0A"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* Crisp highlight & fold */}
          <path
            d="M14.5 27C16.8 18 22 12.8 28.5 11.8"
            stroke="#FCA5A5"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path
            d="M23 29C24.5 23.5 27 19.5 30 18"
            stroke="#7F1D1D"
            strokeWidth="1.1"
            strokeLinecap="round"
            opacity="0.6"
          />
          {/* Fluffy white trim with sharp edge */}
          <rect
            x="6.5"
            y="29"
            width="30"
            height="7.5"
            rx="3.75"
            fill="url(#tgSantaHatFur)"
            stroke="#94A3B8"
            strokeWidth="0.7"
          />
          {/* Pom-pom */}
          <circle cx="38.8" cy="18.2" r="4.3" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.7" />
          <circle cx="37.6" cy="17" r="1.4" fill="#FFFFFF" opacity="0.9" />
        </svg>
      </span>
    </>
  )
}

