/*
 * Weather proxy + cache for widgets/weather/
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS
 *   The widget used to call Open-Meteo straight from the visitor's browser.
 *   Two problems with that:
 *
 *   1. Open-Meteo is free and rate limited. Every visitor spent our quota, and
 *      we earned a 429 in a single afternoon of testing on Dec 5 2026. When it
 *      429s, the card renders half-empty.
 *
 *   2. The fix in #23 caches the last good reading in localStorage. On the
 *      homepage this widget is a cross-origin iframe, which makes that
 *      third-party storage - and Safari may refuse it outright. iOS and Mac
 *      are the most engaged real traffic on this site, so the fix helped
 *      least exactly where it mattered most.
 *
 *   Caching on the server fixes both at once. Every visitor now hits our own
 *   CDN instead of Open-Meteo, so the upstream sees a handful of calls a day
 *   rather than one per visitor, and the resilience no longer depends on what
 *   the visitor's browser allows.
 *
 * HOW THE CACHING WORKS
 *   netlify-cdn-cache-control governs Netlify's edge, separately from what the
 *   browser is told:
 *     durable                 use the shared cache, not just one edge node
 *     s-maxage=600            one upstream call per 10 minutes, at most
 *     stale-while-revalidate  serve the cached copy instantly, refresh behind
 *     stale-if-error=86400    if Open-Meteo is down, keep serving the last
 *                             good reading for up to a day
 *   The error path deliberately sets s-maxage=0 so a failure never replaces a
 *   good cached response.
 *
 * WHY A FIXED SET OF URLS
 *   The upstream URL is built here, never taken from the query string. A proxy
 *   that forwards an arbitrary URL is an open proxy, and this one is public.
 *   ?set= only chooses between the three requests the widget actually makes.
 */

// Must stay in step with CITIES in widgets/weather/index.html - same cities,
// same order. The widget checks the length of what comes back and hides the
// comparison rather than captioning the wrong city, so drift fails safe.
const CITIES = [
  [41.88, -87.63], [40.71, -74.01], [43.65, -79.38],
  [44.98, -93.27], [42.33, -83.05], [42.36, -71.06],
  [39.95, -75.17], [41.50, -81.69], [40.44, -80.00],
  [39.96, -83.00], [39.77, -86.16], [43.04, -87.91]
];

const LAT = 26.3398, LON = -81.7787;        // Bonita Springs, FL
const GULF_LAT = 26.33, GULF_LON = -81.90;  // Gulf point off Bonita Beach

const UPSTREAM = {
  now: 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset,uv_index_max' +
    '&hourly=temperature_2m,precipitation_probability,weather_code' +
    '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=America%2FNew_York&forecast_days=7',

  cities: 'https://api.open-meteo.com/v1/forecast' +
    '?latitude=' + CITIES.map(c => c[0]).join(',') +
    '&longitude=' + CITIES.map(c => c[1]).join(',') +
    '&current=temperature_2m&temperature_unit=fahrenheit',

  gulf: 'https://marine-api.open-meteo.com/v1/marine?latitude=' + GULF_LAT + '&longitude=' + GULF_LON +
    '&current=sea_surface_temperature&temperature_unit=fahrenheit&timezone=America%2FNew_York'
};

const JSON_TYPE = 'application/json; charset=utf-8';

// Googlebot finds '/api/weather' as a string in the weather widget's
// JavaScript and calls it with no query string, which answers 400. That is
// correct for the endpoint but it showed up in Search Console as a crawl
// error. A _headers rule does not fix it: Netlify applies _headers to static
// files only, never to a function's response, so the header has to be set
// here. Every path below carries it, including the error paths, because those
// are the ones a crawler actually reaches.
const NO_ROBOTS = { 'x-robots-tag': 'noindex' };

export default async (req) => {
  const set = new URL(req.url).searchParams.get('set');
  const upstream = UPSTREAM[set];

  if (!upstream) {
    return new Response(JSON.stringify({ error: 'unknown set' }), {
      status: 400,
      headers: { 'content-type': JSON_TYPE, 'cache-control': 'no-store', ...NO_ROBOTS }
    });
  }

  try {
    const r = await fetch(upstream, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error('upstream ' + r.status);
    const body = await r.text();
    JSON.parse(body); // never cache something that is not JSON

    return new Response(body, {
      status: 200,
      headers: {
        'content-type': JSON_TYPE,
        // What the browser keeps, kept short so a visitor is never far behind.
        'cache-control': 'public, max-age=300',
        // What the edge keeps, which is where the real saving is.
        // 'durable' is not optional: without it Netlify reports
        // `cache-status: "Netlify Durable"; fwd=bypass` and every request
        // goes upstream, which defeats the entire point of this function.
        // Measured on the deploy preview before this directive was added:
        // three consecutive calls, three misses.
        'netlify-cdn-cache-control':
          'public, durable, s-maxage=600, stale-while-revalidate=86400, stale-if-error=86400',
        ...NO_ROBOTS
      }
    });
  } catch (e) {
    // s-maxage=0: a failure must not evict the good copy the edge is holding.
    return new Response(JSON.stringify({ error: 'upstream unavailable' }), {
      status: 502,
      headers: {
        'content-type': JSON_TYPE,
        'cache-control': 'no-store',
        'netlify-cdn-cache-control': 'public, durable, s-maxage=0, stale-if-error=86400',
        ...NO_ROBOTS
      }
    });
  }
};

export const config = { path: '/api/weather' };
