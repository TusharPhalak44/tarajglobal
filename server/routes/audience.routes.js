import express from 'express'

const router = express.Router()

const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes
const FALLBACK_CACHE_TTL_MS = 60 * 1000 // 1 minute retry window when upstream fails
const UPSTREAM_TIMEOUT_MS = 5000
const MAX_STATS_CACHE_ENTRIES = 50

let metadataCache = null
let metadataCacheExpiresAt = 0
const statsCacheMap = new Map()

const STATS_PRIMARY_URL =
  process.env.TGS_AUDIENCE_API_URL || 'https://tgstechinfo.net/api/audience/stats'
const STATS_DEV_URL = 'http://localhost:5000/api/audience/stats'

const METADATA_PRIMARY_URL =
  process.env.TGS_AUDIENCE_METADATA_URL ||
  (STATS_PRIMARY_URL.endsWith('/stats')
    ? STATS_PRIMARY_URL.replace(/\/stats$/, '/metadata')
    : 'https://tgstechinfo.net/api/audience/metadata')
const METADATA_DEV_URL = 'http://localhost:5000/api/audience/metadata'

const FALLBACK_REGIONS = [
  { id: 1, name: 'Global', code: 'GLOBAL', region_type: 'GLOBAL', parent_id: null, lat: '20.000000', lon: '0.000000', default_zoom: '1.00', display_order: 0, country_ids: [] },
  { id: 2, name: 'North America', code: 'NORTH_AMERICA', region_type: 'CONTINENT', parent_id: null, lat: '40.000000', lon: '-100.000000', default_zoom: '1.50', display_order: 1, country_ids: [1, 2] },
  { id: 3, name: 'LATAM', code: 'LATAM', region_type: 'CONTINENT', parent_id: null, lat: '-15.000000', lon: '-60.000000', default_zoom: '1.60', display_order: 2, country_ids: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  { id: 4, name: 'EMEA', code: 'EMEA', region_type: 'CONTINENT', parent_id: null, lat: '48.000000', lon: '20.000000', default_zoom: '1.50', display_order: 3, country_ids: [24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41] },
  { id: 5, name: 'APAC', code: 'APAC', region_type: 'CONTINENT', parent_id: null, lat: '20.000000', lon: '95.000000', default_zoom: '1.40', display_order: 4, country_ids: [13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23] }
]

const FALLBACK_COUNTRIES = [
  { id: 1, name: 'United States', iso_code: 'US', continent: 'North America', lat: '37.090000', lon: '-95.712000', display_order: 1 },
  { id: 2, name: 'Canada', iso_code: 'CA', continent: 'North America', lat: '56.130000', lon: '-106.346000', display_order: 2 },
  { id: 3, name: 'Brazil', iso_code: 'BR', continent: 'South America', lat: '-14.235000', lon: '-51.925000', display_order: 10 },
  { id: 4, name: 'Mexico', iso_code: 'MX', continent: 'North America', lat: '23.634000', lon: '-102.552000', display_order: 11 },
  { id: 5, name: 'Colombia', iso_code: 'CO', continent: 'South America', lat: '4.570000', lon: '-74.297000', display_order: 12 },
  { id: 6, name: 'Peru', iso_code: 'PE', continent: 'South America', lat: '-9.189000', lon: '-75.015000', display_order: 13 },
  { id: 7, name: 'Chile', iso_code: 'CL', continent: 'South America', lat: '-35.675000', lon: '-71.542000', display_order: 14 },
  { id: 8, name: 'Argentina', iso_code: 'AR', continent: 'South America', lat: '-38.416000', lon: '-63.616000', display_order: 15 },
  { id: 9, name: 'Costa Rica', iso_code: 'CR', continent: 'North America', lat: '9.748000', lon: '-83.753000', display_order: 16 },
  { id: 10, name: 'Venezuela', iso_code: 'VE', continent: 'South America', lat: '6.423000', lon: '-66.589000', display_order: 17 },
  { id: 11, name: 'Ecuador', iso_code: 'EC', continent: 'South America', lat: '-1.831000', lon: '-78.183000', display_order: 18 },
  { id: 12, name: 'Bolivia', iso_code: 'BO', continent: 'South America', lat: '-16.290000', lon: '-63.588000', display_order: 19 },
  { id: 13, name: 'India', iso_code: 'IN', continent: 'Asia', lat: '20.593000', lon: '78.962000', display_order: 20 },
  { id: 14, name: 'Australia', iso_code: 'AU', continent: 'Oceania', lat: '-25.274000', lon: '133.775000', display_order: 21 },
  { id: 15, name: 'Singapore', iso_code: 'SG', continent: 'Asia', lat: '1.352000', lon: '103.819000', display_order: 22 },
  { id: 16, name: 'Japan', iso_code: 'JP', continent: 'Asia', lat: '36.204000', lon: '138.252000', display_order: 23 },
  { id: 17, name: 'Indonesia', iso_code: 'ID', continent: 'Asia', lat: '-0.789000', lon: '113.921000', display_order: 24 },
  { id: 18, name: 'Malaysia', iso_code: 'MY', continent: 'Asia', lat: '4.210000', lon: '101.975000', display_order: 25 },
  { id: 19, name: 'Philippines', iso_code: 'PH', continent: 'Asia', lat: '12.879000', lon: '121.774000', display_order: 26 },
  { id: 20, name: 'South Korea', iso_code: 'KR', continent: 'Asia', lat: '35.907000', lon: '127.766000', display_order: 27 },
  { id: 21, name: 'New Zealand', iso_code: 'NZ', continent: 'Oceania', lat: '-40.900000', lon: '174.885000', display_order: 28 },
  { id: 22, name: 'Vietnam', iso_code: 'VN', continent: 'Asia', lat: '14.058000', lon: '108.277000', display_order: 29 },
  { id: 23, name: 'Thailand', iso_code: 'TH', continent: 'Asia', lat: '15.870000', lon: '100.992000', display_order: 30 },
  { id: 24, name: 'United Kingdom', iso_code: 'GB', continent: 'Europe', lat: '55.378000', lon: '-3.435000', display_order: 40 },
  { id: 25, name: 'Ireland', iso_code: 'IE', continent: 'Europe', lat: '53.412000', lon: '-8.243000', display_order: 41 },
  { id: 26, name: 'Germany', iso_code: 'DE', continent: 'Europe', lat: '51.165000', lon: '10.451000', display_order: 42 },
  { id: 27, name: 'Austria', iso_code: 'AT', continent: 'Europe', lat: '47.516000', lon: '14.550000', display_order: 43 },
  { id: 28, name: 'Switzerland', iso_code: 'CH', continent: 'Europe', lat: '46.818000', lon: '8.227000', display_order: 44 },
  { id: 29, name: 'France', iso_code: 'FR', continent: 'Europe', lat: '46.227000', lon: '2.213000', display_order: 45 },
  { id: 30, name: 'Netherlands', iso_code: 'NL', continent: 'Europe', lat: '52.132000', lon: '5.291000', display_order: 46 },
  { id: 31, name: 'Spain', iso_code: 'ES', continent: 'Europe', lat: '40.463000', lon: '-3.749000', display_order: 47 },
  { id: 32, name: 'Italy', iso_code: 'IT', continent: 'Europe', lat: '41.871000', lon: '12.567000', display_order: 48 },
  { id: 33, name: 'Sweden', iso_code: 'SE', continent: 'Europe', lat: '60.128000', lon: '18.643000', display_order: 49 },
  { id: 34, name: 'Norway', iso_code: 'NO', continent: 'Europe', lat: '60.472000', lon: '8.468000', display_order: 50 },
  { id: 35, name: 'Denmark', iso_code: 'DK', continent: 'Europe', lat: '56.263000', lon: '9.501000', display_order: 51 },
  { id: 36, name: 'Finland', iso_code: 'FI', continent: 'Europe', lat: '61.924000', lon: '25.748000', display_order: 52 },
  { id: 37, name: 'Belgium', iso_code: 'BE', continent: 'Europe', lat: '50.503000', lon: '4.469000', display_order: 53 },
  { id: 38, name: 'Poland', iso_code: 'PL', continent: 'Europe', lat: '51.919000', lon: '19.145000', display_order: 54 },
  { id: 39, name: 'United Arab Emirates', iso_code: 'AE', continent: 'Asia', lat: '23.424000', lon: '53.847000', display_order: 55 },
  { id: 40, name: 'Saudi Arabia', iso_code: 'SA', continent: 'Asia', lat: '23.885000', lon: '45.079000', display_order: 56 },
  { id: 41, name: 'South Africa', iso_code: 'ZA', continent: 'Africa', lat: '-30.559000', lon: '22.937000', display_order: 57 }
]

const FALLBACK_REGION_BREAKDOWN = [
  { region_id: 2, region_name: 'North America', region_code: 'NORTH_AMERICA', contact_count: 26499872, company_count: 8281759, percentage: 33 },
  { region_id: 4, region_name: 'EMEA', region_code: 'EMEA', contact_count: 25303686, company_count: 7912882, percentage: 31.5 },
  { region_id: 5, region_name: 'APAC', region_code: 'APAC', contact_count: 19902358, company_count: 6223341, percentage: 24.8 },
  { region_id: 3, region_name: 'LATAM', region_code: 'LATAM', contact_count: 8501108, company_count: 2659990, percentage: 10.6 }
]

const FALLBACK_COUNTRY_BREAKDOWN = [
  { country_id: 1, country_name: 'United States', iso_code: 'US', iso3_code: 'USA', lat: '37.090000', lon: '-95.712000', contact_count: 23499897, company_count: 7343909, percentage: 29.3 },
  { country_id: 13, country_name: 'India', iso_code: 'IN', iso3_code: 'IND', lat: '20.593000', lon: '78.962000', contact_count: 9799922, company_count: 3062657, percentage: 12.2 },
  { country_id: 24, country_name: 'United Kingdom', iso_code: 'GB', iso3_code: 'GBR', lat: '55.378000', lon: '-3.435000', contact_count: 5740371, company_count: 1794119, percentage: 7.2 },
  { country_id: 26, country_name: 'Germany', iso_code: 'DE', iso3_code: 'DEU', lat: '51.165000', lon: '10.451000', contact_count: 4890024, company_count: 1528357, percentage: 6.1 },
  { country_id: 29, country_name: 'France', iso_code: 'FR', iso3_code: 'FRA', lat: '46.227000', lon: '2.213000', contact_count: 3508067, company_count: 1096518, percentage: 4.4 },
  { country_id: 3, country_name: 'Brazil', iso_code: 'BR', iso3_code: 'BRA', lat: '-14.235000', lon: '-51.925000', contact_count: 3136969, company_count: 980475, percentage: 3.9 },
  { country_id: 2, country_name: 'Canada', iso_code: 'CA', iso3_code: 'CAN', lat: '56.130000', lon: '-106.346000', contact_count: 2999975, company_count: 937850, percentage: 3.7 },
  { country_id: 14, country_name: 'Australia', iso_code: 'AU', iso3_code: 'AUS', lat: '-25.274000', lon: '133.775000', contact_count: 2900154, company_count: 906566, percentage: 3.6 },
  { country_id: 4, country_name: 'Mexico', iso_code: 'MX', iso3_code: 'MEX', lat: '23.634000', lon: '-102.552000', contact_count: 2479083, company_count: 774935, percentage: 3.1 },
  { country_id: 16, country_name: 'Japan', iso_code: 'JP', iso3_code: 'JPN', lat: '36.204000', lon: '138.252000', contact_count: 2200075, company_count: 687846, percentage: 2.7 },
  { country_id: 30, country_name: 'Netherlands', iso_code: 'NL', iso3_code: 'NLD', lat: '52.132000', lon: '5.291000', contact_count: 1913575, company_count: 598382, percentage: 2.4 },
  { country_id: 32, country_name: 'Italy', iso_code: 'IT', iso3_code: 'ITA', lat: '41.871000', lon: '12.567000', contact_count: 1594645, company_count: 498843, percentage: 2.0 },
  { country_id: 31, country_name: 'Spain', iso_code: 'ES', iso3_code: 'ESP', lat: '40.463000', lon: '-3.749000', contact_count: 1488365, company_count: 465449, percentage: 1.9 },
  { country_id: 15, country_name: 'Singapore', iso_code: 'SG', iso3_code: 'SGP', lat: '1.352000', lon: '103.819000', contact_count: 1450207, company_count: 453565, percentage: 1.8 },
  { country_id: 20, country_name: 'South Korea', iso_code: 'KR', iso3_code: 'KOR', lat: '35.907000', lon: '127.766000', contact_count: 1100197, company_count: 344192, percentage: 1.4 },
  { country_id: 28, country_name: 'Switzerland', iso_code: 'CH', iso3_code: 'CHE', lat: '46.818000', lon: '8.227000', contact_count: 1042148, company_count: 326100, percentage: 1.3 },
  { country_id: 33, country_name: 'Sweden', iso_code: 'SE', iso3_code: 'SWE', lat: '60.128000', lon: '18.643000', contact_count: 978354, company_count: 306173, percentage: 1.2 },
  { country_id: 5, country_name: 'Colombia', iso_code: 'CO', iso3_code: 'COL', lat: '4.570000', lon: '-74.297000', contact_count: 931080, company_count: 291203, percentage: 1.2 },
  { country_id: 39, country_name: 'United Arab Emirates', iso_code: 'AE', iso3_code: 'ARE', lat: '23.424000', lon: '53.847000', contact_count: 903879, company_count: 282744, percentage: 1.1 },
  { country_id: 17, country_name: 'Indonesia', iso_code: 'ID', iso3_code: 'IDN', lat: '-0.789000', lon: '113.921000', contact_count: 850253, company_count: 266098, percentage: 1.1 },
  { country_id: 27, country_name: 'Austria', iso_code: 'AT', iso3_code: 'AUT', lat: '47.516000', lon: '14.550000', contact_count: 765644, company_count: 239671, percentage: 1.0 },
  { country_id: 40, country_name: 'Saudi Arabia', iso_code: 'SA', iso3_code: 'SAU', lat: '23.885000', lon: '45.079000', contact_count: 723186, company_count: 226300, percentage: 0.9 },
  { country_id: 18, country_name: 'Malaysia', iso_code: 'MY', iso3_code: 'MYS', lat: '4.210000', lon: '101.975000', contact_count: 620264, company_count: 194239, percentage: 0.8 },
  { country_id: 6, country_name: 'Peru', iso_code: 'PE', iso3_code: 'PER', lat: '-9.189000', lon: '-75.015000', contact_count: 586924, company_count: 183635, percentage: 0.7 },
  { country_id: 41, country_name: 'South Africa', iso_code: 'ZA', iso3_code: 'ZAF', lat: '-30.559000', lon: '22.937000', contact_count: 584963, company_count: 183142, percentage: 0.7 },
  { country_id: 19, country_name: 'Philippines', iso_code: 'PH', iso3_code: 'PHL', lat: '12.879000', lon: '121.774000', contact_count: 510388, company_count: 159983, percentage: 0.6 },
  { country_id: 7, country_name: 'Chile', iso_code: 'CL', iso3_code: 'CHL', lat: '-35.675000', lon: '-71.542000', contact_count: 475738, company_count: 148939, percentage: 0.6 },
  { country_id: 34, country_name: 'Norway', iso_code: 'NO', iso3_code: 'NOR', lat: '60.472000', lon: '8.468000', contact_count: 446920, company_count: 140043, percentage: 0.6 },
  { country_id: 8, country_name: 'Argentina', iso_code: 'AR', iso3_code: 'ARG', lat: '-38.416000', lon: '-63.616000', contact_count: 415059, company_count: 129960, percentage: 0.5 },
  { country_id: 35, country_name: 'Denmark', iso_code: 'DK', iso3_code: 'DNK', lat: '56.263000', lon: '9.501000', contact_count: 404335, company_count: 126884, percentage: 0.5 },
  { country_id: 21, country_name: 'New Zealand', iso_code: 'NZ', iso3_code: 'NZL', lat: '-40.900000', lon: '174.885000', contact_count: 320390, company_count: 100595, percentage: 0.4 },
  { country_id: 36, country_name: 'Finland', iso_code: 'FI', iso3_code: 'FIN', lat: '61.924000', lon: '25.748000', contact_count: 319210, company_count: 100157, percentage: 0.4 },
  { country_id: 9, country_name: 'Costa Rica', iso_code: 'CR', iso3_code: 'CRI', lat: '9.748000', lon: '-83.753000', contact_count: 192409, company_count: 60470, percentage: 0.2 },
  { country_id: 22, country_name: 'Vietnam', iso_code: 'VN', iso3_code: 'VNM', lat: '14.058000', lon: '108.277000', contact_count: 150508, company_count: 47600, percentage: 0.2 },
  { country_id: 11, country_name: 'Ecuador', iso_code: 'EC', iso3_code: 'ECU', lat: '-1.831000', lon: '-78.183000', contact_count: 131585, company_count: 41546, percentage: 0.2 },
  { country_id: 10, country_name: 'Venezuela', iso_code: 'VE', iso3_code: 'VEN', lat: '6.423000', lon: '-66.589000', contact_count: 96330, company_count: 30616, percentage: 0.1 },
  { country_id: 12, country_name: 'Bolivia', iso_code: 'BO', iso3_code: 'BOL', lat: '-16.290000', lon: '-63.588000', contact_count: 55931, company_count: 18211, percentage: 0.1 }
]

/**
 * Fetches JSON from a list of upstream candidate URLs in priority order,
 * returning the first successful payload whose shape passes `validate`.
 */
async function fetchUpstream(urls, { method = 'GET', body, validate = (json) => Boolean(json?.success && json?.data) } = {}) {
  for (const url of urls) {
    if (!url) continue
    try {
      const headers = { Accept: 'application/json' }
      const init = {
        method,
        headers,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
      }
      if (method === 'POST') {
        headers['Content-Type'] = 'application/json'
        init.body = JSON.stringify(body ?? {})
      }

      const response = await fetch(url, init)
      if (!response.ok) continue

      const payload = await response.json()
      if (validate(payload)) {
        return payload
      }
    } catch {
      // Try next candidate or fall back cleanly to baseline data.
    }
  }
  return null
}

function getStatsCacheKey(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return '{}'
  const normalized = {}
  for (const key of Object.keys(body).sort()) {
    normalized[key] = body[key]
  }
  return JSON.stringify(normalized)
}

function setStatsCache(key, value, ttlMs = CACHE_TTL_MS) {
  if (statsCacheMap.size >= MAX_STATS_CACHE_ENTRIES) {
    const oldestKey = statsCacheMap.keys().next().value
    if (oldestKey !== undefined) statsCacheMap.delete(oldestKey)
  }
  statsCacheMap.set(key, { value, expiresAt: Date.now() + ttlMs })
}

async function handleStatsRequest(req, res, method) {
  const filters = method === 'POST' && req.body && typeof req.body === 'object' ? req.body : {}
  const cacheKey = getStatsCacheKey(filters)
  const cached = statsCacheMap.get(cacheKey)
  const now = Date.now()

  if (cached && now < cached.expiresAt) {
    return res.json(cached.value)
  }

  const upstream = await fetchUpstream([STATS_PRIMARY_URL, STATS_DEV_URL], {
    method,
    body: method === 'POST' ? filters : undefined
  })

  if (upstream) {
    setStatsCache(cacheKey, upstream, CACHE_TTL_MS)
    return res.json(upstream)
  }

  const fallbackStats = {
    success: true,
    cached: true,
    fallback: true,
    filters,
    data: {
      matching_contacts: 80207024,
      matching_companies: 25077972,
      matching_countries_count: FALLBACK_COUNTRY_BREAKDOWN.length,
      matching_industries_count: 11,
      region_breakdown: FALLBACK_REGION_BREAKDOWN,
      country_breakdown: FALLBACK_COUNTRY_BREAKDOWN
    }
  }

  setStatsCache(cacheKey, fallbackStats, FALLBACK_CACHE_TTL_MS)
  return res.json(fallbackStats)
}

router.get('/metadata', async (req, res) => {
  const now = Date.now()
  if (metadataCache && now < metadataCacheExpiresAt) {
    return res.json(metadataCache)
  }

  const upstream = await fetchUpstream([METADATA_PRIMARY_URL, METADATA_DEV_URL], {
    method: 'GET',
    validate: (json) => Boolean(json?.success && Array.isArray(json?.data?.regions) && Array.isArray(json?.data?.countries))
  })

  if (upstream) {
    metadataCache = upstream
    metadataCacheExpiresAt = Date.now() + CACHE_TTL_MS
    return res.json(upstream)
  }

  const fallbackMetadata = {
    success: true,
    cached: true,
    fallback: true,
    data: {
      regions: FALLBACK_REGIONS,
      countries: FALLBACK_COUNTRIES
    }
  }

  metadataCache = fallbackMetadata
  metadataCacheExpiresAt = Date.now() + FALLBACK_CACHE_TTL_MS
  return res.json(fallbackMetadata)
})

router.get('/stats', (req, res) => handleStatsRequest(req, res, 'GET'))
router.post('/stats', (req, res) => handleStatsRequest(req, res, 'POST'))

export default router
