import React, { useState, useRef, useEffect, useMemo, createContext, useContext } from 'react';
import { ComposableMap, Geographies, Geography, Marker, Line, ZoomableGroup } from 'react-simple-maps';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Minus, Compass, Locate, Maximize, Minimize, X, Globe } from 'lucide-react';
import worldGeoJson from './world-110m.json';

const MapContext = createContext({
  zoom: 1,
  darkMode: false,
  activeRegion: 'GLOBAL',
  handleZoomIn: () => {},
  handleZoomOut: () => {},
  handleLocate: () => {},
  containerRef: null
});

export const useMap = () => useContext(MapContext);

const CONTINENT_LABELS = [
  { name: 'NORTH AMERICA', coordinates: [-100, 48] },
  { name: 'SOUTH AMERICA', coordinates: [-58, -17] },
  { name: 'EUROPE', coordinates: [18, 54] },
  { name: 'AFRICA', coordinates: [21, 5] },
  { name: 'ASIA', coordinates: [92, 46] },
  { name: 'OCEANIA', coordinates: [136, -26] }
];

function formatCount(value) {
  const num = Number(value || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M+`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}K+`;
  return num.toLocaleString();
}

function isoToFlag(isoCode) {
  if (!isoCode || isoCode.length !== 2) return '🌐';
  return isoCode
    .toUpperCase()
    .replace(/./g, (char) => String.fromCodePoint(127397 + char.charCodeAt(0)));
}

function selectDistributedGlobalMarkers(markers, minDistanceDeg = 8.8, maxCount = 22) {
  if (!markers.length) return [];
  const sorted = [...markers].sort((a, b) => b.contact_count - a.contact_count);
  const selected = [];

  for (const candidate of sorted) {
    if (selected.length >= maxCount) break;
    const [lon, lat] = candidate.coordinates;
    const tooClose = selected.some((existing) => {
      const [eLon, eLat] = existing.coordinates;
      const dLon = lon - eLon;
      const dLat = lat - eLat;
      return Math.hypot(dLon, dLat) < minDistanceDeg;
    });
    if (!tooClose) {
      selected.push(candidate);
    }
  }

  return selected;
}

function buildNetworkArcs(markers) {
  if (markers.length < 2) return [];
  const westToEast = [...markers].sort((a, b) => a.coordinates[0] - b.coordinates[0]);
  const arcs = [];

  const mainSpine = [];
  const latamBranch = [];
  const africaHubs = [];

  for (const m of westToEast) {
    const [lon, lat] = m.coordinates;
    if (lon < -30 && lat < 15) {
      latamBranch.push(m);
    } else if (lon >= -20 && lon <= 50 && lat < 0) {
      africaHubs.push(m);
    } else {
      mainSpine.push(m);
    }
  }

  for (let i = 0; i < mainSpine.length - 1; i += 1) {
    arcs.push({ from: mainSpine[i].coordinates, to: mainSpine[i + 1].coordinates });
  }

  if (latamBranch.length > 0) {
    const northAnchor = mainSpine.find((m) => m.coordinates[0] > -105 && m.coordinates[0] < -60) || mainSpine[0];
    const latamOrdered = [...latamBranch].sort((a, b) => b.coordinates[1] - a.coordinates[1]);
    if (northAnchor) {
      arcs.push({ from: northAnchor.coordinates, to: latamOrdered[0].coordinates });
    }
    for (let i = 0; i < latamOrdered.length - 1; i += 1) {
      arcs.push({ from: latamOrdered[i].coordinates, to: latamOrdered[i + 1].coordinates });
    }
  }

  if (africaHubs.length > 0) {
    const emeaAnchor =
      mainSpine.find((m) => m.coordinates[0] >= 25 && m.coordinates[0] <= 60) ||
      mainSpine.find((m) => m.coordinates[0] >= -10 && m.coordinates[0] <= 25);
    if (emeaAnchor) {
      africaHubs.forEach((hub) => {
        arcs.push({ from: emeaAnchor.coordinates, to: hub.coordinates });
      });
    }
  }

  return arcs;
}

export function Map({
  regions = [], // from GET /api/audience/metadata -> data.regions
  countries = [], // from GET /api/audience/metadata -> data.countries
  regionBreakdown = [], // from POST /api/audience/stats -> data.region_breakdown
  countryBreakdown = [], // from POST /api/audience/stats -> data.country_breakdown
  activeRegion: propActiveRegion = 'GLOBAL',
  darkMode = false,
  title = 'Interactive Global B2B Grid',
  loading = false,
  children,
  className = '',
  onSelectRegion,
  onSelectCountry
}) {
  const containerRef = useRef(null);
  const [activeRegion, setActiveRegion] = useState(propActiveRegion || 'GLOBAL');
  const [selectedCountry, setSelectedCountry] = useState(null);
  const [hoveredCountry, setHoveredCountry] = useState(null);

  const { globalView, regionByCode } = useMemo(() => {
    const breakdownMap = new globalThis.Map();
    regionBreakdown.forEach((rb) => {
      if (rb.region_code) breakdownMap.set(rb.region_code.toUpperCase(), rb);
      if (rb.region_id) breakdownMap.set(rb.region_id, rb);
    });

    let defaultGlobal = { coordinates: [10, 18], zoom: 1 };
    const byCode = {};

    regions.forEach((r) => {
      const code = (r.code || '').toUpperCase();
      const lon = Number(r.lon || 0);
      const lat = Number(r.lat || 0);
      const zoom = Number(r.default_zoom || 1);
      const stats = breakdownMap.get(code) || breakdownMap.get(r.id);

      const entry = {
        ...r,
        code,
        coordinates: [lon, lat],
        zoom: zoom > 0 ? zoom : 1,
        contact_count: Number(stats?.contact_count || 0),
        company_count: Number(stats?.company_count || 0),
        percentage: Number(stats?.percentage || 0),
        countryCount: Array.isArray(r.country_ids) ? r.country_ids.length : 0
      };

      byCode[code] = entry;
      if (code === 'GLOBAL' || r.region_type === 'GLOBAL') {
        defaultGlobal = {
          coordinates: lon === 0 && lat === 20 ? [10, 18] : entry.coordinates,
          zoom: entry.zoom
        };
      }
    });

    return { globalView: defaultGlobal, regionByCode: byCode };
  }, [regions, regionBreakdown]);

  const [position, setPosition] = useState(globalView);

  useEffect(() => {
    const code = (propActiveRegion || 'GLOBAL').toUpperCase();
    setActiveRegion(code);
    const target = code === 'GLOBAL' ? globalView : regionByCode[code] || globalView;
    setPosition({ coordinates: target.coordinates, zoom: target.zoom });
    if (code === 'GLOBAL') setSelectedCountry(null);
  }, [propActiveRegion, globalView, regionByCode]);

  const apiCountryMarkers = useMemo(() => {
    const metaById = new globalThis.Map();
    const metaByIso = new globalThis.Map();
    countries.forEach((c) => {
      if (c.id) metaById.set(c.id, c);
      if (c.iso_code) metaByIso.set(c.iso_code.toUpperCase(), c);
    });

    return countryBreakdown
      .map((item) => {
        const meta = metaById.get(item.country_id) || metaByIso.get((item.iso_code || '').toUpperCase());
        const lon = Number(item.lon ?? meta?.lon ?? 0);
        const lat = Number(item.lat ?? meta?.lat ?? 0);
        if (lon === 0 && lat === 0) return null;
        const iso = (item.iso_code || meta?.iso_code || '').toUpperCase();
        return {
          id: item.country_id || iso,
          iso_code: iso,
          name: item.country_name || meta?.name || iso,
          continent: meta?.continent || '',
          region: (item.region || '').toUpperCase(),
          flag: isoToFlag(iso),
          coordinates: [lon, lat],
          contact_count: Number(item.contact_count || 0),
          company_count: Number(item.company_count || 0),
          percentage: Number(item.percentage || 0),
          formattedContacts: formatCount(item.contact_count),
          formattedCompanies: formatCount(item.company_count)
        };
      })
      .filter(Boolean);
  }, [countryBreakdown, countries]);

  const isZoomedIn = position.zoom >= 1.4 || activeRegion !== 'GLOBAL';

  const visibleCountryMarkers = useMemo(() => {
    if (!isZoomedIn) {
      return selectDistributedGlobalMarkers(apiCountryMarkers, 8.8, 22);
    }
    if (activeRegion === 'GLOBAL') return apiCountryMarkers;
    const activeMeta = regionByCode[activeRegion];
    if (activeMeta?.country_ids?.length) {
      const allowedIds = new Set(activeMeta.country_ids);
      return apiCountryMarkers.filter((c) => allowedIds.has(c.id));
    }
    return apiCountryMarkers.filter((c) => !c.region || c.region === activeRegion);
  }, [isZoomedIn, activeRegion, regionByCode, apiCountryMarkers]);

  const networkArcs = useMemo(() => {
    return buildNetworkArcs(visibleCountryMarkers);
  }, [visibleCountryMarkers]);

  const handleZoomIn = () => {
    setPosition((pos) => ({ ...pos, zoom: Math.min(pos.zoom * 1.4, 4.5) }));
  };

  const handleZoomOut = () => {
    setPosition((pos) => {
      const nextZoom = Math.max(pos.zoom / 1.4, 1);
      if (nextZoom <= 1.1) {
        setActiveRegion('GLOBAL');
        setSelectedCountry(null);
        onSelectRegion?.('GLOBAL');
        return globalView;
      }
      return { ...pos, zoom: nextZoom };
    });
  };

  const handleLocate = () => {
    setActiveRegion('GLOBAL');
    setPosition(globalView);
    setSelectedCountry(null);
    onSelectRegion?.('GLOBAL');
  };

  const landFill = darkMode ? '#10223D' : '#E0F2FE';
  const landStroke = darkMode ? '#1E3A5F' : '#BAE6FD';
  const landHover = darkMode ? '#1E40AF' : '#BAE6FD';
  const continentTextColor = darkMode ? '#38BDF8' : '#0284C7';
  const pulseColor = '#0AAEEF';
  const pulseAccent = '#F7941D';
  const mapBg = darkMode
    ? 'radial-gradient(circle at 50% 50%, #0B172C 0%, #070D1A 100%)'
    : 'radial-gradient(circle at 50% 50%, #F0F9FF 0%, #E0F2FE 100%)';

  const markerScale = 1 / Math.pow(Math.max(position.zoom, 1), 0.72);

  return (
    <MapContext.Provider
      value={{
        zoom: position.zoom,
        darkMode,
        activeRegion,
        handleZoomIn,
        handleZoomOut,
        handleLocate,
        containerRef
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
              className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/90 text-white backdrop-blur-md border border-[#0AAEEF]/40 shadow-lg text-xs pointer-events-none whitespace-nowrap"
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
          projectionConfig={{ scale: 120, center: [0, 22] }}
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
                      pressed: { fill: landHover, outline: 'none' }
                    }}
                  />
                ))
              }
            </Geographies>

            {/* 2. Dashed Network Connections between Active Country Nodes */}
            {networkArcs.map((arc, i) => (
              <Line
                key={i}
                from={arc.from}
                to={arc.to}
                stroke={darkMode ? 'rgba(10, 174, 239, 0.35)' : 'rgba(2, 132, 199, 0.45)'}
                strokeWidth={1.1 * markerScale}
                strokeDasharray="3 4"
                className="opacity-75"
              />
            ))}

            {/* 3. Continent Labels in Global Overview */}
            {position.zoom <= 1.6 &&
              CONTINENT_LABELS.map((item) => (
                <Marker key={item.name} coordinates={item.coordinates}>
                  <text
                    textAnchor="middle"
                    fill={continentTextColor}
                    fontSize={9}
                    fontWeight={800}
                    letterSpacing="0.18em"
                    className="select-none pointer-events-none opacity-85"
                  >
                    {item.name}
                  </text>
                </Marker>
              ))}

            {/* 4. Live API Country Markers (Visible in Global View & Regional/Zoomed Views) */}
            {visibleCountryMarkers.map((c, index) => {
              const isSelected = selectedCountry?.id === c.id;
              const isHovered = hoveredCountry?.id === c.id;
              const showBadge = isZoomedIn
                ? index < 15 || isSelected || isHovered
                : index < 18 || isSelected || isHovered;
              const badgeText = isZoomedIn ? `${c.iso_code} (${c.formattedContacts})` : c.formattedContacts;
              const pillWidth = isZoomedIn
                ? Math.max(36, badgeText.length * 4.1 + 8)
                : Math.max(26, badgeText.length * 4.2 + 8);

              return (
                <Marker
                  key={c.id}
                  coordinates={c.coordinates}
                  onMouseEnter={() => setHoveredCountry(c)}
                  onMouseLeave={() => setHoveredCountry(null)}
                  onClick={() => {
                    setSelectedCountry(c);
                    onSelectCountry?.(c);
                  }}
                  className="cursor-pointer group"
                >
                  <g transform={`scale(${markerScale})`}>
                    <circle
                      r={isSelected || isHovered ? 13 : 10}
                      fill={isSelected ? pulseAccent : pulseColor}
                      opacity={0.28}
                      className="animate-ping"
                    />
                    <circle
                      r={isSelected || isHovered ? 8.5 : 7}
                      fill={isSelected ? 'rgba(247, 148, 29, 0.25)' : 'rgba(10, 174, 239, 0.22)'}
                      stroke={isSelected ? pulseAccent : pulseColor}
                      strokeWidth={1.1}
                    />
                    <circle
                      r={isSelected || isHovered ? 4 : 3}
                      fill={isSelected ? pulseAccent : pulseColor}
                      stroke="#FFFFFF"
                      strokeWidth={0.9}
                    />
                    {showBadge && (
                      <g className="select-none pointer-events-none">
                        <rect
                          x={-pillWidth / 2}
                          y={-18}
                          width={pillWidth}
                          height={10.5}
                          rx={5}
                          fill={
                            isSelected
                              ? darkMode
                                ? '#1E293B'
                                : '#FEF3C7'
                              : darkMode
                                ? 'rgba(7, 14, 26, 0.92)'
                                : '#0AAEEF'
                          }
                          stroke={
                            isSelected
                              ? pulseAccent
                              : isHovered
                                ? '#38BDF8'
                                : darkMode
                                  ? 'rgba(56, 189, 248, 0.5)'
                                  : '#FFFFFF'
                          }
                          strokeWidth={0.8}
                        />
                        {isZoomedIn ? (
                          <text
                            x={0}
                            y={-11.3}
                            textAnchor="middle"
                            fill={darkMode ? '#F1F5F9' : '#FFFFFF'}
                            fontSize={4.8}
                            fontWeight={700}
                          >
                            {c.iso_code}{' '}
                            <tspan fill={darkMode ? pulseAccent : '#FEF08A'} fontWeight={800}>
                              ({c.formattedContacts})
                            </tspan>
                          </text>
                        ) : (
                          <text
                            x={0}
                            y={-11.2}
                            textAnchor="middle"
                            fill="#FFFFFF"
                            fontSize={5.2}
                            fontWeight={800}
                          >
                            {badgeText}
                          </text>
                        )}
                      </g>
                    )}
                  </g>
                </Marker>
              );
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
                aria-label="Close country details"
                onClick={() => setSelectedCountry(null)}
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
  );
}

export function MapControls({
  position = 'bottom-right',
  showZoom = true,
  showCompass = true,
  showLocate = true,
  showFullscreen = true
}) {
  const { darkMode, handleZoomIn, handleZoomOut, handleLocate, containerRef } = useMap();
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (!containerRef?.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const posClasses =
    {
      'top-right': 'top-4 right-4',
      'top-left': 'top-4 left-4',
      'bottom-right': 'bottom-4 right-4',
      'bottom-left': 'bottom-4 left-4'
    }[position] || 'bottom-4 right-4';

  const btnClasses = `flex items-center justify-center w-8 h-8 rounded-full border transition-all duration-200 cursor-pointer ${
    darkMode
      ? 'bg-slate-900/90 border-slate-700 text-slate-200 hover:bg-slate-800 hover:text-white shadow-md'
      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-900 shadow-sm'
  }`;

  return (
    <div className={`absolute z-10 flex flex-col gap-1.5 ${posClasses}`}>
      {showZoom && (
        <>
          <button
            type="button"
            onClick={handleZoomIn}
            className={btnClasses}
            title="Zoom In"
            aria-label="Zoom In"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className={btnClasses}
            title="Zoom Out"
            aria-label="Zoom Out"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
        </>
      )}
      {showLocate && (
        <button
          type="button"
          onClick={handleLocate}
          className={btnClasses}
          title="Reset Global View"
          aria-label="Reset Global View"
        >
          <Locate className="w-3.5 h-3.5 text-[#0AAEEF]" />
        </button>
      )}
      {showCompass && (
        <button
          type="button"
          onClick={handleLocate}
          className={btnClasses}
          title="Reset Orientation"
          aria-label="Reset Orientation"
        >
          <Compass className="w-3.5 h-3.5 text-[#F7941D]" />
        </button>
      )}
      {showFullscreen && (
        <button
          type="button"
          onClick={toggleFullscreen}
          className={btnClasses}
          title={isFullscreen ? 'Exit Fullscreen' : 'Toggle Fullscreen'}
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Toggle Fullscreen'}
        >
          {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
        </button>
      )}
    </div>
  );
}
