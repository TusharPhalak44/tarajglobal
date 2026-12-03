import express from 'express'

const router = express.Router()

const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes for live upstream data
const FALLBACK_TTL_MS = 60 * 1000 // 1 minute retry interval on fallback

const cacheStore = {
  metadata: { data: null, timestamp: 0, isFallback: false },
  stats: { data: null, timestamp: 0, isFallback: false },
}

const FALLBACK_METADATA = {
  success: true,
  cached: true,
  fallback: true,
  data: {
    regions: [
      {
        id: 1,
        code: 'GLOBAL',
        name: 'Global',
        region_type: 'GLOBAL',
        lon: 0,
        lat: 20,
        default_zoom: 1,
        country_ids: [],
      },
      {
        id: 2,
        code: 'NORTH_AMERICA',
        name: 'North America',
        region_type: 'REGION',
        lon: -96,
        lat: 42,
        default_zoom: 2.3,
        country_ids: [1, 2],
      },
      {
        id: 3,
        code: 'LATAM',
        name: 'LATAM',
        region_type: 'REGION',
        lon: -64,
        lat: -15,
        default_zoom: 2.2,
        country_ids: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      },
      {
        id: 4,
        code: 'EMEA',
        name: 'EMEA',
        region_type: 'REGION',
        lon: 18,
        lat: 42,
        default_zoom: 2.4,
        country_ids: [23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41],
      },
      {
        id: 5,
        code: 'APAC',
        name: 'APAC',
        region_type: 'REGION',
        lon: 105,
        lat: 14,
        default_zoom: 2.1,
        country_ids: [13, 14, 15, 16, 17, 18, 19, 20, 21, 22],
      },
    ],
    countries: [
      { id: 1, name: 'United States', iso_code: 'US', iso3_code: 'USA', continent: 'North America', lat: 37.09, lon: -95.712 },
      { id: 2, name: 'Canada', iso_code: 'CA', iso3_code: 'CAN', continent: 'North America', lat: 56.13, lon: -106.346 },
      { id: 3, name: 'Brazil', iso_code: 'BR', iso3_code: 'BRA', continent: 'South America', lat: -14.235, lon: -51.925 },
      { id: 4, name: 'Mexico', iso_code: 'MX', iso3_code: 'MEX', continent: 'North America', lat: 23.634, lon: -102.552 },
      { id: 5, name: 'Colombia', iso_code: 'CO', iso3_code: 'COL', continent: 'South America', lat: 4.57, lon: -74.297 },
      { id: 6, name: 'Peru', iso_code: 'PE', iso3_code: 'PER', continent: 'South America', lat: -9.189, lon: -75.015 },
      { id: 7, name: 'Chile', iso_code: 'CL', iso3_code: 'CHL', continent: 'South America', lat: -35.675, lon: -71.542 },
      { id: 8, name: 'Argentina', iso_code: 'AR', iso3_code: 'ARG', continent: 'South America', lat: -38.416, lon: -63.616 },
      { id: 9, name: 'Costa Rica', iso_code: 'CR', iso3_code: 'CRI', continent: 'North America', lat: 9.748, lon: -83.753 },
      { id: 10, name: 'Venezuela', iso_code: 'VE', iso3_code: 'VEN', continent: 'South America', lat: 6.423, lon: -66.589 },
      { id: 11, name: 'Ecuador', iso_code: 'EC', iso3_code: 'ECU', continent: 'South America', lat: -1.831, lon: -78.183 },
      { id: 12, name: 'Bolivia', iso_code: 'BO', iso3_code: 'BOL', continent: 'South America', lat: -16.29, lon: -63.588 },
      { id: 13, name: 'India', iso_code: 'IN', iso3_code: 'IND', continent: 'Asia', lat: 20.593, lon: 78.962 },
      { id: 14, name: 'Australia', iso_code: 'AU', iso3_code: 'AUS', continent: 'Oceania', lat: -25.274, lon: 133.775 },
      { id: 15, name: 'Singapore', iso_code: 'SG', iso3_code: 'SGP', continent: 'Asia', lat: 1.352, lon: 103.819 },
      { id: 16, name: 'Japan', iso_code: 'JP', iso3_code: 'JPN', continent: 'Asia', lat: 36.204, lon: 138.252 },
      { id: 17, name: 'Indonesia', iso_code: 'ID', iso3_code: 'IDN', continent: 'Asia', lat: -0.789, lon: 113.921 },
      { id: 18, name: 'Malaysia', iso_code: 'MY', iso3_code: 'MYS', continent: 'Asia', lat: 4.21, lon: 101.975 },
      { id: 19, name: 'Philippines', iso_code: 'PH', iso3_code: 'PHL', continent: 'Asia', lat: 12.879, lon: 121.774 },
      { id: 20, name: 'South Korea', iso_code: 'KR', iso3_code: 'KOR', continent: 'Asia', lat: 35.907, lon: 127.766 },
      { id: 21, name: 'New Zealand', iso_code: 'NZ', iso3_code: 'NZL', continent: 'Oceania', lat: -40.9, lon: 174.885 },
      { id: 22, name: 'Vietnam', iso_code: 'VN', iso3_code: 'VNM', continent: 'Asia', lat: 14.058, lon: 108.277 },
      { id: 23, name: 'Belgium', iso_code: 'BE', iso3_code: 'BEL', continent: 'Europe', lat: 50.503, lon: 4.469 },
      { id: 24, name: 'United Kingdom', iso_code: 'GB', iso3_code: 'GBR', continent: 'Europe', lat: 55.378, lon: -3.435 },
      { id: 25, name: 'Ireland', iso_code: 'IE', iso3_code: 'IRL', continent: 'Europe', lat: 53.412, lon: -8.243 },
      { id: 26, name: 'Germany', iso_code: 'DE', iso3_code: 'DEU', continent: 'Europe', lat: 51.165, lon: 10.451 },
      { id: 27, name: 'Austria', iso_code: 'AT', iso3_code: 'AUT', continent: 'Europe', lat: 47.516, lon: 14.55 },
      { id: 28, name: 'Switzerland', iso_code: 'CH', iso3_code: 'CHE', continent: 'Europe', lat: 46.818, lon: 8.227 },
      { id: 29, name: 'France', iso_code: 'FR', iso3_code: 'FRA', continent: 'Europe', lat: 46.227, lon: 2.213 },
      { id: 30, name: 'Netherlands', iso_code: 'NL', iso3_code: 'NLD', continent: 'Europe', lat: 52.132, lon: 5.291 },
      { id: 31, name: 'Spain', iso_code: 'ES', iso3_code: 'ESP', continent: 'Europe', lat: 40.463, lon: -3.749 },
      { id: 32, name: 'Italy', iso_code: 'IT', iso3_code: 'ITA', continent: 'Europe', lat: 41.871, lon: 12.567 },
      { id: 33, name: 'Sweden', iso_code: 'SE', iso3_code: 'SWE', continent: 'Europe', lat: 60.128, lon: 18.643 },
      { id: 34, name: 'Norway', iso_code: 'NO', iso3_code: 'NOR', continent: 'Europe', lat: 60.472, lon: 8.468 },
      { id: 35, name: 'Denmark', iso_code: 'DK', iso3_code: 'DNK', continent: 'Europe', lat: 56.263, lon: 9.501 },
      { id: 36, name: 'Finland', iso_code: 'FI', iso3_code: 'FIN', continent: 'Europe', lat: 61.924, lon: 25.748 },
      { id: 37, name: 'Turkey', iso_code: 'TR', iso3_code: 'TUR', continent: 'Europe', lat: 38.963, lon: 35.243 },
      { id: 38, name: 'Poland', iso_code: 'PL', iso3_code: 'POL', continent: 'Europe', lat: 51.919, lon: 19.145 },
      { id: 39, name: 'United Arab Emirates', iso_code: 'AE', iso3_code: 'ARE', continent: 'Asia', lat: 23.424, lon: 53.847 },
      { id: 40, name: 'Saudi Arabia', iso_code: 'SA', iso3_code: 'SAU', continent: 'Asia', lat: 23.885, lon: 45.079 },
      { id: 41, name: 'South Africa', iso_code: 'ZA', iso3_code: 'ZAF', continent: 'Africa', lat: -30.559, lon: 22.937 },
    ],
  },
}

