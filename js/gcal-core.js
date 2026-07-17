const NY = "America/New_York";

export function shiftDate(dateStr, deltaDays) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}
function dayDelta(from, to) {
  return Math.round((new Date(`${to}T12:00:00Z`) - new Date(`${from}T12:00:00Z`)) / 86_400_000);
}

export function eventDayNY(event) {
  if (event.start.date) return event.start.date;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: NY, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(event.start.dateTime));
}

export function parseKind(description) {
  return description?.match(/#trip:([a-z]+)/)?.[1] ?? null;
}

export function groupEventsByDay(events, days) {
  const m = new Map(days.map((d) => [d, []]));
  for (const ev of events) {
    if (ev.start.date && ev.end?.date) {
      let d = ev.start.date;
      while (d < ev.end.date) { // end exclusive
        m.get(d)?.push(ev);
        d = shiftDate(d, 1);
      }
    } else {
      m.get(eventDayNY(ev))?.push(ev);
    }
  }
  return m;
}

export function movePayload(event, newDateStr) {
  const delta = dayDelta(eventDayNY(event), newDateStr);
  if (event.start.date) {
    return {
      start: { date: shiftDate(event.start.date, delta) },
      end: { date: shiftDate(event.end.date, delta) },
    };
  }
  const shiftDT = (dt) => {
    const [d, rest] = [dt.slice(0, 10), dt.slice(10)];
    return `${shiftDate(d, delta)}${rest}`;
  };
  return {
    start: { dateTime: shiftDT(event.start.dateTime) },
    end: { dateTime: shiftDT(event.end.dateTime) },
  };
}

export const encodePackState = (set) => [...set].sort().join(",");
export const decodePackState = (s) => new Set((s ?? "").split(",").filter(Boolean));

export function timeLabelNY(event) {
  if (event.start.date) return "all day";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: NY, hour: "numeric", minute: "2-digit",
  }).format(new Date(event.start.dateTime));
}
