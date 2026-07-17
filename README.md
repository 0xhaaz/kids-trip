# kids-trip

Trip itinerary page — Jul 20 to Aug 4, 2026. Cream/black flat UI, Departure Mono.
Reads/writes a shared Google Calendar; live weather (NWS, falling back to an
Open-Meteo model forecast for days beyond NWS's ~7-day horizon so no day is
ever blank). Air quality is official EPA station data (AirNow) for today and
tomorrow only — AirNow doesn't forecast further out — and an Open-Meteo model
estimate for any day beyond that. Pollen is a link-out to pollen.com, not fetched.
No build step: `python3 -m http.server 8080` and open
http://localhost:8080 (`?demo=1` for fixture data, no sign-in needed).

Tests: `npm test`. Accessibility: `./scripts/a11y-verify.sh <url>` (WCAG 2.2 AA).

## One-time Google Cloud setup (~15 min)

1. https://console.cloud.google.com → New project → name `kids-trip`.
2. APIs & Services → Library → enable **Google Calendar API**.
3. APIs & Services → OAuth consent screen → External → app name `kids-trip`,
   your email; add BOTH partners' Gmail addresses under **Test users**. Add scope
   `https://www.googleapis.com/auth/calendar.events`. Stay in Testing mode.
4. Credentials → Create credentials → **OAuth client ID** → Web application.
   Authorized JavaScript origins: `https://<your-github-username>.github.io`
   and `http://localhost:8080`. Copy the client ID into `js/config.js` → `googleClientId`.
5. Both partners: open the site, hit "sign in" once per device. Done — tokens
   refresh silently afterward.

The client ID is a public-by-design browser credential; the OAuth consent
(test users) and origin restrictions are what gate calendar access.

## AirNow API key (2 min)

Request at https://docs.airnowapi.org → **Request an API Key** → arrives by
email → paste into `js/config.js` → `airnowApiKey`. Official EPA air-quality
data; without a key the site falls back to Open-Meteo automatically.