const FALLBACK_STATS = {
  success: true,
  cached: true,
  fallback: true,
  data: {
    matching_contacts: 80207024,
    matching_companies: 25077972,
    matching_countries_count: 37,
    matching_industries_count: 11,
    region_breakdown: [
      { region_id: 2, region_name: 'North America', region_code: 'NORTH_AMERICA', contact_count: 26499872, company_count: 8281759, percentage: 33 },
      { region_id: 4, region_name: 'EMEA', region_code: 'EMEA', contact_count: 25303686, company_count: 7912882, percentage: 31.5 },
      { region_id: 5, region_name: 'APAC', region_code: 'APAC', contact_count: 19902358, company_count: 6223341, percentage: 24.8 },
      { region_id: 3, region_name: 'LATAM', region_code: 'LATAM', contact_count: 8501108, company_count: 2659990, percentage: 10.6 },
    ],
    country_breakdown: [
      { country_id: 1, country_name: 'United States', iso_code: 'US', iso3_code: 'USA', lat: '37.090000', lon: '-95.712000', contact_count: 23499897, company_count: 7343909, percentage: 29.3, region: 'NORTH_AMERICA' },
      { country_id: 13, country_name: 'India', iso_code: 'IN', iso3_code: 'IND', lat: '20.593000', lon: '78.962000', contact_count: 9799922, company_count: 3062657, percentage: 12.2, region: 'APAC' },
      { country_id: 24, country_name: 'United Kingdom', iso_code: 'GB', iso3_code: 'GBR', lat: '55.378000', lon: '-3.435000', contact_count: 5740371, company_count: 1794119, percentage: 7.2, region: 'EMEA' },
      { country_id: 26, country_name: 'Germany', iso_code: 'DE', iso3_code: 'DEU', lat: '51.165000', lon: '10.451000', contact_count: 4890024, company_count: 1528357, percentage: 6.1, region: 'EMEA' },
      { country_id: 29, country_name: 'France', iso_code: 'FR', iso3_code: 'FRA', lat: '46.227000', lon: '2.213000', contact_count: 3508067, company_count: 1096518, percentage: 4.4, region: 'EMEA' },
      { country_id: 3, country_name: 'Brazil', iso_code: 'BR', iso3_code: 'BRA', lat: '-14.235000', lon: '-51.925000', contact_count: 3136969, company_count: 980475, percentage: 3.9, region: 'LATAM' },
      { country_id: 2, country_name: 'Canada', iso_code: 'CA', iso3_code: 'CAN', lat: '56.130000', lon: '-106.346000', contact_count: 2999975, company_count: 937850, percentage: 3.7, region: 'NORTH_AMERICA' },
      { country_id: 14, country_name: 'Australia', iso_code: 'AU', iso3_code: 'AUS', lat: '-25.274000', lon: '133.775000', contact_count: 2900154, company_count: 906566, percentage: 3.6, region: 'APAC' },
      { country_id: 4, country_name: 'Mexico', iso_code: 'MX', iso3_code: 'MEX', lat: '23.634000', lon: '-102.552000', contact_count: 2479083, company_count: 774935, percentage: 3.1, region: 'LATAM' },
      { country_id: 16, country_name: 'Japan', iso_code: 'JP', iso3_code: 'JPN', lat: '36.204000', lon: '138.252000', contact_count: 2200075, company_count: 687846, percentage: 2.7, region: 'APAC' },
      { country_id: 30, country_name: 'Netherlands', iso_code: 'NL', iso3_code: 'NLD', lat: '52.132000', lon: '5.291000', contact_count: 1913575, company_count: 598382, percentage: 2.4, region: 'EMEA' },
      { country_id: 32, country_name: 'Italy', iso_code: 'IT', iso3_code: 'ITA', lat: '41.871000', lon: '12.567000', contact_count: 1594645, company_count: 498843, percentage: 2.0, region: 'EMEA' },
      { country_id: 31, country_name: 'Spain', iso_code: 'ES', iso3_code: 'ESP', lat: '40.463000', lon: '-3.749000', contact_count: 1488365, company_count: 465449, percentage: 1.9, region: 'EMEA' },
      { country_id: 15, country_name: 'Singapore', iso_code: 'SG', iso3_code: 'SGP', lat: '1.352000', lon: '103.819000', contact_count: 1450207, company_count: 453565, percentage: 1.8, region: 'APAC' },
      { country_id: 20, country_name: 'South Korea', iso_code: 'KR', iso3_code: 'KOR', lat: '35.907000', lon: '127.766000', contact_count: 1100197, company_count: 344192, percentage: 1.4, region: 'APAC' },
      { country_id: 28, country_name: 'Switzerland', iso_code: 'CH', iso3_code: 'CHE', lat: '46.818000', lon: '8.227000', contact_count: 1042148, company_count: 326100, percentage: 1.3, region: 'EMEA' },
      { country_id: 33, country_name: 'Sweden', iso_code: 'SE', iso3_code: 'SWE', lat: '60.128000', lon: '18.643000', contact_count: 978354, company_count: 306173, percentage: 1.2, region: 'EMEA' },
      { country_id: 5, country_name: 'Colombia', iso_code: 'CO', iso3_code: 'COL', lat: '4.570000', lon: '-74.297000', contact_count: 931080, company_count: 291203, percentage: 1.2, region: 'LATAM' },
      { country_id: 39, country_name: 'United Arab Emirates', iso_code: 'AE', iso3_code: 'ARE', lat: '23.424000', lon: '53.847000', contact_count: 903879, company_count: 282744, percentage: 1.1, region: 'EMEA' },
      { country_id: 17, country_name: 'Indonesia', iso_code: 'ID', iso3_code: 'IDN', lat: '-0.789000', lon: '113.921000', contact_count: 850253, company_count: 266098, percentage: 1.1, region: 'APAC' },
      { country_id: 27, country_name: 'Austria', iso_code: 'AT', iso3_code: 'AUT', lat: '47.516000', lon: '14.550000', contact_count: 765644, company_count: 239671, percentage: 1.0, region: 'EMEA' },
      { country_id: 40, country_name: 'Saudi Arabia', iso_code: 'SA', iso3_code: 'SAU', lat: '23.885000', lon: '45.079000', contact_count: 723186, company_count: 226300, percentage: 0.9, region: 'EMEA' },
      { country_id: 18, country_name: 'Malaysia', iso_code: 'MY', iso3_code: 'MYS', lat: '4.210000', lon: '101.975000', contact_count: 620264, company_count: 194239, percentage: 0.8, region: 'APAC' },
      { country_id: 6, country_name: 'Peru', iso_code: 'PE', iso3_code: 'PER', lat: '-9.189000', lon: '-75.015000', contact_count: 586924, company_count: 183635, percentage: 0.7, region: 'LATAM' },
      { country_id: 41, country_name: 'South Africa', iso_code: 'ZA', iso3_code: 'ZAF', lat: '-30.559000', lon: '22.937000', contact_count: 584963, company_count: 183142, percentage: 0.7, region: 'EMEA' },
      { country_id: 19, country_name: 'Philippines', iso_code: 'PH', iso3_code: 'PHL', lat: '12.879000', lon: '121.774000', contact_count: 510388, company_count: 159983, percentage: 0.6, region: 'APAC' },
      { country_id: 7, country_name: 'Chile', iso_code: 'CL', iso3_code: 'CHL', lat: '-35.675000', lon: '-71.542000', contact_count: 475738, company_count: 148939, percentage: 0.6, region: 'LATAM' },
      { country_id: 34, country_name: 'Norway', iso_code: 'NO', iso3_code: 'NOR', lat: '60.472000', lon: '8.468000', contact_count: 446920, company_count: 140043, percentage: 0.6, region: 'EMEA' },
      { country_id: 8, country_name: 'Argentina', iso_code: 'AR', iso3_code: 'ARG', lat: '-38.416000', lon: '-63.616000', contact_count: 415059, company_count: 129960, percentage: 0.5, region: 'LATAM' },
      { country_id: 35, country_name: 'Denmark', iso_code: 'DK', iso3_code: 'DNK', lat: '56.263000', lon: '9.501000', contact_count: 404335, company_count: 126884, percentage: 0.5, region: 'EMEA' },
      { country_id: 21, country_name: 'New Zealand', iso_code: 'NZ', iso3_code: 'NZL', lat: '-40.900000', lon: '174.885000', contact_count: 320390, company_count: 100595, percentage: 0.4, region: 'APAC' },
      { country_id: 36, country_name: 'Finland', iso_code: 'FI', iso3_code: 'FIN', lat: '61.924000', lon: '25.748000', contact_count: 319210, company_count: 100157, percentage: 0.4, region: 'EMEA' },
      { country_id: 9, country_name: 'Costa Rica', iso_code: 'CR', iso3_code: 'CRI', lat: '9.748000', lon: '-83.753000', contact_count: 192409, company_count: 60470, percentage: 0.2, region: 'LATAM' },
      { country_id: 22, country_name: 'Vietnam', iso_code: 'VN', iso3_code: 'VNM', lat: '14.058000', lon: '108.277000', contact_count: 150508, company_count: 47600, percentage: 0.2, region: 'APAC' },
      { country_id: 11, country_name: 'Ecuador', iso_code: 'EC', iso3_code: 'ECU', lat: '-1.831000', lon: '-78.183000', contact_count: 131585, company_count: 41546, percentage: 0.2, region: 'LATAM' },
      { country_id: 10, country_name: 'Venezuela', iso_code: 'VE', iso3_code: 'VEN', lat: '6.423000', lon: '-66.589000', contact_count: 96330, company_count: 30616, percentage: 0.1, region: 'LATAM' },
      { country_id: 12, country_name: 'Bolivia', iso_code: 'BO', iso3_code: 'BOL', lat: '-16.290000', lon: '-63.588000', contact_count: 55931, company_count: 18211, percentage: 0.1, region: 'LATAM' },
    ],
    job_level_breakdown: [
      { job_level_name: 'CXO / C-Suite', percentage: 12 },
      { job_level_name: 'Vice President (VP)', percentage: 14 },
      { job_level_name: 'Director', percentage: 24 },
      { job_level_name: 'Manager / Lead', percentage: 28 },
      { job_level_name: 'Senior Practitioner', percentage: 16 },
      { job_level_name: 'Entry Level', percentage: 6 },
    ],
  },
}

