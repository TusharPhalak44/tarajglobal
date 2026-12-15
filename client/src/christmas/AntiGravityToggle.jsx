import React from 'react'
import { Snowflake, Pause, Play } from 'lucide-react'

/**
 * Interactive bottom-left glassmorphic control pill for Anti-Gravity Mode.
 * Allows toggling the festive zero-gravity overlay on/off and pausing/resuming motion.
 */
export default function AntiGravityToggle({ enabled, paused, onToggleEnabled, onTogglePaused }) {
  return (
    <div
      className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-40 pointer-events-auto select-none"
      role="region"
      aria-label="Anti-Gravity Mode Controls"
    >
      {/* Subtle cyan halo ring floating just above the pill */}
      <div
        aria-hidden="true"
        className={`mx-auto mb-1.5 h-2.5 w-24 rounded-full border border-[#38BDF8]/50 bg-[#0EA5E9]/15 blur-[1px] transition-opacity duration-500 ${
          enabled ? 'opacity-90 animate-pulse' : 'opacity-20'
        }`}
        style={{
          boxShadow: enabled ? '0 0 14px rgba(14, 165, 233, 0.55)' : 'none',
        }}
      />

      {/* Glassmorphic Pill */}
      <div className="flex items-center gap-2.5 rounded-full border border-white/15 bg-[#090E1B]/85 px-3.5 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.65)] backdrop-blur-xl">
        {/* Left cyan snowflake icon + label */}
        <div className="flex items-center gap-2">
          <Snowflake
            className={`h-4 w-4 transition-colors duration-300 ${
              enabled ? 'text-[#38BDF8]' : 'text-slate-400'
            }`}
            style={
              enabled && !paused
                ? { animation: 'tg-spin-slow 12s linear infinite' }
                : undefined
            }
          />
          <span className="font-mono text-[11px] sm:text-xs font-semibold tracking-wide text-slate-200 whitespace-nowrap">
            Anti-Gravity Mode{' '}
            <span className={enabled ? 'text-[#38BDF8]' : 'text-slate-400'}>
              [{enabled ? 'On' : 'Off'}]
            </span>
          </span>
        </div>

        {/* Divider */}
        <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />

        {/* Pause / Play button */}
        <button
          type="button"
          onClick={onTogglePaused}
          disabled={!enabled}
          aria-label={paused ? 'Resume particle motion' : 'Pause particle motion'}
          title={paused ? 'Resume motion' : 'Pause motion'}
          className={`flex h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-200 transition-all duration-200 ${
            enabled
              ? 'hover:border-[#38BDF8]/50 hover:bg-[#0EA5E9]/20 hover:text-white cursor-pointer'
              : 'opacity-40 cursor-not-allowed'
          }`}
        >
          {paused ? <Play className="h-3 w-3 fill-current" /> : <Pause className="h-3 w-3" />}
        </button>

        {/* Cyan toggle switch (#0EA5E9) */}
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Toggle Anti-Gravity Mode"
          onClick={onToggleEnabled}
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
            enabled
              ? 'border-[#38BDF8]/60 bg-[#0EA5E9] shadow-[0_0_12px_rgba(14,165,233,0.6)]'
              : 'border-white/20 bg-slate-700/80'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-300 ${
              enabled ? 'translate-x-4' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>
    </div>
  )
}

