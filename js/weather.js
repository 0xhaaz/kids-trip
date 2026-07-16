import { CONFIG, locationFor } from "./config.js";
import { dailySummary, aqiSummary, pollenSummary, activeAlerts } from "./weather-core.js";

const HOUR = 3600_000;
const mem = new Map(); // per-location upstream payloads

async function getJSON(url, headers = {}) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.json();
}

async function upstream(loc) {
  const key = `${loc.lat},${loc.lon}`;
  if (mem.has(key)) return mem.get(key);
  const p = (async () => {
    const [nws, aq, pollen, alerts] = await Promise.allSettled([
      getJSON(`https://api.weather.gov/points/${loc.lat},${loc.lon}`)
        .then((pt) => getJSON(pt.properties.forecast)),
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
      CONFIG.pollenApiKey
        ? getJSON(
            `https://pollen.googleapis.com/v1/forecast:lookup?key=${CONFIG.pollenApiKey}` +
            `&location.latitude=${loc.lat}&location.longitude=${loc.lon}&days=5`,
          )
        : Promise.resolve(null),
      getJSON(`https://api.weather.gov/alerts/active?point=${loc.lat},${loc.lon}`),
    ]);
    return {
      periods: nws.status === "fulfilled" ? nws.value.properties.periods : null,
      hourly: aq.status === "fulfilled" ? aq.value.hourly : null,
      dailyInfo: pollen.status === "fulfilled" ? pollen.value?.dailyInfo ?? null : null,
      alertFeatures: alerts.status === "fulfilled" ? alerts.value.features : [],
    };
  })();
  mem.set(key, p);
  return p;
}

export async function loadDayWeather(dateStr, { force = false } = {}) {
  const loc = locationFor(dateStr);
  const cacheKey = `wx:${dateStr}:${loc.name}`;
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(cacheKey) ?? "null"); }
  catch { try { localStorage.removeItem(cacheKey); } catch {} } // corrupted/blocked storage must not break the never-rejects contract
  if (!force && cached && Date.now() - cached.at < HOUR) return { ...cached.data, stale: false };
  try {
    const up = await upstream(loc);
    const data = {
      temps: up.periods ? dailySummary(up.periods, dateStr) : null,
      air: up.hourly ? aqiSummary(up.hourly, dateStr) : null,
      pollen: up.dailyInfo ? pollenSummary(up.dailyInfo, dateStr) : null,
      alerts: activeAlerts(up.alertFeatures),
      asOf: new Date().toISOString(),
    };
    if (data.temps || data.air) {
      localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data }));
      return { ...data, stale: !data.temps }; // partial success without temps is not "fresh"
    }
    // allSettled never throws, so a total outage lands here, not in catch: prefer stale cache over blanks
    if (cached) return { ...cached.data, stale: true };
    return { ...data, stale: true };
  } catch {
    if (cached) return { ...cached.data, stale: true };
    return { temps: null, air: null, pollen: null, alerts: [], asOf: null, stale: true };
  }
}

export function clearWeatherMemo() { mem.clear(); }
