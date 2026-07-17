import test from "node:test";
import assert from "node:assert/strict";
import {
  eventDayNY, groupEventsByDay, parseKind, movePayload,
  encodePackState, decodePackState, timeLabelNY,
} from "../js/gcal-core.js";

const timed = {
  id: "e1",
  summary: "Breakfast",
  description: "notes\n#trip:breakfast",
  start: { dateTime: "2026-07-20T10:00:00-04:00" },
  end: { dateTime: "2026-07-20T11:00:00-04:00" },
};
const allDayMulti = {
  id: "e2",
  summary: "Camping",
  description: "#trip:camping",
  start: { date: "2026-07-22" },
  end: { date: "2026-07-25" }, // exclusive
};

test("eventDayNY handles dateTime and date", () => {
  assert.equal(eventDayNY(timed), "2026-07-20");
  assert.equal(eventDayNY(allDayMulti), "2026-07-22");
});
test("parseKind", () => {
  assert.equal(parseKind(timed.description), "breakfast");
  assert.equal(parseKind("no tag here"), null);
  assert.equal(parseKind(undefined), null);
});
test("groupEventsByDay spreads multi-day events", () => {
  const days = ["2026-07-20", "2026-07-21", "2026-07-22", "2026-07-23", "2026-07-24", "2026-07-25"];
  const m = groupEventsByDay([timed, allDayMulti], days);
  assert.equal(m.get("2026-07-20").length, 1);
  assert.equal(m.get("2026-07-22")[0].id, "e2");
  assert.equal(m.get("2026-07-24")[0].id, "e2");
  assert.equal(m.get("2026-07-25").length, 0); // end exclusive
});
test("movePayload shifts timed event keeping time and offset", () => {
  const p = movePayload(timed, "2026-07-22");
  assert.equal(p.start.dateTime, "2026-07-22T10:00:00-04:00");
  assert.equal(p.end.dateTime, "2026-07-22T11:00:00-04:00");
});
test("movePayload shifts all-day span preserving duration", () => {
  const p = movePayload(allDayMulti, "2026-07-23");
  assert.deepEqual(p, { start: { date: "2026-07-23" }, end: { date: "2026-07-26" } });
});
test("pack state round-trips", () => {
  const s = new Set(["g1", "d3"]);
  assert.deepEqual(decodePackState(encodePackState(s)), s);
  assert.deepEqual(decodePackState(""), new Set());
  assert.deepEqual(decodePackState(undefined), new Set());
});
test("timeLabelNY", () => {
  assert.equal(timeLabelNY(timed), "10:00 AM");
  assert.equal(timeLabelNY(allDayMulti), "all day");
});
