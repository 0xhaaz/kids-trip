import { parseKind, timeLabelNY } from "./gcal-core.js";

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

// Event descriptions carry the private maps links (e.g. campsite pin) — render URLs as anchors.
function linkifyText(text) {
  return text.split(/(https?:\/\/\S+)/).map((part) =>
    /^https?:\/\//.test(part)
      ? el("a", { href: part, target: "_blank", rel: "noopener" }, part.replace(/^https?:\/\/(www\.)?/, "").slice(0, 40))
      : part,
  );
}

function weatherStrip(wx) {
  if (!wx) return el("p", { class: "wx" }, "weather loading…");
  const bits = [];
  if (wx.temps) bits.push(`${wx.temps.hi}° / ${wx.temps.lo}°`, `${wx.temps.precip}% precip`, wx.temps.short);
  else bits.push("weather unavailable");
  if (wx.air) bits.push(`AQI ${wx.air.aqi} ${wx.air.label}${wx.air.smoke ? " · smoke" : ""}`);
  if (wx.pollen) bits.push(`pollen: ${wx.pollen.worst}`);
  const strip = el("p", { class: "wx" }, ...bits.map((b) => {
    // judge each bit by content, not position — the temps bits collapse to one when unavailable
    const warnBit =
      (wx.air?.warn && b.startsWith("AQI")) ||
      (wx.pollen?.warn && b.startsWith("pollen"));
    return el("span", { class: warnBit ? "warn" : null }, b);
  }));
  const wrap = el("div", {});
  for (const a of wx.alerts ?? []) {
    wrap.append(el("p", { class: "warn-banner", role: "alert" }, `⚠ ${a.event}: ${a.headline ?? ""}`));
  }
  wrap.append(strip);
  if (wx.stale && wx.asOf) wrap.append(el("p", {}, `as of ${new Date(wx.asOf).toLocaleString()}`));
  return wrap;
}

function checklist(groups, packChecked, onCheck) {
  const wrap = el("div", {});
  for (const [group, items] of Object.entries(groups)) {
    wrap.append(el("p", {}, el("strong", {}, group.toUpperCase())));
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
  for (const w of info.warnings ?? []) block.append(el("p", { class: "warn" }, `⚠ ${w}`));
  if (info.note) block.append(el("p", {}, info.note));
  if (info.links) {
    block.append(el("p", {}, ...info.links.flatMap((l, i) => [
      i ? " · " : null, el("a", { href: l.url, target: "_blank", rel: "noopener" }, l.label),
    ])));
  }
  if (info.canoe) {
    block.append(el("p", {}, el("strong", {}, "CANOE RENTAL (call to confirm transport)")));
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
  const card = el("section", { class: "card", "data-date": dateStr },
    el("h2", {}, fmtDay(dateStr)),
    weatherStrip(state.weatherByDay[dateStr]),
  );
  const events = state.eventsByDay.get(dateStr) ?? [];
  for (const ev of events) card.append(eventRow(ev, state, handlers));
  if (!state.signedIn && events.length === 0) {
    card.append(el("div", { class: "row" }, el("p", {}, "sign in to see plans")));
  }
  card.addEventListener("dragover", (e) => e.preventDefault());
  card.addEventListener("drop", (e) => {
    e.preventDefault();
    handlers.onDrop?.(e.dataTransfer.getData("text/plain"), dateStr);
  });
  return card;
}

export function renderApp(state, handlers) {
  const view = document.getElementById("view");
  view.replaceChildren();
  const days = state.view === "day" ? state.days : state.days;
  if (state.view === "week") view.append(el("div", { class: "week" }, ...days.map((d) => dayCard(d, state, handlers))));
  else days.forEach((d) => view.append(dayCard(d, state, handlers)));
  view.append(el("button", { onclick: () => handlers.onAdd(), "aria-label": "Add plan" }, "+ add"),
    " ", el("button", { onclick: handlers.onRefresh }, "refresh weather"));

  const auth = document.getElementById("auth-slot");
  auth.replaceChildren(
    state.signedIn
      ? el("span", {}, "signed in")
      : el("button", { onclick: handlers.onSignIn }, "sign in"),
  );
  document.getElementById("btn-day").setAttribute("aria-pressed", String(state.view === "day"));
  document.getElementById("btn-week").setAttribute("aria-pressed", String(state.view === "week"));
}
