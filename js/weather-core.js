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

export function pollenSummary(dailyInfo, dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const day = dailyInfo.find(
    (di) => di.date.year === y && di.date.month === m && di.date.day === d,
  );
  if (!day) return null;
  const val = (code) =>
    day.pollenTypeInfo.find((p) => p.code === code)?.indexInfo?.value ?? 0;
  const s = { tree: val("TREE"), grass: val("GRASS"), weed: val("WEED") };
  const [worstName, worstVal] = Object.entries(s).sort((a, b) => b[1] - a[1])[0];
  const cat = day.pollenTypeInfo.find((p) => p.code === worstName.toUpperCase())
    ?.indexInfo?.category ?? "";
  return {
    ...s,
    worst: `${worstName[0].toUpperCase()}${worstName.slice(1)} ${cat}`.trim(),
    warn: worstVal >= 4,
  };
}

export function activeAlerts(features) {
  return (features ?? []).map((f) => ({
    event: f.properties.event,
    headline: f.properties.headline,
  }));
}
