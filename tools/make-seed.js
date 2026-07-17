// Generates seed.ics for one-time import into the shared trip calendar.
// PII (conf code) is allowed HERE ONLY because seed.ics is git-ignored;
// it is passed in at run time via confCode, never hardcoded.
import { writeFileSync } from "node:fs";

const TZ = "America/New_York";

function vevent({ uid, summary, description, start, end, allDay = false }) {
  const dt = allDay
    ? [`DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${end}`]
    : [`DTSTART;TZID=${TZ}:${start}`, `DTEND;TZID=${TZ}:${end}`];
  return [
    "BEGIN:VEVENT",
    `UID:${uid}@kids-trip`,
    `SUMMARY:${summary}`,
    ...dt,
    `DESCRIPTION:${description.replaceAll("\n", "\\n")}`,
    "END:VEVENT",
  ].join("\r\n");
}

export function buildIcs({ outbound, inbound, campsiteUrl, parkingUrl, confCode }) {
  const events = [
    vevent({
      uid: "flight-out", summary: "✈ Kids arrive — SW " + outbound.num,
      description: `Southwest ${outbound.num} MCO 6:30 AM → ALB 9:15 AM\nConf: ${confCode}\nStatus: https://www.southwest.com/air/flight-status/\n#trip:flight`,
      start: "20260720T063000", end: "20260720T091500",
    }),
    vevent({
      uid: "breakfast-0720", summary: "Breakfast",
      description: "Iron Gate Cafe or Son of Egg\n#trip:breakfast",
      start: "20260720T100000", end: "20260720T110000",
    }),
    vevent({
      uid: "tjs-0720", summary: "Trader Joe's run",
      description: "Wolf Rd or Glenmont\n#trip:tjs",
      start: "20260720T113000", end: "20260720T123000",
    }),
    vevent({
      uid: "packing-0721", summary: "Pack for camping",
      description: "#trip:packing",
      start: "20260721T140000", end: "20260721T160000",
    }),
    vevent({
      uid: "camping", summary: "Camping",
      description: `Campsite: ${campsiteUrl}\nParking: ${parkingUrl}\n#trip:camping`, allDay: true,
      start: "20260722", end: "20260725",
    }),
    vevent({
      uid: "drivein", summary: "Hi-Way Drive-In",
      description: "Lineup TBC — edit this description with showtimes\n#trip:drivein",
      start: "20260725T210000", end: "20260726T010000",
    }),
    vevent({
      uid: "flight-back", summary: "✈ Kids depart — SW " + inbound.num,
      description: `Southwest ${inbound.num} ALB 9:05 AM → MCO 12:00 PM\nConf: ${confCode}\nStatus: https://www.southwest.com/air/flight-status/\n#trip:flight`,
      start: "20260804T090500", end: "20260804T120000",
    }),
  ];
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//kids-trip//EN", ...events, "END:VCALENDAR", ""].join("\r\n");
}

if (process.argv[1].endsWith("make-seed.js")) {
  const [outNum, inNum, campsiteUrl, parkingUrl, confCode] = process.argv.slice(2);
  if (!outNum || !inNum || !campsiteUrl || !parkingUrl || !confCode) {
    console.error("usage: node tools/make-seed.js <outbound e.g. WN123> <inbound> <campsite-maps-url> <parking-maps-url> <conf-code>");
    process.exit(1);
  }
  writeFileSync("seed.ics", buildIcs({ outbound: { num: outNum }, inbound: { num: inNum }, campsiteUrl, parkingUrl, confCode }));
  console.log("wrote seed.ics — import into the shared calendar (calendar.google.com → Settings → Import & export → select the Kids Trip calendar)");
}
