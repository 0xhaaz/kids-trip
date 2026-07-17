const AQI_BANDS = [
  [50, "Good", false], [100, "Moderate", false],
  [150, "Unhealthy (sensitive)", true], [200, "Unhealthy", true],
  [300, "Very unhealthy", true], [Infinity, "Hazardous", true],
];

export function dailySummary(periods, dateStr) {
  const day = periods.filter((p) => p.startTime.startsWith(dateStr));
  if (day.length === 0) return null;
  const daytime = day.filter((p) => p.isDaytime);
  const night = day.filter((p) => !p.isDaytime);
  return {
    hi: Math.max(...(daytime.length ? daytime : day).map((p) => p.temperature)),
    lo: Math.min(...(night.length ? night : day).map((p) => p.temperature)),
    precip: Math.max(...day.map((p) => p.probabilityOfPrecipitation?.value ?? 0)),
    short: (daytime[0] ?? day[0]).shortForecast,
  };
}

const WMO_SHORT = [
  [(c) => c === 0, "Clear"],
  [(c) => c === 1 || c === 2, "Partly cloudy"],
  [(c) => c === 3, "Overcast"],
  [(c) => c === 45 || c === 48, "Fog"],
  [(c) => c >= 51 && c <= 57, "Drizzle"],
  [(c) => c >= 61 && c <= 67, "Rain"],
  [(c) => c >= 71 && c <= 77, "Snow"],
  [(c) => c >= 80 && c <= 82, "Showers"],
  [(c) => c === 85 || c === 86, "Snow showers"],
  [(c) => c >= 95 && c <= 99, "Thunderstorms"],
];

function wmoShort(code) {
  return WMO_SHORT.find(([test]) => test(code))?.[1] ?? "Cloudy";
}

export function modelDailySummary(daily, dateStr) {
  const idx = daily.time.indexOf(dateStr);
  if (idx < 0) return null;
  return {
    hi: Math.round(daily.temperature_2m_max[idx]),
    lo: Math.round(daily.temperature_2m_min[idx]),
    precip: daily.precipitation_probability_max[idx] ?? 0,
    short: wmoShort(daily.weather_code[idx]),
    source: "model",
  };
}

export function aqiSummary(hourly, dateStr) {
  const idx = hourly.time
    .map((t, i) => (t.startsWith(dateStr) ? i : -1))
    .filter((i) => i >= 0);
  if (idx.length === 0) return null;
  const aqi = Math.max(...idx.map((i) => hourly.us_aqi[i] ?? 0));
  const pm25 = Math.max(...idx.map((i) => hourly.pm2_5[i] ?? 0));
  const [, label, warn] = AQI_BANDS.find(([max]) => aqi <= max);
  return { aqi, pm25, label, warn, smoke: pm25 > 35 };
}

export function airnowSummary(forecastItems, obsItems, dateStr, todayStr) {
  const forecastCandidates = (forecastItems ?? []).filter(
    (i) => i.DateForecast?.trim() === dateStr && i.AQI >= 0,
  );
  const obsCandidates =
    dateStr === todayStr ? (obsItems ?? []).filter((i) => i.AQI >= 0) : [];
  const candidates = [...forecastCandidates, ...obsCandidates];
  if (candidates.length === 0) return null;
  const item = candidates.reduce((worst, i) => (i.AQI > worst.AQI ? i : worst));
  const smoke = candidates.some((i) => i.ParameterName === "PM2.5" && i.AQI > 100);
  return {
    aqi: item.AQI,
    label: item.Category.Name,
    warn: item.Category.Number >= 3,
    smoke,
    source: "airnow",
  };
}

const ICON_RULES = [
  [/thunder/, "storm"],
  [/rain|shower|drizzle/, "rain"],
  [/snow|flurr|sleet|ice/, "snow"],
  [/fog|haze|smoke/, "fog"],
  [/sunny|clear|fair/, "sun"],
];

export function conditionIcon(shortForecast) {
  const s = (shortForecast ?? "").toLowerCase();
  return ICON_RULES.find(([re]) => re.test(s))?.[1] ?? "cloud";
}

export function activeAlerts(features) {
  return (features ?? []).map((f) => ({
    event: f.properties.event,
    headline: f.properties.headline,
  }));
}
