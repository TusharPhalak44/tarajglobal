import React, { useState, useRef, useEffect, useMemo, createContext, useContext } from 'react'
import {
  ComposableMap,
  Geographies,
  Geography,
  Marker,
  Line,
  ZoomableGroup,
} from 'react-simple-maps'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus,
  Minus,
  Compass,
  Locate,
  Maximize,
  Minimize,
  X,
  Globe,
} from 'lucide-react'
import worldGeoJson from './world-110m.json'

const MapContext = createContext({
  zoom: 1,
  darkMode: false,
  activeRegion: 'GLOBAL',
  handleZoomIn: () => {},
  handleZoomOut: () => {},
  handleLocate: () => {},
  containerRef: null,
})

export const useMap = () => useContext(MapContext)

function formatCount(value) {
  const num = Number(value || 0)
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M+`
  if (num >= 1_000) return `${Math.round(num / 1_000)}K+`
  return num.toLocaleString()
}

function isoToFlag(isoCode) {
  if (!isoCode || isoCode.length !== 2) return '🌐'
  return isoCode
    .toUpperCase()
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)))
}

export function Map({
  regions = [],            // from GET /api/audience/metadata -> data.regions
  countries = [],          // from GET /api/audience/metadata -> data.countries
  regionBreakdown = [],    // from POST /api/audience/stats -> data.region_breakdown
  countryBreakdown = [],   // from POST /api/audience/stats -> data.country_breakdown
  activeRegion: propActiveRegion = 'GLOBAL',
  darkMode = false,
  title = 'Interactive Global B2B Grid',
  loading = false,
  children,
  className = '',
  onSelectRegion,
  onSelectCountry,
}) {
  const containerRef = useRef(null)
  const [activeRegion, setActiveRegion] = useState(propActiveRegion || 'GLOBAL')
  const [selectedCountry, setSelectedCountry] = useState(null)
  const [hoveredCountry, setHoveredCountry] = useState(null)

  // Build camera presets & global region hubs from API regions + region_breakdown
  const { globalView, regionHubs, regionByCode } = useMemo(() => {
    const breakdownMap = new globalThis.Map()
    regionBreakdown.forEach((rb) => {
      if (rb.region_code) breakdownMap.set(rb.region_code.toUpperCase(), rb)
      if (rb.region_id) breakdownMap.set(rb.region_id, rb)
    })

    let defaultGlobal = { coordinates: [0, 20], zoom: 1 }
    const byCode = {}
    const hubs = []

    regions.forEach((r) => {
      const code = (r.code || '').toUpperCase()
      const lon = Number(r.lon || 0)
      const lat = Number(r.lat || 0)
      const zoom = Number(r.default_zoom || 1)
      const stats = breakdownMap.get(code) || breakdownMap.get(r.id)

      const entry = {
        ...r,
        code,
        coordinates: [lon, lat],
        zoom: zoom > 0 ? zoom : 1,
        contact_count: Number(stats?.contact_count || 0),
        company_count: Number(stats?.company_count || 0),
        percentage: Number(stats?.percentage || 0),
        countryCount: Array.isArray(r.country_ids) ? r.country_ids.length : 0,
      }

      byCode[code] = entry

      if (code === 'GLOBAL' || r.region_type === 'GLOBAL') {
        defaultGlobal = { coordinates: entry.coordinates, zoom: entry.zoom }
      } else if (lon !== 0 || lat !== 0) {
        hubs.push(entry)
      }
    })

    return { globalView: defaultGlobal, regionHubs: hubs, regionByCode: byCode }
  }, [regions, regionBreakdown])

  const [position, setPosition] = useState(globalView)

  // Sync camera whenever activeRegion prop or API metadata changes
  useEffect(() => {
    const code = (propActiveRegion || 'GLOBAL').toUpperCase()
    setActiveRegion(code)
    const target = code === 'GLOBAL' ? globalView : regionByCode[code] || globalView
    setPosition({ coordinates: target.coordinates, zoom: target.zoom })
    if (code === 'GLOBAL') setSelectedCountry(null)
  }, [propActiveRegion, globalView, regionByCode])

  // Connect active regional hubs with dashed arcs using API coordinates
  const networkArcs = useMemo(() => {
    if (regionHubs.length < 2) return []
    const sorted = [...regionHubs].sort((a, b) => a.coordinates[0] - b.coordinates[0])
    const arcs = sorted.slice(0, -1).map((hub, idx) => ({
      from: hub.coordinates,
      to: sorted[idx + 1].coordinates,
    }))
    if (sorted.length > 2) {
      arcs.push({
        from: sorted[0].coordinates,
        to: sorted[sorted.length - 1].coordinates,
      })
    }
    return arcs
  }, [regionHubs])

  // Merge country_breakdown + metadata countries (for continent & coordinates)
  const apiCountryMarkers = useMemo(() => {
    const metaById = new globalThis.Map()
    const metaByIso = new globalThis.Map()
    countries.forEach((c) => {
      if (c.id) metaById.set(c.id, c)
      if (c.iso_code) metaByIso.set(c.iso_code.toUpperCase(), c)
    })

    return countryBreakdown
      .map((item) => {
        const meta = metaById.get(item.country_id) || metaByIso.get((item.iso_code || '').toUpperCase())
        const lon = Number(item.lon ?? meta?.lon ?? 0)
        const lat = Number(item.lat ?? meta?.lat ?? 0)
        if (lon === 0 && lat === 0) return null

        const iso = (item.iso_code || meta?.iso_code || '').toUpperCase()
        return {
          id: item.country_id || iso,
          iso_code: iso,
          name: item.country_name || meta?.name || iso,
          continent: meta?.continent || '',
          flag: isoToFlag(iso),
          coordinates: [lon, lat],
          contact_count: Number(item.contact_count || 0),
          company_count: Number(item.company_count || 0),
          percentage: Number(item.percentage || 0),
          formattedContacts: formatCount(item.contact_count),
          formattedCompanies: formatCount(item.company_count),
        }
      })
      .filter(Boolean)
  }, [countryBreakdown, countries])

  const isZoomedIn = position.zoom >= 1.4 || activeRegion !== 'GLOBAL'

  // Filter country markers by active region's country_ids from /api/audience/metadata
  const visibleCountryMarkers = useMemo(() => {
    if (!isZoomedIn) return []
    if (activeRegion === 'GLOBAL') return apiCountryMarkers
    const activeMeta = regionByCode[activeRegion]
    if (activeMeta?.country_ids?.length) {
      const allowedIds = new Set(activeMeta.country_ids)
      return apiCountryMarkers.filter((c) => allowedIds.has(c.id))
    }
    return apiCountryMarkers
  }, [isZoomedIn, activeRegion, regionByCode, apiCountryMarkers])

  const handleZoomIn = () => {
    setPosition((pos) => ({ ...pos, zoom: Math.min(pos.zoom * 1.4, 4) }))
  }

  const handleZoomOut = () => {
    setPosition((pos) => {
      const nextZoom = Math.max(pos.zoom / 1.4, 1)
      if (nextZoom <= 1.1) {
        setActiveRegion('GLOBAL')
        setSelectedCountry(null)
        onSelectRegion?.('GLOBAL')
        return globalView
      }
      return { ...pos, zoom: nextZoom }
    })
  }

  const handleLocate = () => {
    setActiveRegion('GLOBAL')
    setPosition(globalView)
    setSelectedCountry(null)
    onSelectRegion?.('GLOBAL')
  }

  const landFill = darkMode ? '#10223D' : '#E0F2FE'
  const landStroke = darkMode ? '#1E3A5F' : '#BAE6FD'
  const landHover = darkMode ? '#1E40AF' : '#BAE6FD'
  const continentTextColor = darkMode ? '#38BDF8' : '#0284C7'
  const pulseColor = '#0AAEEF'
  const pulseAccent = '#F7941D'

  const mapBg = darkMode
    ? 'radial-gradient(circle at 50% 50%, #0B172C 0%, #070D1A 100%)'
    : 'radial-gradient(circle at 50% 50%, #F0F9FF 0%, #E0F2FE 100%)'

  return (
    <MapContext.Provider
      value={{
        zoom: position.zoom,
        darkMode,
        activeRegion,
        handleZoomIn,
        handleZoomOut,
        handleLocate,
        containerRef,
      }}
    >
      <div
        ref={containerRef}
        className={`relative overflow-hidden rounded-3xl border transition-all duration-300 select-none ${
          darkMode
            ? 'border-slate-800 shadow-[0_24px_64px_rgba(0,0,0,0.6)]'
            : 'border-sky-200/80 shadow-[0_16px_48px_rgba(10,174,239,0.08)]'
        } ${className}`}
        style={{ background: mapBg, minHeight: '520px', height: '100%', width: '100%' }}
      >
        {/* Top-Left Badge */}
        <div
          className={`absolute top-4 left-4 z-10 flex items-center gap-2 backdrop-blur-md px-3.5 py-1.5 rounded-2xl border shadow-sm pointer-events-none ${
            darkMode
              ? 'bg-slate-900/90 border-slate-800 text-slate-200'
              : 'bg-white/90 border-sky-200/60 text-slate-800'
          }`}
        >
          <Globe className={`w-4 h-4 text-[#0AAEEF] ${loading ? 'animate-spin' : ''}`} />
          <span className="text-xs font-extrabold tracking-wide uppercase">{title}</span>
        </div>

        {/* Hovered Country Quick Info Pill */}
        <AnimatePresence>
          {hoveredCountry && !selectedCountry && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/90 text-white backdrop-blur-md border border-[#0AAEEF]/40 shadow-lg text-xs pointer-events-none"
            >
              <span>{hoveredCountry.flag}</span>
              <span className="font-bold">{hoveredCountry.name}:</span>
              <span className="text-[#F7941D] font-extrabold font-mono">
                {hoveredCountry.formattedContacts}
              </span>
              <span className="text-slate-400 text-[11px]">
                ({hoveredCountry.formattedCompanies} Accounts)
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* World Vector Map */}
        <ComposableMap
          projection="geoMercator"
          projectionConfig={{ scale: 120, center: [0, 25] }}
          className="w-full h-full min-h-[520px] cursor-grab active:cursor-grabbing"
          style={{ width: '100%', height: '100%' }}
        >
          <ZoomableGroup
            zoom={position.zoom}
            center={position.coordinates}
            onMoveEnd={setPosition}
            minZoom={1}
            maxZoom={5}
          >
            {/* 1. World Geography Polygons */}
            <Geographies geography={worldGeoJson}>
              {({ geographies }) =>
                geographies.map((geo) => (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    fill={landFill}
                    stroke={landStroke}
                    strokeWidth={0.6}
                    style={{
                      default: { outline: 'none' },
                      hover: { fill: landHover, outline: 'none', transition: 'all 250ms' },
                      pressed: { fill: landHover, outline: 'none' },
                    }}
                  />
                ))
              }
            </Geographies>

            {/* 2. Dashed Network Connections between API Region Hubs */}
            {networkArcs.map((arc, i) => (
              <Line
                key={i}
                from={arc.from}
                to={arc.to}
                stroke={darkMode ? 'rgba(10, 174, 239, 0.4)' : 'rgba(2, 132, 199, 0.5)'}
                strokeWidth={1.2}
                strokeDasharray="3 4"
                className="opacity-75"
              />
            ))}

            {/* 3. Global Overview: Dynamic Region Beacons from API */}
            {!isZoomedIn &&
              regionHubs.map((hub) => (
                <Marker
                  key={hub.id || hub.code}
                  coordinates={hub.coordinates}
                  onClick={() => {
                    setActiveRegion(hub.code)
                    setPosition({ coordinates: hub.coordinates, zoom: hub.zoom })
                    onSelectRegion?.(hub.code)
                  }}
                  className="cursor-pointer group"
                >
                  <circle r={16} fill={pulseColor} opacity={0.35} className="animate-ping" />
                  <circle r={9} fill="rgba(10, 174, 239, 0.25)" stroke={pulseColor} strokeWidth={1.5} />
                  <circle r={3.5} fill={pulseColor} />

                  {/* Region Label & API Count */}
                  <text
                    textAnchor="middle"
                    y={22}
                    fill={continentTextColor}
                    fontSize={8.5}
                    fontWeight={800}
                    letterSpacing="0.14em"
                    className="select-none pointer-events-none"
                  >
                    {(hub.name || hub.code).toUpperCase()}
                  </text>

                  {/* API Contact Count or Country Count Badge */}
                  <g transform="translate(0, -13)">
                    <rect
                      x={-16}
                      y={-6.5}
                      width={32}
                      height={13}
                      rx={6.5}
                      fill={darkMode ? '#070E1A' : '#0AAEEF'}
                      stroke="#FFFFFF"
                      strokeWidth={1}
                    />
                    <text
                      textAnchor="middle"
                      y={2.5}
                      fill="#FFFFFF"
                      fontSize={6}
                      fontWeight={800}
                    >
                      {hub.contact_count > 0 ? formatCount(hub.contact_count) : `${hub.countryCount}+`}
                    </text>
                  </g>
                </Marker>
              ))}

            {/* 4. Zoomed-In / Regional View: Dynamic Country Markers from API */}
            {isZoomedIn &&
              visibleCountryMarkers.map((c, index) => {
                const isSelected = selectedCountry?.id === c.id
                const isHovered = hoveredCountry?.id === c.id
                // Show pill labels on top countries by API rank, or when hovered/selected
                const showBadge = index < 15 || isSelected || isHovered
                const badgeText = `${c.iso_code} (${c.formattedContacts})`
                const pillWidth = Math.max(30, badgeText.length * 3.3 + 6)

                return (
                  <Marker
                    key={c.id}
                    coordinates={c.coordinates}
                    onMouseEnter={() => setHoveredCountry(c)}
                    onMouseLeave={() => setHoveredCountry(null)}
                    onClick={() => {
                      setSelectedCountry(c)
                      onSelectCountry?.(c)
                    }}
                    className="cursor-pointer group"
                  >
                    <circle
                      r={isSelected || isHovered ? 14 : 9}
                      fill={isSelected ? pulseAccent : pulseColor}
                      opacity={0.4}
                      className="animate-ping"
                    />
                    <circle
                      r={isSelected || isHovered ? 5.5 : 3.8}
                      fill={isSelected ? pulseAccent : pulseColor}
                      stroke="#FFFFFF"
                      strokeWidth={1.1}
                    />
                    <circle r={1.3} fill="#FFFFFF" />

                    {showBadge && (
                      <g className="select-none pointer-events-none">
                        <line
                          x1={0}
                          y1={0}
                          x2={0}
                          y2={-11}
                          stroke={isSelected ? pulseAccent : pulseColor}
                          strokeWidth={0.6}
                          strokeDasharray="1.5 1.5"
                          opacity={0.7}
                        />
                        <rect
                          x={-pillWidth / 2}
                          y={-19}
                          width={pillWidth}
                          height={8.5}
                          rx={2.5}
                          fill={
                            isSelected
                              ? darkMode ? '#1E293B' : '#FEF3C7'
                              : darkMode ? 'rgba(7, 14, 26, 0.92)' : 'rgba(255, 255, 255, 0.96)'
                          }
                          stroke={isSelected ? pulseAccent : isHovered ? '#0AAEEF' : darkMode ? '#1E3A5F' : '#BAE6FD'}
                          strokeWidth={isSelected || isHovered ? 1 : 0.6}
                        />
                        <text
                          x={0}
                          y={-13.5}
                          textAnchor="middle"
                          fill={darkMode ? '#F1F5F9' : '#0F172A'}
                          fontSize={3.6}
                          fontWeight={700}
                        >
                          {c.iso_code}{' '}
                          <tspan fill={pulseAccent} fontWeight={800}>
                            ({c.formattedContacts})
                          </tspan>
                        </text>
                      </g>
                    )}
                  </Marker>
                )
              })}
          </ZoomableGroup>
        </ComposableMap>

        {/* Selected Country Popup Card */}
        <AnimatePresence>
          {selectedCountry && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 10 }}
              transition={{ duration: 0.2 }}
              className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 rounded-2xl p-6 shadow-[0_24px_60px_rgba(0,0,0,0.25)] border min-w-[270px] max-w-[330px] text-center ${
                darkMode
                  ? 'bg-slate-900/95 border-slate-700 text-slate-100'
                  : 'bg-white border-sky-200 text-slate-900'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedCountry(null)}
                aria-label="Close country details"
                className="absolute top-3 right-3 p-1 rounded-full text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="text-2xl mb-1">{selectedCountry.flag}</div>
              <h4 className="text-xl font-extrabold tracking-tight mb-1">
                {selectedCountry.name}
              </h4>
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#0AAEEF] mb-2">
                {selectedCountry.continent || selectedCountry.iso_code}
              </div>

              <div className="text-4xl font-extrabold bg-gradient-to-r from-[#0AAEEF] to-[#F7941D] bg-clip-text text-transparent font-mono tracking-tight my-2">
                {selectedCountry.formattedContacts}
              </div>

              <div className="text-xs text-slate-400 font-medium">
                {selectedCountry.formattedCompanies} Target Accounts • {selectedCountry.percentage}% Share
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {children}
      </div>
    </MapContext.Provider>
  )
}

