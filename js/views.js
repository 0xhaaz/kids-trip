import { parseKind, timeLabelNY } from "./gcal-core.js";
import { conditionIcon } from "./weather-core.js";

const el = (tag, attrs = {}, ...children) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) n.setAttribute(k, v);
  }
  n.append(...children.filter((c) => c !== null && c !== undefined));
  return n;
};

const fmtDay = (dateStr) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric",
  }).format(new Date(`${dateStr}T12:00:00-04:00`));

function isMapsLink(url) {
  try {
    const { hostname, pathname } = new URL(url);
    if (/^maps\.google\./.test(hostname)) return true;
    if (hostname === "maps.app.goo.gl") return true;
    if ((hostname === "google.com" || hostname === "www.google.com") && pathname.startsWith("/maps")) return true;
    return false;
  } catch { return false; }
}

// Event descriptions carry the private maps links (e.g. campsite pin) — render URLs as anchors.
function linkifyText(text) {
  return text.split(/(https?:\/\/\S+)/).map((part) =>
    /^https?:\/\//.test(part)
      ? el("a", { href: part, target: "_blank", rel: "noopener" },
          isMapsLink(part) ? "map link" : part.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40))
      : part,
  );
}

const PIXEL_BITMAPS = {
  sun: [
    "...##...",
    ".#.##.#.",
    "..####..",
    "########",
    "########",
    "..####..",
    ".#.##.#.",
    "...##...",
  ],
  cloud: [
    "........",
    "..###...",
    ".######.",
    "########",
    "########",
    "........",
    "........",
    "........",
  ],
  rain: [
    "..###...",
    ".######.",
    "########",
    "########",
    "........",
    ".#..#..#",
    "#..#..#.",
    "........",
  ],
  storm: [
    "..###...",
    ".######.",
    "########",
    "########",
    "...##...",
    "..##....",
    "...#....",
    "........",
  ],
  snow: [
    "..###...",
    ".######.",
    "########",
    "########",
    "........",
    "#..#..#.",
    "..#..#..",
    "........",
  ],
  fog: [
    "........",
    "######..",
    "........",
    "..######",
    "........",
    "######..",
    "........",
    "........",
  ],
};
const SVG_NS = "http://www.w3.org/2000/svg";

function pixelIcon(name) {
  const rows = PIXEL_BITMAPS[name] ?? PIXEL_BITMAPS.cloud;
  const svg = document.createElementNS(SVG_NS, "svg");
  for (const [k, v] of Object.entries({
    viewBox: "0 0 8 8", width: "16", height: "16",
    "aria-hidden": "true", "shape-rendering": "crispEdges", fill: "currentColor",
  })) svg.setAttribute(k, v);
  rows.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell !== "#") return;
      const rect = document.createElementNS(SVG_NS, "rect");
      rect.setAttribute("x", String(x));
      rect.setAttribute("y", String(y));
      rect.setAttribute("width", "1");
      rect.setAttribute("height", "1");
      svg.append(rect);
    });
  });
  return svg;
}

// Plain-language AQI labels — checked most-specific first ("sensitive"/"very" are
// substrings of "unhealthy" and would otherwise match the generic "unhealthy" branch).
function plainAir(label) {
  const l = (label ?? "").toLowerCase();
  if (l.includes("sensitive")) return "poor";
  if (l.includes("very unhealthy")) return "very bad";
  if (l.includes("hazardous")) return "hazardous";
  if (l.includes("unhealthy")) return "bad";
  if (l.includes("moderate")) return "okay";
  if (l.includes("good")) return "good";
  return l;
}

function joinTokens(nodes) {
  return nodes.flatMap((n, i) => (i ? [" · ", n] : [n]));
}

function wxCluster(wx) {
  if (!wx) return el("p", { class: "wx-tr" }, "weather loading…");
  const tokens = [];
  if (wx.temps) {
    tokens.push(`${wx.temps.hi}°/${wx.temps.lo}°`);
    tokens.push(`rain ${wx.temps.precip}%`);
  }
  if (wx.air) {
    const airText = `air ${wx.air.aqi} ${plainAir(wx.air.label)}`;
    tokens.push(wx.air.warn ? el("span", { class: "warn" }, airText) : airText);
  }
  if (wx.air?.smoke) tokens.push(el("span", { class: "warn" }, "smoke"));
  if (wx.temps?.source === "model") tokens.push("estimate");
  if (tokens.length === 0) tokens.push("no forecast yet");
  const icon = wx.temps ? pixelIcon(conditionIcon(wx.temps.short)) : null;
  return el("p", { class: "wx-tr" }, icon, ...joinTokens(tokens));
}

function checklist(groups, packChecked, onCheck) {
  const wrap = el("div", {});
  for (const [group, items] of Object.entries(groups)) {
    wrap.append(el("p", {}, el("strong", {}, group)));
    const ul = el("ul", { class: "checks" });
    for (const item of items) {
      const input = el("input", {
        type: "checkbox", id: `chk-${item.id}`,
        onchange: (e) => onCheck(item.id, e.target.checked),
      });
      input.checked = packChecked.has(item.id);
      ul.append(el("li", {}, el("label", { for: `chk-${item.id}` }, input, " ", item.label)));
    }
    wrap.append(ul);
  }
  return wrap;
}

