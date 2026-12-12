# SAFEguard — 3-Minute Judge Walkthrough (`DEMO_SCRIPT.md`)

> **Setup before starting**: Run `npm run build` then `npm run demo`. Open 3 browser tabs to `http://localhost:3001`:
> - **Tab 1**: Sign in as **Asha Rao** (User)
> - **Tab 2**: Sign in as **Meera Nair** (Primary Responder)
> - **Tab 3**: Sign in as **Karan Desai** (Secondary Responder) — optional 4th tab: **Priya Joshi** (Asha-only Responder)

---

### 0:00 – 0:25 | Intro, Splash & Onboarding
1. Show the skippable animated **Splash** on Tab 1 and sign in as **Asha Rao**.
2. Briefly point out the **3-step onboarding** and **Safety Readiness Card** on Home.
3. Open **Contacts** tab: show `PRIMARY` (Meera, Priya) and `SECONDARY` (Karan) contacts. Demonstrate invalid phone validation if desired.

### 0:25 – 0:55 | F1: One-Tap SOS, 5s Cancel & No-Leak Guarantee
1. On Asha's **Home**, tap **SOS**. Show the 5-second countdown with the large **CANCEL SOS** button.
2. Tap **CANCEL SOS** before 0. Switch to Meera's tab: **0 alerts** — nothing was sent.
3. Tap **SOS** again and let the 5s countdown finish.

### 0:55 – 1:35 | F2, F3 & F4: Live Telemetry, Escalation & Access Control
1. Go to Asha's **Settings -> Demo Control Panel** and enable **Short 15s Escalation Timer** (or do this before step 0:55).
2. Before 15s: **Meera** (Primary) sees Asha's live Hubballi route marker, trail, battery, and distance/ETA estimate. **Karan** (Secondary) sees **nothing**.
3. Wait 15s without acknowledging: **Karan** automatically receives the **ESCALATED** alert!
4. On Meera's tab, click **Acknowledge** -> **En Route**. Asha's screen updates live with Meera's status and ETA estimate.

### 1:35 – 2:05 | F5: Multi-User Incident Grouping & Privacy
1. In Asha's **Demo Control Panel**, click **Trigger Second Nearby User (Ravi)** (within 150m).
2. On **Meera's** Incident Map: both Asha and Ravi are grouped into **1 incident (2 authorized)** with a representative incident point.
3. On **Priya's** tab (authorized only for Asha): Priya sees **only 1 member (Asha)** — Ravi's location is completely hidden by the server.

### 2:05 – 2:30 | E1: Offline SMS Fallback & E2: Safe Journey
1. In Demo Control Panel, click **Simulate Network Loss**.
2. Show **`INTERNET CONNECTION LOST / OFFLINE SAFETY MODE`** with last-known coordinates, map link, Copy, and **Open SMS App (SIMULATED)** (`Queued` -> `Prepared` -> `Composer opened`). Restore network to show idempotent auto-sync.
3. Open **Journey** tab, opt in, start a **Safe Journey**, and show **Confirm Arrival** (and **+10 min** / **Follow Me**).

### 2:30 – 3:00 | Accident Detection, Ambulance 108 & Pro Highlights
1. In Asha's **Settings -> Live Sensor & Risk Score Demo**, show live sensor values, explainable risk score, and click **Simulate crash** -> full-screen **"Are you OK?"** 15 s alarm & countdown.
2. Sign in on another tab as **Ambulance 108 (Simulated)** to show active-incident-only scoping, **Blood Group & Medical Notes**, ETA estimate, and **Acknowledge / En Route / Resolve**.
3. On Asha's active SOS, tap **I Am Safe** and enter Duress PIN **`9999`** (screen appears stopped while **Meera** sees **`UNDER DURESS`**).
4. Highlight **Hold Until Safe**, **Silent SOS**, **Fake Call**, and **Test Mode SOS** on Home.