export function MapControls({
  position = 'bottom-right',
  showZoom = true,
  showCompass = true,
  showLocate = true,
  showFullscreen = true,
}) {
  const { darkMode, handleZoomIn, handleZoomOut, handleLocate, containerRef } = useMap()
  const [isFullscreen, setIsFullscreen] = useState(false)

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  const toggleFullscreen = () => {
    if (!containerRef?.current) return
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.()
    } else {
      document.exitFullscreen?.()
    }
  }

  const posClasses = {
    'top-right': 'top-4 right-4',
    'top-left': 'top-4 left-4',
    'bottom-right': 'bottom-4 right-4',
    'bottom-left': 'bottom-4 left-4',
  }[position] || 'bottom-4 right-4'

  const btnClasses = `flex items-center justify-center w-8 h-8 rounded-full border transition-all duration-200 cursor-pointer ${
    darkMode
      ? 'bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-slate-800 hover:text-white shadow-md'
      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900 shadow-sm'
  }`

  return (
    <div className={`absolute z-10 flex flex-col gap-1.5 ${posClasses}`}>
      {showZoom && (
        <>
          <button type="button" onClick={handleZoomIn} className={btnClasses} title="Zoom In" aria-label="Zoom In">
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={handleZoomOut} className={btnClasses} title="Zoom Out" aria-label="Zoom Out">
            <Minus className="w-3.5 h-3.5" />
          </button>
        </>
      )}
      {showLocate && (
        <button type="button" onClick={handleLocate} className={btnClasses} title="Reset Global View" aria-label="Reset Global View">
          <Locate className="w-3.5 h-3.5 text-[#0AAEEF]" />
        </button>
      )}
      {showCompass && (
        <button type="button" onClick={handleLocate} className={btnClasses} title="Reset Orientation" aria-label="Reset Orientation">
          <Compass className="w-3.5 h-3.5 text-[#F7941D]" />
        </button>
      )}
      {showFullscreen && (
        <button type="button" onClick={toggleFullscreen} className={btnClasses} title="Toggle Fullscreen" aria-label="Toggle Fullscreen">
          {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
        </button>
      )}
    </div>
  )
}
