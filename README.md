# SAFEguard — Mobile-First Emergency Coordination PWA (HackIgnite 1.0, PS04)

> **Important Safety Notice**: All emergency dispatch, phone numbers, SMS fallbacks, and fake calls in this application are **SIMULATED**. Never use this demo for real emergencies or contact real emergency services.

## Overview
SAFEguard is a mobile-first, installable Progressive Web App (PWA) designed for one-handed emergency coordination:
- **F1**: Trusted contacts CRUD (`PRIMARY` / `SECONDARY`) with validation, one-tap SOS with a 5-second Cancel countdown, double-tap guard, and no-contacts warning.
- **F2**: Live location (`navigator.geolocation.watchPosition` + labeled Hubballi simulated route), accuracy, timestamp, Battery Status API (or labeled simulated value), breadcrumb trail, and `STALE` warning.
- **F3**: Responder dashboard with incoming alerts, `Acknowledge`, `En Route`, `Resolve`, and live straight-line distance + ETA estimates.
- **F4**: Server-enforced alert state machine (`countdown`, `active`, `acknowledged`, `en_route`, `resolved`, `cancelled`), automatic escalation to secondary contacts after an unanswered window (60s default, 15s in Demo Mode), immediate stop-sharing / "I am safe" revocation, and strict per-account authorization on every API and WebSocket message.
- **F5**: Multi-user simultaneous alerts & incident grouping (150m, 120s configurable) with authorization-filtered representative incident points so nothing leaks to unauthorized responders.
- **E1**: Offline SMS fallback (`INTERNET CONNECTION LOST / OFFLINE SAFETY MODE`) with last-known coordinates, map link, message preview, Copy, `sms:` link, clearly labeled `SIMULATED` statuses (`Prepared`, `Queued`, `Composer opened`), idempotent replay on reconnect, and Service Worker app-shell caching.
- **E2**: Safe Journey check-in with explicit opt-in, countdown ring, Confirm Arrival, Cancel, server-side deadline + grace period escalation, and browser suspension disclosure.
- **5B Pro Features**: Hold Until Safe (10s PIN on release), Safety PIN & Duress PIN (appears stopped to attacker while staying live and flagged `UNDER DURESS` for responders), Silent SOS, Check-in extras (`+10 min`, 100m auto-suggest arrival, share mode), Follow Me, Fake Call (simulated), Safety Readiness Card, and Test Mode SOS (never escalates).

## Setup & Run

```bash
npm install
```

### Development (Vite + Node server with `/api` and `/ws` proxy)
```bash
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend: `http://localhost:3001`

### Production / Demo Mode (Single Port)
```bash
npm run build
npm run demo
```
Serves the built app, REST API, and WebSocket on `http://localhost:3001` (or `PORT=<port>`).

### Automated Tests
```bash
npm test
```

## Demo Accounts (Synthetic)
| Account | Role | Phone (Fake) | Notes |
| --- | --- | --- | --- |
| `asha` (Asha Rao) | User | `+91 90000 10001` | PIN `1234`, Duress PIN `9999`. Contacts: Meera (Primary), Karan (Secondary), Priya (Primary). |
| `ravi` (Ravi Kumar) | User | `+91 90000 10002` | PIN `1234`, Duress PIN `9999`. Contacts: Meera (Primary), Karan (Secondary). **Priya is NOT authorized for Ravi.** |
| `meera` (Meera Nair) | Responder | `+91 90000 20001` | Primary responder for both Asha and Ravi. |
| `karan` (Karan Desai) | Responder | `+91 90000 20002` | Secondary responder for both Asha and Ravi (receives alerts only after escalation). |
| `priya` (Priya Joshi) | Responder | `+91 90000 20003` | Primary responder **only for Asha** (proves strict access control). |

Identity is stored in `sessionStorage`, so open multiple browser tabs/windows on `localhost` to act as Asha, Ravi, Meera, Karan, and Priya simultaneously.

## Testing on a Phone (HTTPS via Cloudflare Quick Tunnel)
Phones require trusted HTTPS for `navigator.geolocation` and Service Workers:
1. Run `npm run build` and `npm run demo` (listening on port `3001`).
2. In another terminal, expose port `3001`:
   ```bash
   cloudflared tunnel --url http://localhost:3001
   ```
3. Open the generated `https://*.trycloudflare.com` URL on your phone.
4. **Backup**: Open multiple browser windows/tabs on `http://localhost:3001`.

## Simulated Features & Limitations
- **Simulated**: SMS dispatch/composer status, emergency notifications, fake call, Hubballi route traces, and battery fallback when `navigator.getBattery` is unavailable.
- **Browser Limitation**: Browser-based GPS updates pause if the browser tab/app is suspended by the OS; continuous background GPS requires a native mobile app.
- **Future Scope** (intentionally excluded from this build): Real police/911/112 dispatch, live audio/video streaming, hardware crash detection.

## Production Plan
1. Replace JSON file persistence (`server/data/state.json`) with PostgreSQL + PostGIS and Redis Pub/Sub for horizontal WebSocket scaling.
2. Replace demo sign-in with OTP / Passkey authentication and short-lived JWTs.
3. Integrate a real SMS gateway (e.g., Twilio/MSG91) and Web Push / APNs / FCM for background wakeups.
4. Wrap with Capacitor / native iOS & Android background location services for true screen-off tracking.
