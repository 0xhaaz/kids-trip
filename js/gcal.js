import { CONFIG } from "./config.js";
import { movePayload, encodePackState, decodePackState, parseKind, shiftDate } from "./gcal-core.js";

const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const BASE = "https://www.googleapis.com/calendar/v3/calendars/" + encodeURIComponent(CONFIG.calendarId);
const AUTHED_FLAG = "gcal_authed";

let token = null;
let tokenClient = null;
let packEventId = null;

function loadGis() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.onload = resolve;
    s.onerror = () => reject(new Error("GIS failed to load"));
    document.head.append(s);
  });
}

let refreshTimer = null;

export async function initAuth(onChange) {
  await loadGis();
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CONFIG.googleClientId,
    scope: SCOPE,
    callback: (resp) => {
      if (resp.access_token) {
        token = resp.access_token;
        localStorage.setItem(AUTHED_FLAG, "1");
        clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => {
          token = null;
          tokenClient.requestAccessToken({ prompt: "" }); // silent refresh; a failure lands in the else branch below
        }, (resp.expires_in - 60) * 1000);
        onChange(true);
      } else {
        onChange(false); // silent re-auth failed (revoked/expired session) — definitive signed-out signal
      }
    },
    error_callback: () => onChange(false),
  });
  if (localStorage.getItem(AUTHED_FLAG)) tokenClient.requestAccessToken({ prompt: "" });
}

export function signIn() {
  tokenClient.requestAccessToken({ prompt: localStorage.getItem(AUTHED_FLAG) ? "" : "consent" });
}

export const isSignedIn = () => token !== null;

async function api(path, opts = {}) {
  const r = await fetch(`${BASE}${path}`, {
    ...opts,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...opts.headers },
  });
  if (!r.ok) throw new Error(`Calendar API ${r.status}`);
  return r.status === 204 ? null : r.json();
}

export async function listTripEvents() {
  const params = new URLSearchParams({
    timeMin: `${CONFIG.tripStart}T00:00:00-04:00`,
    timeMax: `${shiftDate(CONFIG.tripEnd, 1)}T00:00:00-04:00`,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "250",
  });
  const data = await api(`/events?${params}`);
  const items = data.items ?? [];
  packEventId = items.find((e) => parseKind(e.description) === "packing")?.id ?? null;
  return items;
}

export function moveEvent(event, newDateStr) {
  return api(`/events/${event.id}`, {
    method: "PATCH",
    body: JSON.stringify(movePayload(event, newDateStr)),
  });
}

export function createEvent({ summary, dateStr, time, durationMins = 60, mapsUrl, notes, kind }) {
  const description = [notes, mapsUrl, kind ? `#trip:${kind}` : null].filter(Boolean).join("\n");
  let body;
  if (time) {
    const endMins = +time.slice(0, 2) * 60 + +time.slice(3) + durationMins;
    const endDate = shiftDate(dateStr, Math.floor(endMins / 1440)); // roll past midnight
    const hh = String(Math.floor((endMins % 1440) / 60)).padStart(2, "0");
    const mm = String(endMins % 60).padStart(2, "0");
    body = {
      summary, description,
      start: { dateTime: `${dateStr}T${time}:00`, timeZone: "America/New_York" },
      end: { dateTime: `${endDate}T${hh}:${mm}:00`, timeZone: "America/New_York" },
    };
  } else {
    // all-day events use an exclusive end one day later — start===end is zero-duration/invisible
    body = { summary, description, start: { date: dateStr }, end: { date: shiftDate(dateStr, 1) } };
  }
  return api("/events", { method: "POST", body: JSON.stringify(body) });
}

export async function getPackChecked() {
  if (!packEventId) return new Set();
  const ev = await api(`/events/${packEventId}`);
  return decodePackState(ev.extendedProperties?.shared?.packChecked);
}

export function setPackChecked(set) {
  // no silent drops: without a packing event the check state cannot persist — surface it
  if (!packEventId) return Promise.reject(new Error("packing event not found"));
  return api(`/events/${packEventId}`, {
    method: "PATCH",
    body: JSON.stringify({ extendedProperties: { shared: { packChecked: encodePackState(set) } } }),
  });
}
