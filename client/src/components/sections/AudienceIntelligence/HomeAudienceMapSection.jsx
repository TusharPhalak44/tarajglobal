import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { Compass } from 'lucide-react';
import { Map, MapControls } from '@/components/ui/map';

const RAW_API_BASE = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const API_ROOT = RAW_API_BASE.replace(/\/api$/i, '');
const apiUrl = (path) => `${API_ROOT}${path}`;

function formatCount(value) {
  const num = Number(value || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}M+`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}K+`;
  return num.toLocaleString();
}

export default function HomeAudienceMapSection({ darkMode = false }) {
  const [selectedRegionId, setSelectedRegionId] = useState('GLOBAL');
  const [metadata, setMetadata] = useState({ regions: [], countries: [] });
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function loadMapData() {
      try {
        setLoading(true);
        const [metaRes, statsRes] = await Promise.all([
          axios.get(apiUrl('/api/audience/metadata')),
          axios.post(apiUrl('/api/audience/stats'), {})
        ]);
        if (!mounted) return;
        if (metaRes.data?.success) {
          setMetadata(metaRes.data.data || { regions: [], countries: [] });
        }
        if (statsRes.data?.success) {
          setStats(statsRes.data.data || null);
        }
      } catch (err) {
        console.error('Failed to load audience map API data:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadMapData();
    return () => {
      mounted = false;
    };
  }, []);

  const regionPills = useMemo(() => {
    const breakdownMap = new globalThis.Map(
      (stats?.region_breakdown || []).map((r) => [(r.region_code || '').toUpperCase(), r])
    );

    return (metadata.regions || [])
      .filter((r) => (r.code || '').toUpperCase() !== 'GLOBAL' && r.region_type !== 'GLOBAL')
      .map((r) => {
        const code = (r.code || '').toUpperCase();
        const row = breakdownMap.get(code);
        return {
          id: code,
          label: code === 'NORTH_AMERICA' ? 'NA' : code,
          contacts: row ? formatCount(row.contact_count) : '—'
        };
      });
  }, [metadata.regions, stats]);

  const globalPillLabel = stats?.matching_contacts ? formatCount(stats.matching_contacts) : '—';

  return (
    <section
      id="reach"
      className={`py-10 lg:py-14 ${
        darkMode
          ? 'bg-[#050505] text-white border-t border-white/[0.08]'
          : 'bg-white text-slate-900 border-t border-slate-200/70'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#0AAEEF] mb-2">
              <Compass className="w-4 h-4" />
              <span>Geographic Intelligence Map</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              Global Coverage & Regional Sizing Map
            </h2>
            <p className={`mt-2 text-sm sm:text-base ${darkMode ? 'text-slate-400' : 'text-slate-600'}`}>
              Live world coverage from our audience API. Select a region or zoom in to inspect country numbers.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedRegionId('GLOBAL')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                selectedRegionId === 'GLOBAL'
                  ? 'bg-gradient-to-r from-[#0AAEEF] to-[#0284C7] text-white border-[#0AAEEF] shadow-md'
                  : darkMode
                    ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-[#0AAEEF]'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-[#0AAEEF]'
              }`}
            >
              🌍 Global ({globalPillLabel})
            </button>
            {regionPills.map((reg) => (
              <button
                key={reg.id}
                type="button"
                onClick={() => setSelectedRegionId(reg.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                  selectedRegionId === reg.id
                    ? 'bg-gradient-to-r from-[#0AAEEF] to-[#0284C7] text-white border-[#0AAEEF] shadow-md'
                    : darkMode
                      ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-[#0AAEEF]'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-[#0AAEEF]'
                }`}
              >
                {reg.label}{' '}
                <span className={selectedRegionId === reg.id ? 'text-[#FEF08A] font-mono' : 'text-[#F7941D] font-mono'}>
                  ({reg.contacts})
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="h-[480px] sm:h-[540px] w-full">
          <Map
            regions={metadata.regions}
            countries={metadata.countries}
            regionBreakdown={stats?.region_breakdown || []}
            countryBreakdown={stats?.country_breakdown || []}
            activeRegion={selectedRegionId}
            onSelectRegion={setSelectedRegionId}
            darkMode={darkMode}
            loading={loading}
            className="h-full w-full"
          >
            <MapControls position="bottom-right" showZoom showCompass showLocate showFullscreen />
          </Map>
        </div>
      </div>
    </section>
  );
}