function getUpstreamUrls() {
  const statsUrl = process.env.TGS_AUDIENCE_API_URL || 'https://tgstechinfo.net/api/audience/stats'
  const metadataUrl =
    process.env.TGS_AUDIENCE_METADATA_URL ||
    statsUrl.replace(/\/stats\/?$/, '/metadata')

  return {
    metadata: {
      primary: metadataUrl,
      dev: 'http://localhost:5000/api/audience/metadata',
    },
    stats: {
      primary: statsUrl,
      dev: 'http://localhost:5000/api/audience/stats',
    },
  }
}

async function fetchUpstreamJson(primaryUrl, devUrl, options = {}) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 4500)

  try {
    let response
    try {
      response = await fetch(primaryUrl, {
        ...options,
        headers: {
          Accept: 'application/json',
          ...(options.headers || {}),
        },
        signal: controller.signal,
      })
    } catch (primaryErr) {
      if (process.env.NODE_ENV !== 'production') {
        response = await fetch(devUrl, {
          ...options,
          headers: {
            Accept: 'application/json',
            ...(options.headers || {}),
          },
          signal: controller.signal,
        })
      } else {
        throw primaryErr
      }
    }

    if (!response || !response.ok) {
      throw new Error(`Upstream returned ${response ? response.status : 'no response'}`)
    }

    return await response.json()
  } finally {
    clearTimeout(timeoutId)
  }
}