function enrichedBlock(kind, staticData, packlists, packChecked, handlers) {
  const info = staticData[kind];
  if (!info) return null;
  const block = el("div", {});
  for (const w of info.warnings ?? []) block.append(el("p", { class: "warn" }, `⚠︎ ${w}`));
  if (info.note) block.append(el("p", {}, info.note));
  if (info.links) {
    block.append(el("p", {}, ...info.links.flatMap((l, i) => [
      i ? " · " : null, el("a", { href: l.url, target: "_blank", rel: "noopener" }, l.label),
    ])));
  }
  if (info.canoe) {
    block.append(el("p", {}, el("strong", {}, "Canoe rental — call to confirm transport")));
    for (const c of info.canoe) {
      block.append(el("p", {}, `${c.name} — `, el("a", { href: `tel:${c.phone}` }, c.phone), " · ",
        el("a", { href: c.url, target: "_blank", rel: "noopener" }, "site")));
    }
  }
  if (info.checklist && packlists[info.checklist]) block.append(checklist(packlists[info.checklist], packChecked, handlers.onCheck));
  return block;
}

function eventRow(ev, state, handlers) {
  const kind = parseKind(ev.description);
  const desc = (ev.description ?? "").replace(/#trip:[a-z]+/, "").trim();
  const row = el("div", { class: "row" },
    el("time", {}, timeLabelNY(ev)),
    el("div", { style: "flex:1" },
      el("p", {}, el("strong", {}, ev.summary)),
      kind ? enrichedBlock(kind, state.staticData, state.packlists, state.packChecked, handlers) : null,
      !kind && desc ? el("details", {}, el("summary", {}, "notes"), el("p", {}, ...linkifyText(desc))) : null,
      kind && desc ? el("p", {}, ...linkifyText(desc)) : null,
    ),
    state.signedIn
      ? el("button", { onclick: () => handlers.onMove(ev), "aria-label": `Move ${ev.summary}` }, "move")
      : null,
  );
  row.draggable = state.signedIn;
  row.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", ev.id));
  return row;
}

function dayCard(dateStr, state, handlers) {
  const wx = state.weatherByDay[dateStr];
  const card = el("section", { class: "card", "data-date": dateStr },
    el("div", { class: "day-head" }, el("h2", { tabindex: "-1" }, fmtDay(dateStr)), wxCluster(wx)),
  );
  for (const a of wx?.alerts ?? []) {
    card.append(el("p", { class: "warn-banner", role: "alert" }, `⚠︎ ${a.event}: ${a.headline ?? ""}`));
  }
  const events = state.eventsByDay.get(dateStr) ?? [];
  for (const ev of events) card.append(eventRow(ev, state, handlers));
  if (!state.signedIn && events.length === 0) {
    card.append(el("div", { class: "row" },
      el("p", {}, el("button", { onclick: handlers.onSignIn }, "Sign in"), " to see our plans for this day.")));
  }
  card.addEventListener("dragover", (e) => e.preventDefault());
  card.addEventListener("drop", (e) => {
    e.preventDefault();
    handlers.onDrop?.(e.dataTransfer.getData("text/plain"), dateStr);
  });
  return card;
}

const fmtTime = (iso) =>
  new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(new Date(iso)).toLowerCase();

// Tracks the newest asOf across all loaded days to drive a single top-bar status line —
// per-card "as of" lines were removed in favor of this one shared indicator.
function wxStatusText(weatherByDay) {
  const entries = Object.values(weatherByDay).filter(Boolean);
  if (entries.length === 0) return "checking weather…";
  const withAsOf = entries.filter((w) => w.asOf);
  if (withAsOf.length === 0) return "weather unavailable — tap refresh";
  const newest = withAsOf.reduce((latest, w) => (w.asOf > latest ? w.asOf : latest), withAsOf[0].asOf);
  const time = fmtTime(newest);
  return withAsOf.every((w) => w.stale) ? `weather from ${time} — tap refresh` : `weather updated ${time}`;
}

export function renderApp(state, handlers) {
  const view = document.getElementById("view");
  view.replaceChildren();
  const days = state.days;
  if (state.view === "week") view.append(el("div", { class: "week" }, ...days.map((d) => dayCard(d, state, handlers))));
  else days.forEach((d) => view.append(dayCard(d, state, handlers)));

  document.getElementById("wx-updated").textContent = wxStatusText(state.weatherByDay);

  const auth = document.getElementById("auth-slot");
  auth.replaceChildren(
    state.signedIn
      ? el("span", {}, "signed in")
      : el("button", { onclick: handlers.onSignIn }, "sign in"),
  );
  document.getElementById("btn-day").setAttribute("aria-pressed", String(state.view === "day"));
  document.getElementById("btn-week").setAttribute("aria-pressed", String(state.view === "week"));
}
