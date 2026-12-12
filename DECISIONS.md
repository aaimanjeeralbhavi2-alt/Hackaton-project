# Architectural & Product Decisions — SAFEguard (PS04)

1. **Workspace Initialization**: Upon inspection, `c:\hackathon` was empty (`package.json` and `docs/PS04.pdf` were not present). Initialized a fresh React + Vite + Tailwind CSS + Node/WebSocket project in `c:\hackathon` following the master prompt specification verbatim.
2. **UI & Styling**: Used Tailwind CSS v4 (`@tailwindcss/vite`) with custom dark-navy/glassmorphism theme tokens, `motion/react` for animations (respecting `prefers-reduced-motion`), and `lucide-react` for icons.
3. **Maps**: Used `leaflet` and `react-leaflet` with OpenStreetMap tiles (plus graceful offline/tile-error fallback showing coordinates and map links).
4. **Backend & Persistence**: Single Node.js HTTP + WebSocket (`ws`) server in `server/` using built-in `node:http` (no Express needed) to serve `/api/*`, `/ws`, and in production/demo mode (`npm run demo`) the built `dist/` static files on one port (`3001` by default, configurable via `PORT`). State is persisted atomically to `server/data/state.json`.
5. **Authentication & Multi-Tab Demo**: Demo sign-in issues an HMAC-signed or random session token stored in server memory/state and `sessionStorage` on the client (`safeguard_session_<tab>` or `sessionStorage`), allowing multiple browser tabs to act as different users/responders simultaneously.
6. **Routing**: Lightweight state/hash-based navigation with bottom nav on mobile and sidebar on desktop so deep links and offline PWA shell reload cleanly without extra router bundle overhead.
7. **Testing**: Automated tests use Node's built-in `node:test` and `node:assert/strict` against the server state machine and HTTP/WS handlers with injected/short timers.