function isCacheFresh(entry) {
  if (!entry.data) return false
  const ttl = entry.isFallback ? FALLBACK_TTL_MS : CACHE_TTL_MS
  return Date.now() - entry.timestamp < ttl
}

function normalizeLivePayload(json) {
  if (!json || typeof json !== 'object') return json
  if (json.fallback === undefined) {
    return { ...json, fallback: false }
  }
  return json
}

router.get('/metadata', async (req, res) => {
  if (isCacheFresh(cacheStore.metadata)) {
    return res.json(cacheStore.metadata.data)
  }

  const urls = getUpstreamUrls()
  try {
    const data = normalizeLivePayload(
      await fetchUpstreamJson(urls.metadata.primary, urls.metadata.dev, { method: 'GET' })
    )
    cacheStore.metadata = { data, timestamp: Date.now(), isFallback: false }
    return res.json(data)
  } catch (error) {
    if (cacheStore.metadata.data && !cacheStore.metadata.isFallback) {
      return res.json(cacheStore.metadata.data)
    }
    cacheStore.metadata = { data: FALLBACK_METADATA, timestamp: Date.now(), isFallback: true }
    return res.json(FALLBACK_METADATA)
  }
})

async function handleStatsRequest(req, res, method) {
  const body = method === 'POST' && req.body && typeof req.body === 'object' ? req.body : {}
  const isDefaultQuery = Object.keys(body).length === 0

  if (isDefaultQuery && isCacheFresh(cacheStore.stats)) {
    return res.json(cacheStore.stats.data)
  }

  const urls = getUpstreamUrls()
  const fetchOptions =
    method === 'POST'
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : { method: 'GET' }

  try {
    const data = normalizeLivePayload(
      await fetchUpstreamJson(urls.stats.primary, urls.stats.dev, fetchOptions)
    )
    if (isDefaultQuery) {
      cacheStore.stats = { data, timestamp: Date.now(), isFallback: false }
    }
    return res.json(data)
  } catch (error) {
    if (isDefaultQuery && cacheStore.stats.data && !cacheStore.stats.isFallback) {
      return res.json(cacheStore.stats.data)
    }
    if (isDefaultQuery) {
      cacheStore.stats = { data: FALLBACK_STATS, timestamp: Date.now(), isFallback: true }
    }
    return res.json(FALLBACK_STATS)
  }
}

router.get('/stats', (req, res) => handleStatsRequest(req, res, 'GET'))
router.post('/stats', (req, res) => handleStatsRequest(req, res, 'POST'))

export default router
