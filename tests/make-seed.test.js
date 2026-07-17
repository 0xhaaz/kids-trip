import test from "node:test";
import assert from "node:assert/strict";
import { buildIcs } from "../tools/make-seed.js";

const ics = buildIcs({
  outbound: { num: "WN9999" },
  inbound: { num: "WN8888" },
  campsiteUrl: "https://maps.example/campsite",
  parkingUrl: "https://maps.example/parking",
  confCode: "TEST00",
});

test("camping description carries the private pins", () => {
  assert.ok(ics.includes("https://maps.example/campsite"));
  assert.ok(ics.includes("https://maps.example/parking"));
});
test("contains calendar wrapper and 7 events", () => {
  assert.ok(ics.startsWith("BEGIN:VCALENDAR"));
  assert.ok(ics.trimEnd().endsWith("END:VCALENDAR"));
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 7);
});
test("camping is an all-day span Jul 22-25 exclusive", () => {
  assert.match(ics, /DTSTART;VALUE=DATE:20260722/);
  assert.match(ics, /DTEND;VALUE=DATE:20260725/);
});
test("kinds are tagged", () => {
  for (const k of ["flight", "breakfast", "tjs", "packing", "camping", "drivein"]) {
    assert.ok(ics.includes(`#trip:${k}`), k);
  }
});
test("flight numbers and conf code present", () => {
  assert.ok(ics.includes("WN9999"));
  assert.ok(ics.includes("TEST00"));
});
