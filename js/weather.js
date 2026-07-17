import { CONFIG, locationFor } from "./config.js";
import { dailySummary, modelDailySummary, aqiSummary, airnowSummary, activeAlerts } from "./weather-core.js";

const HOUR = 3600_000;
const mem = new Map(); // per-location upstream payloads

async function getJSON(url, headers = {}) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

function todayNY() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
}

async function upstream(loc) {
  const key = `${loc.lat},${loc.lon}`;
  if (mem.has(key)) return mem.get(key);
  const p = (async () => {
    const [nws, dailyFc, aq, airnowFc, airnowObs, alerts] = await Promise.allSettled([
      getJSON(`https://api.weather.gov/points/${loc.lat},${loc.lon}`)
        .then((pt) => getJSON(pt.properties.forecast)),
      // Open-Meteo 16-day daily model forecast — fills in the days NWS's ~7-day horizon can't reach
      getJSON(
        `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
        `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code` +
        `&timezone=America%2FNew_York&forecast_days=16`,
      ),
      (() => {
        // Open-Meteo AQ forecasts only ~4 days ahead; a range past the horizon 400s the whole batch
        const horizon = new Date(Date.now() + 4 * 86_400_000).toISOString().slice(0, 10);
        const end = CONFIG.tripEnd < horizon ? CONFIG.tripEnd : horizon;
        const start = CONFIG.tripStart < horizon ? CONFIG.tripStart : horizon;
        return getJSON(
          `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${loc.lat}&longitude=${loc.lon}` +
          `&hourly=us_aqi,pm2_5&timezone=America%2FNew_York&start_date=${start}&end_date=${end}`,
        );
      })(),
      CONFIG.airnowApiKey
        ? getJSON(
            `https://www.airnowapi.org/aq/forecast/latLong/?format=application/json&latitude=${loc.lat}&longitude=${loc.lon}&API_KEY=${CONFIG.airnowApiKey}`,
          )
        : Promise.resolve(null),
      CONFIG.airnowApiKey
        ? getJSON(
            `https://www.airnowapi.org/aq/observation/latLong/current/?format=application/json&latitude=${loc.lat}&longitude=${loc.lon}&distance=50&API_KEY=${CONFIG.airnowApiKey}`,
          )
        : Promise.resolve(null),
      getJSON(`https://api.weather.gov/alerts/active?point=${loc.lat},${loc.lon}`),
    ]);
    return {
      periods: nws.status === "fulfilled" ? nws.value.properties.periods : null,
      daily: dailyFc.status === "fulfilled" ? dailyFc.value.daily : null,
      hourly: aq.status === "fulfilled" ? aq.value.hourly : null,
      airnowForecast: airnowFc.status === "fulfilled" ? airnowFc.value : null,
      airnowObs: airnowObs.status === "fulfilled" ? airnowObs.value : null,
      alertFeatures: alerts.status === "fulfilled" ? alerts.value.features : [],
    };
  })();
  mem.set(key, p);
  return p;
}

export async function loadDayWeather(dateStr, { force = false } = {}) {
  const loc = locationFor(dateStr);
  const cacheKey = `wx2:${dateStr}:${loc.name}`;
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(cacheKey) ?? "null"); }
  catch { try { localStorage.removeItem(cacheKey); } catch {} } // corrupted/blocked storage must not break the never-rejects contract
  if (!force && cached && Date.now() - cached.at < HOUR) return { ...cached.data, stale: false };
  try {
    const up = await upstream(loc);
    const airnowAir = airnowSummary(up.airnowForecast ?? [], up.airnowObs ?? [], dateStr, todayNY());
    const openMeteoAir = up.hourly ? aqiSummary(up.hourly, dateStr) : null;
    const air = airnowAir ?? (openMeteoAir ? { ...openMeteoAir, source: "model" } : null);
    if (air) air.smoke = !!airnowAir?.smoke || !!openMeteoAir?.smoke;
    const nws = up.periods ? dailySummary(up.periods, dateStr) : null;
    const temps = nws ? { ...nws, source: "nws" } : (up.daily ? modelDailySummary(up.daily, dateStr) : null);
    const data = {
      temps,
      air,
      alerts: activeAlerts(up.alertFeatures),
      asOf: new Date().toISOString(),
    };
    if (data.temps || data.air) {
      localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data }));
      return { ...data, stale: false }; // temps-less success = beyond forecast range (shown per-day); stale strictly means cache-served/failed
    }
    // allSettled never throws, so a total outage lands here, not in catch: prefer stale cache over blanks
    if (cached) return { ...cached.data, stale: true };
    return { ...data, stale: true };
  } catch {
    if (cached) return { ...cached.data, stale: true };
    return { temps: null, air: null, alerts: [], asOf: null, stale: true };
  }
}

export function clearWeatherMemo() { mem.clear(); }
