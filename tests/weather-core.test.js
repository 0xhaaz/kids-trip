import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dailySummary, aqiSummary, pollenSummary, activeAlerts } from "../js/weather-core.js";

const nws = JSON.parse(readFileSync(new URL("./fixtures/nws-forecast.json", import.meta.url)));
const aq = JSON.parse(readFileSync(new URL("./fixtures/aq-hourly.json", import.meta.url)));
const pollen = JSON.parse(readFileSync(new URL("./fixtures/pollen.json", import.meta.url)));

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
test("pollenSummary maps types and flags high", () => {
  const s = pollenSummary(pollen.dailyInfo, "2026-07-20");
  assert.deepEqual(s, { tree: 1, grass: 4, weed: 2, worst: "Grass High", warn: true });
});
test("pollenSummary null beyond horizon", () => {
  assert.equal(pollenSummary(pollen.dailyInfo, "2026-07-28"), null);
});
test("activeAlerts extracts event and headline", () => {
  const feats = [{ properties: { event: "Tornado Watch", headline: "Tornado Watch until 9PM" } }];
  assert.deepEqual(activeAlerts(feats), [{ event: "Tornado Watch", headline: "Tornado Watch until 9PM" }]);
});
