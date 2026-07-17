import { CONFIG, tripDays } from "./config.js";
import { loadDayWeather, clearWeatherMemo } from "./weather.js";
import { groupEventsByDay, shiftDate } from "./gcal-core.js";
import * as gcal from "./gcal.js";
import { renderApp } from "./views.js";
import { openMoveDialog, openAddDialog, flashError } from "./dialogs.js";

const DEMO = new URLSearchParams(location.search).has("demo");

async function fetchJSON(path, fallback) {
  try {
    const r = await fetch(path);
    if (!r.ok) throw new Error(String(r.status));
    return await r.json();
  } catch { return fallback; } // the page must still boot if a static asset fails
}

const state = {
  view: "day",
  days: tripDays(),
  eventsByDay: new Map(),
  weatherByDay: {},
  signedIn: false,
  packChecked: new Set(),
  staticData: await fetchJSON("data/static.json", {}),
  packlists: await fetchJSON("data/packlists.json", {}),
  events: [],
};

const handlers = {
  onToggleView: (v) => { state.view = v; paint(); },
  onSignIn: () => { if (!CONFIG.googleClientId) { flashError("sign-in isn't configured yet — finish the Google Cloud setup in the README"); return; } gcal.signIn(); },
  onRefresh: async () => { clearWeatherMemo(); await loadWeather(true); paint(); },
  onMove: (ev) => openMoveDialog(ev, state.days, doMove),
  onDrop: (id, dateStr) => {
    const ev = state.events.find((e) => e.id === id);
    if (ev) doMove(ev, dateStr);
  },
  onAdd: () => openAddDialog(state.days, doAdd),
  onCheck: async (id, checked) => {
    checked ? state.packChecked.add(id) : state.packChecked.delete(id);
    if (DEMO) return;
    try { await gcal.setPackChecked(state.packChecked); }
    catch { flashError("check didn't save — try again"); }
  },
};

async function doMove(ev, dateStr) {
  if (!DEMO) {
    try { await gcal.moveEvent(ev, dateStr); }
    catch { flashError("move didn't save — try again"); return; }
    try { await loadEvents(); }
    catch { flashError("saved — refresh to see it"); }
  } else {
    ev.start = ev.start.date ? { date: dateStr } : { dateTime: `${dateStr}${ev.start.dateTime.slice(10)}` };
    state.eventsByDay = groupEventsByDay(state.events, state.days);
  }
  paint();
}

async function doAdd(fields) {
  if (!DEMO) {
    try { await gcal.createEvent(fields); }
    catch { flashError("add didn't save — try again"); return; }
    try { await loadEvents(); }
    catch { flashError("saved — refresh to see it"); }
  } else {
    const description = [fields.notes, fields.mapsUrl].filter(Boolean).join("\n");
    const start = fields.time ? { dateTime: `${fields.dateStr}T${fields.time}:00-04:00` } : { date: fields.dateStr };
    const end = fields.time ? { dateTime: start.dateTime } : { date: shiftDate(fields.dateStr, 1) };
    state.events.push({ id: `demo-${Date.now()}`, summary: fields.summary, description, start, end });
    state.eventsByDay = groupEventsByDay(state.events, state.days);
  }
  paint();
}

async function loadEvents() {
  state.events = DEMO
    ? await (await fetch("tests/fixtures/demo-events.json")).json()
    : await gcal.listTripEvents();
  state.eventsByDay = groupEventsByDay(state.events, state.days);
  state.packChecked = DEMO ? state.packChecked : await gcal.getPackChecked();
}

async function loadWeather(force = false) {
  await Promise.all(state.days.map(async (d) => {
    // loadDayWeather never rejects by contract; the catch is belt-and-braces so one day can't stall paint
    state.weatherByDay[d] = await loadDayWeather(d, { force }).catch(
      () => ({ temps: null, air: null, pollen: null, alerts: [], asOf: null, stale: true }),
    );
  }));
}

function paint() { renderApp(state, handlers); }

document.getElementById("btn-day").addEventListener("click", () => handlers.onToggleView("day"));
document.getElementById("btn-week").addEventListener("click", () => handlers.onToggleView("week"));

if (DEMO) {
  state.signedIn = true;
  await loadEvents();
  paint();
  scrollToToday();
} else {
  paint();
  scrollToToday();
  if (CONFIG.googleClientId) {
    gcal.initAuth(async (ok) => {
      state.signedIn = ok;
      if (ok) {
        try { await loadEvents(); }
        catch { flashError("couldn't load plans — refresh to retry"); }
      }
      paint();
    }).catch(() => flashError("google sign-in unavailable"));
  }
}
loadWeather().then(paint);

function scrollToToday() {
  const todayNY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  if (state.days.includes(todayNY)) document.querySelector(`[data-date="${todayNY}"]`)?.scrollIntoView();
}
