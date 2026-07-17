import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dailySummary, modelDailySummary, aqiSummary, airnowSummary, conditionIcon, activeAlerts } from "../js/weather-core.js";

const nws = JSON.parse(readFileSync(new URL("./fixtures/nws-forecast.json", import.meta.url)));
const aq = JSON.parse(readFileSync(new URL("./fixtures/aq-hourly.json", import.meta.url)));
const airnowForecast = JSON.parse(readFileSync(new URL("./fixtures/airnow-forecast.json", import.meta.url)));
const airnowObs = JSON.parse(readFileSync(new URL("./fixtures/airnow-obs.json", import.meta.url)));
const om = JSON.parse(readFileSync(new URL("./fixtures/om-daily.json", import.meta.url)));

test("dailySummary picks hi from day, lo from night, max precip", () => {
  const s = dailySummary(nws.periods, "2026-07-20");
  assert.deepEqual(s, { hi: 88, lo: 66, precip: 40, short: "Chance Thunderstorms" });
});
test("dailySummary null when date missing", () => {
  assert.equal(dailySummary(nws.periods, "2026-07-25"), null);
});
test("dailySummary handles null precip", () => {
  assert.equal(dailySummary(nws.periods, "2026-07-21").precip, 0);
});

test("modelDailySummary rounds hi from max and lo from min", () => {
  const s = modelDailySummary(om.daily, "2026-07-20");
  assert.deepEqual(s, { hi: 88, lo: 66, precip: 40, short: "Clear", source: "model" });
});
test("modelDailySummary defaults null precip to 0", () => {
  assert.equal(modelDailySummary(om.daily, "2026-07-21").precip, 0);
});
test("modelDailySummary null when date missing", () => {
  assert.equal(modelDailySummary(om.daily, "2026-07-25"), null);
});
test("modelDailySummary maps WMO weather codes to short text", () => {
  const cases = [
    [0, "Clear"], [1, "Partly cloudy"], [2, "Partly cloudy"], [3, "Overcast"],
    [45, "Fog"], [48, "Fog"],
    [51, "Drizzle"], [55, "Drizzle"], [57, "Drizzle"],
    [61, "Rain"], [65, "Rain"], [67, "Rain"],
    [71, "Snow"], [75, "Snow"], [77, "Snow"],
    [80, "Showers"], [82, "Showers"],
    [85, "Snow showers"], [86, "Snow showers"],
    [95, "Thunderstorms"], [99, "Thunderstorms"],
    [4, "Cloudy"], [999, "Cloudy"],
  ];
  for (const [code, expected] of cases) {
    const daily = {
      time: ["2026-01-01"], temperature_2m_max: [50], temperature_2m_min: [30],
      precipitation_probability_max: [0], weather_code: [code],
    };
    assert.equal(modelDailySummary(daily, "2026-01-01").short, expected, `${code} -> ${expected}`);
  }
});
test("aqiSummary takes worst hour of the date and flags warn+smoke", () => {
  const s = aqiSummary(aq.hourly, "2026-07-20");
  assert.equal(s.aqi, 132);
  assert.equal(s.label, "Unhealthy (sensitive)");
  assert.equal(s.warn, true);
  assert.equal(s.smoke, true); // pm2.5 61.5 > 35
});
test("aqiSummary good day", () => {
  const s = aqiSummary(aq.hourly, "2026-07-21");
  assert.equal(s.warn, false);
  assert.equal(s.smoke, false);
});
test("activeAlerts extracts event and headline", () => {
  const feats = [{ properties: { event: "Tornado Watch", headline: "Tornado Watch until 9PM" } }];
  assert.deepEqual(activeAlerts(feats), [{ event: "Tornado Watch", headline: "Tornado Watch until 9PM" }]);
});

test("airnowSummary matches trailing-space forecast dates and skips AQI:-1", () => {
  // todayStr far from dateStr so obs never merge in — isolates forecast-only behavior
  const s = airnowSummary(airnowForecast, [], "2026-07-20", "2099-01-01");
  assert.equal(s.aqi, 110); // PM2.5 110 beats O3 54; PM10 -1 is skipped, not treated as max
  assert.equal(s.label, "Unhealthy");
  assert.equal(s.warn, true); // Category.Number 4 >= 3
  assert.equal(s.smoke, true); // PM2.5 candidate with AQI > 100
  assert.equal(s.source, "airnow");
});
test("airnowSummary merges obs into the max only when dateStr === todayStr", () => {
  const s = airnowSummary(airnowForecast, airnowObs, "2026-07-20", "2026-07-20");
  assert.equal(s.aqi, 150); // obs PM2.5 150 beats forecast PM2.5 110
  assert.equal(s.label, "Unhealthy");
  assert.equal(s.warn, true);
  assert.equal(s.smoke, true);
});
test("airnowSummary excludes obs when dateStr !== todayStr, even if obs AQI is higher", () => {
  const s = airnowSummary(airnowForecast, airnowObs, "2026-07-20", "2026-07-21");
  assert.equal(s.aqi, 110); // obs's 150 is never considered
});
test("airnowSummary good day: warn and smoke both false", () => {
  const s = airnowSummary(airnowForecast, [], "2026-07-21", "2099-01-01");
  assert.equal(s.aqi, 40);
  assert.equal(s.warn, false);
  assert.equal(s.smoke, false);
});
test("airnowSummary null when every candidate for the date is AQI:-1", () => {
  assert.equal(airnowSummary(airnowForecast, [], "2026-07-22", "2099-01-01"), null);
});
test("airnowSummary null beyond forecast coverage", () => {
  assert.equal(airnowSummary(airnowForecast, [], "2026-07-25", "2099-01-01"), null);
});

test("conditionIcon maps shortForecast text to an icon name", () => {
  const cases = [
    ["Chance Thunderstorms", "storm"],
    ["Severe Thunderstorms", "storm"],
    ["Rain Showers", "rain"],
    ["Light Rain", "rain"],
    ["Drizzle", "rain"],
    ["Snow Flurries", "snow"],
    ["Sleet", "snow"],
    ["Freezing Ice Pellets", "snow"],
    ["Patchy Fog", "fog"],
    ["Haze", "fog"],
    ["Widespread Smoke", "fog"],
    ["Sunny", "sun"],
    ["Mostly Clear", "sun"],
    ["Fair", "sun"],
    ["Partly Cloudy", "cloud"],
    ["Overcast", "cloud"],
    [undefined, "cloud"],
    [null, "cloud"],
  ];
  for (const [input, expected] of cases) {
    assert.equal(conditionIcon(input), expected, `${input} -> ${expected}`);
  }
});
