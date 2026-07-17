import { eventDayNY } from "./gcal-core.js";

const root = () => document.getElementById("dialog-root");

const fmtDay = (d) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", month: "short", day: "numeric" })
    .format(new Date(`${d}T12:00:00-04:00`));

function show(dialog) {
  root().replaceChildren(dialog);
  dialog.showModal();
  dialog.addEventListener("close", () => dialog.remove());
}

export function openMoveDialog(event, days, onPick) {
  const currentDay = eventDayNY(event);
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-labelledby", "move-title");
  dialog.innerHTML = `
    <h2 id="move-title">Move: </h2>
    <form method="dialog">
      <label>Move to
        <select name="day">
          ${days.map((d) => `<option value="${d}"${d === currentDay ? " selected" : ""}>${fmtDay(d)}${d === currentDay ? " — current day" : ""}</option>`).join("")}
        </select>
      </label>
      <button value="ok">Move</button>
      <button value="cancel" formnovalidate>Cancel</button>
    </form>`;
  dialog.querySelector("h2").append(event.summary); // text node — summaries must never parse as markup
  dialog.addEventListener("close", () => {
    if (dialog.returnValue === "ok") onPick(event, dialog.querySelector("select").value);
  });
  show(dialog);
}

export function openAddDialog(days, onSubmit) {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-labelledby", "add-title");
  dialog.innerHTML = `
    <h2 id="add-title">Add plan</h2>
    <form method="dialog">
      <label>What <input name="summary" required></label>
      <label>Day
        <select name="day">
          ${days.map((d) => `<option value="${d}">${fmtDay(d)}</option>`).join("")}
        </select>
      </label>
      <label>Time (leave empty for all day) <input name="time" type="time"></label>
      <label>Maps link (optional) <input name="maps" type="url"></label>
      <label>Notes (optional) <input name="notes"></label>
      <button value="ok">Add</button>
      <button value="cancel" formnovalidate>Cancel</button>
    </form>`;
  dialog.addEventListener("close", () => {
    if (dialog.returnValue !== "ok") return;
    const f = new FormData(dialog.querySelector("form"));
    if (!f.get("summary")) return;
    onSubmit({
      summary: f.get("summary"),
      dateStr: f.get("day"),
      time: f.get("time") || null,
      mapsUrl: f.get("maps") || null,
      notes: f.get("notes") || null,
    });
  });
  show(dialog);
}

export function flashError(msg) {
  const p = document.createElement("p");
  p.className = "warn-banner";
  p.setAttribute("role", "alert");
  p.textContent = `⚠︎ ${msg} `;
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.textContent = "close";
  closeBtn.setAttribute("aria-label", "dismiss this message");
  closeBtn.addEventListener("click", () => p.remove());
  p.append(closeBtn);
  (document.getElementById("flash-root") ?? document.getElementById("view")).prepend(p);
}
