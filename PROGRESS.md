# SAFEguard Build Progress

## Phase 1: Project Setup & Architecture
- [x] Inspect workspace & record initial decisions in `DECISIONS.md`
- [ ] Initialize git repository & `package.json`
- [ ] Install dependencies (`react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `motion`, `lucide-react`, `leaflet`, `react-leaflet`, `ws`)
- [ ] Configure Vite (`vite.config.js` with `/api` and `/ws` proxy), Tailwind, PWA manifest & service worker

## Phase 2: Backend Server, Auth & Alert State Machine
- [ ] Seeded synthetic accounts (Asha, Ravi, Meera, Karan, Priya/extra single-user responder)
- [ ] Session token auth & per-account authorization enforcement
- [ ] Alert state machine (`countdown`, `active`, `acknowledged`, `en_route`, `resolved`, `cancelled`) + separate escalation record
- [ ] JSON file persistence (`server/data/state.json`)
- [ ] WebSocket real-time broadcast with strict per-user authorization filtering

## Phase 3: Mandatory Features (F1–F5)
- [ ] F1: Trusted contacts CRUD (PRIMARY/SECONDARY) + validation + one-tap SOS with 5s Cancel countdown + double-tap guard + no-contacts warning
- [ ] F2: Live location (`watchPosition` + Hubballi simulated route), accuracy, timestamp, Battery Status API / labeled simulated battery, movement trail, "updated X seconds ago" + STALE warning
- [ ] F3: Responder view (incoming alerts, Acknowledge, En Route, Resolve) + straight-line distance & ETA estimate
- [ ] F4: Server-side escalation timer (60s default, 15s demo), stop on ack, Stop Sharing / I am safe, strict server auth
- [ ] F5: Multi-user simultaneous alerts & incident grouping (150m, 120s configurable), authorization-filtered representative incident point, one notification per responder per incident

## Phase 4: Optional Extensions (E1–E2)
- [ ] E1: Offline SMS fallback (network + WS loss detection, `OFFLINE SAFETY MODE`, last-known coords, map link, message preview, Copy, `sms:` link, SIMULATED statuses Prepared/Queued/Composer opened, idempotent alert ID replay on reconnect, Service Worker app shell)
- [ ] E2: Safe Journey check-in (destination, duration, contact, note, opt-in checkbox, countdown ring, Confirm Arrival, Cancel, server-side deadline & grace period escalation, browser suspension notice)

## Phase 5: History, Demo Control & Professional Standards (5C)
- [ ] History log (SOS, cancel, ack, escalation, offline, journey, resolved)
- [ ] Separate Demo Control panel (network loss/restore, GPS loss, simulated route, second nearby user, journey expiry, arrival, short timers, reset)
- [ ] 3-step onboarding, loading/empty/error/offline/permission-denied states, sharing banner, 48px touch targets, ARIA labels, haptic feedback, 360px responsive layout

## Phase 6: Pro Features (5B) & Splash
- [ ] 5B.1: Hold Until Safe (hold button, 10s PIN on release, interrupted touch handling)
- [ ] 5B.2: PIN to end active alert + Duress PIN (appears stopped, stays live & marked "under duress" for responders)
- [ ] 5B.3: Silent SOS (discreet trigger, no sound/flash, plain screen)
- [ ] 5B.4: Check-in extras (+10 min, auto-suggest arrival within 100m, share mode: location+battery vs +route)
- [ ] 5B.5: Follow Me (live journey share without SOS, ends on arrival)
- [ ] 5B.6: Fake Call (schedulable realistic incoming call screen, clearly labeled simulated)
- [ ] 5B.7: Safety readiness card on Home
- [ ] 5B.8: Test mode (practice SOS marked TEST, never escalates)
- [ ] Splash animation (4–5s, skippable, once per session) + micro-animations

## Phase 7: Automated Tests & Browser Verification
- [ ] `node:test` suite covering all required scenarios
- [ ] Browser verification of all flows + edge cases (GPS denied, GPS lost, invalid contact, page refresh during active alert, server restart)

## Phase 8: Final Deliverables
- [ ] `README.md`
- [ ] `DEMO_SCRIPT.md`
- [ ] Final requirements mapping report
