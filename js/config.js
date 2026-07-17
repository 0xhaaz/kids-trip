export const CONFIG = {
  calendarId: "c_c851f13e5be81e5e0abc24dc0a7200047107403bbf1cbaf1e048b9784fc437e0@group.calendar.google.com",
  googleClientId: "",   // set in Task 10 after Google Cloud setup
  pollenApiKey: "",     // set in Task 10 after Google Cloud setup
  tripStart: "2026-07-20",
  tripEnd: "2026-08-04",
  campingDates: ["2026-07-22", "2026-07-23", "2026-07-24"],
  locations: {
    albany: { name: "Albany", lat: 42.6526, lon: -73.7562 },
    lakeGeorge: { name: "Lake George", lat: 43.5, lon: -73.6 }, // deliberately imprecise — exact campsite pin lives in the calendar only
  },
};

export function locationFor(dateStr) {
  return CONFIG.campingDates.includes(dateStr)
    ? CONFIG.locations.lakeGeorge
    : CONFIG.locations.albany;
}

export function tripDays() {
  const days = [];
  const d = new Date(`${CONFIG.tripStart}T12:00:00Z`);
  const end = new Date(`${CONFIG.tripEnd}T12:00:00Z`);
  while (d <= end) {
    days.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return days;
}
