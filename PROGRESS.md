# SAFEguard Build Progress

## Phase 1: Project Setup & Architecture
- [x] Inspect workspace & record initial decisions in `DECISIONS.md`
- [x] Initialize git repository & `package.json`
- [x] Install dependencies (`react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `motion`, `lucide-react`, `leaflet`, `react-leaflet`, `ws`)
- [x] Configure Vite (`vite.config.js` with `/api` and `/ws` proxy), Tailwind, PWA manifest & service worker

## Phase 2: Backend Server, Auth & Alert State Machine
- [x] Seeded synthetic accounts (Asha, Ravi, Meera, Karan, Priya)
- [x] Session token auth & per-account authorization enforcement
- [x] Alert state machine (`countdown`, `active`, `acknowledged`, `en_route`, `resolved`, `cancelled`) + separate escalation record
- [x] JSON file persistence (`server/data/state.json`)
- [x] WebSocket real-time broadcast with strict per-user authorization filtering

## Phase 3: Mandatory Features (F1–F5)
- [x] F1: Trusted contacts CRUD (PRIMARY/SECONDARY) + validation + one-tap SOS with 5s Cancel countdown + double-tap guard + no-contacts warning
- [x] F2: Live location (`watchPosition` + Hubballi simulated route), accuracy, timestamp, Battery Status API / labeled simulated battery, movement trail, "updated X seconds ago" + STALE warning
- [x] F3: Responder view (incoming alerts, Acknowledge, En Route, Resolve) + straight-line distance & ETA estimate
- [x] F4: Server-side escalation timer (60s default, 15s demo), stop on ack, Stop Sharing / I am safe, strict server auth
- [x] F5: Multi-user simultaneous alerts & incident grouping (150m, 120s configurable), authorization-filtered representative incident point, one notification per responder per incident

## Phase 4: Optional Extensions (E1–E2)
- [x] E1: Offline SMS fallback (network + WS loss detection, `OFFLINE SAFETY MODE`, last-known coords, map link, message preview, Copy, `sms:` link, SIMULATED statuses Prepared/Queued/Composer opened, idempotent alert ID replay on reconnect, Service Worker app shell)
- [x] E2: Safe Journey check-in (destination, duration, contact, note, opt-in checkbox, countdown ring, Confirm Arrival, Cancel, server-side deadline & grace period escalation, browser suspension notice)

## Phase 5: History, Demo Control & Professional Standards (5C)
- [x] History log (SOS, cancel, ack, escalation, offline, journey, resolved)
- [x] Separate Demo Control panel (network loss/restore, GPS loss, simulated route, second nearby user, journey expiry, short timers, reset)
- [x] 3-step onboarding, loading/empty/error/offline/permission-denied states, sharing banner, 48px touch targets, ARIA labels, haptic feedback, 360px responsive layout

## Phase 5D: Quick Triggers, Calling & Weather
- [x] Quick triggers: triple-tap SOS zone, opt-in shake-to-trigger (adjustable sensitivity + motion permission), PWA manifest "Send SOS" shortcut (`/?action=sos`)
- [x] Honest power-button disclosure in Settings and README (browsers cannot detect power button; never fake it)
- [x] Close ones & emergency numbers: CRUD + 112 (India), one-tap Call (`tel:`) from Home & Active Alert, confirmation dialog, simulated 112 call in demo mode
- [x] Open-Meteo weather (no API key, non-blocking, cached with timestamp, "Unavailable" fallback) on Home and Responder alert view
- [x] Easy tracking: responder sees live map, last update time, battery, weather, and "Open in Maps" link only while authorized and alert/journey is active

## Phase 6: Pro Features (5B) & One-Time Intro
- [x] 5B.1: Hold Until Safe (hold button, 10s PIN on release, interrupted touch handling)
- [x] 5B.2: PIN to end active alert + Duress PIN (appears stopped, stays live & marked "under duress" for responders)
- [x] 5B.3: Silent SOS (discreet trigger, no sound/flash, plain screen)
- [x] 5B.4: Check-in extras (+10 min, auto-suggest arrival within 100m, share mode: location+battery vs +route)
- [x] 5B.5: Follow Me (live journey share without SOS, ends on arrival)
- [x] 5B.6: Fake Call (realistic incoming call screen, clearly labeled simulated)
- [x] 5B.7: Safety readiness card on Home
- [x] 5B.8: Test mode (practice SOS marked TEST, never escalates)
- [x] One-time Intro (exactly 3s, plays only ONCE on first launch, remembered in `localStorage`, NO skip button, bypassed on SOS shortcut launch)

## Phase 7: Possible Accident Detection, 108/112 Dispatch & Bystander Offline Screen
- [x] Opt-in DeviceMotion impact (~3g configurable) + ~10s stillness detection + motion permission
- [x] Full-screen "Are you OK?" 15s countdown with loud alarm, vibration, and large "I am OK" button
- [x] Pending accident alert + deadline sent to server immediately (survives phone disconnect/death)
- [x] "Simulate accident" button in Demo Control Panel running the exact same code path
- [x] Simulated Ambulance (108) & Emergency (112) dispatch entries with location and time
- [x] No-Internet Bystander Screen (name, blood group, medical notes, last location, one-tap Call 108/112/contacts, prefilled SMS labeled "Prepared, not sent")
- [x] Safe Journey "Lost contact" indicator with last location for responders
- [x] Disclosure in UI & README (works only while app is open with screen on; can miss accidents or give false alarms)

## Phase 7: Automated Tests & Browser Verification
- [x] `node:test` suite covering all required scenarios (9/9 passing)
- [ ] Browser verification of all flows & edge cases (in progress)

## Phase 8: Final Deliverables
- [x] `README.md`
- [x] `DEMO_SCRIPT.md`
- [ ] Final requirements mapping report
