# kids-trip

Trip itinerary page — Jul 20 to Aug 4, 2026. Cream/black flat UI, Departure Mono.
Reads/writes a shared Google Calendar; live weather (NWS), air quality (Open-Meteo),
pollen (Google Pollen API). No build step: `python3 -m http.server 8080` and open
http://localhost:8080 (`?demo=1` for fixture data, no sign-in needed).

Tests: `npm test`. Accessibility: `./scripts/a11y-verify.sh <url>` (WCAG 2.2 AA).

## One-time Google Cloud setup (~15 min)

1. https://console.cloud.google.com → New project → name `kids-trip`.
2. APIs & Services → Library → enable **Google Calendar API** and **Pollen API**.
3. APIs & Services → OAuth consent screen → External → app name `kids-trip`,
   your email; add BOTH partners' Gmail addresses under **Test users**. Add scope
   `https://www.googleapis.com/auth/calendar.events`. Stay in Testing mode.
4. Credentials → Create credentials → **OAuth client ID** → Web application.
   Authorized JavaScript origins: `https://<your-github-username>.github.io`
   and `http://localhost:8080`. Copy the client ID into `js/config.js` → `googleClientId`.
5. Credentials → Create credentials → **API key** → restrict it: API = Pollen API;
   Website referrers = the same two origins. Copy into `js/config.js` → `pollenApiKey`.
6. Both partners: open the site, hit "sign in" once per device. Done — tokens
   refresh silently afterward.

The client ID and Pollen key are public-by-design browser credentials; the OAuth
consent (test users) and referrer restrictions are what gate access.
