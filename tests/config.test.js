import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG, locationFor, tripDays } from "../js/config.js";

test("trip spans 16 days", () => {
  const days = tripDays();
  assert.equal(days.length, 16);
  assert.equal(days[0], "2026-07-20");
  assert.equal(days.at(-1), "2026-08-04");
});
test("camping days resolve to Lake George, others Albany", () => {
  assert.equal(locationFor("2026-07-23").name, "Lake George");
  assert.equal(locationFor("2026-07-20").name, "Albany");
});
test("calendar id present", () => {
  assert.match(CONFIG.calendarId, /@group\.calendar\.google\.com$/);
});
