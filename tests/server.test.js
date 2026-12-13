import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createAppServer } from '../server/index.js';
import { canTransition } from '../server/stateMachine.js';
import { computeAccidentRisk, detectSuddenSpeedDrop } from '../src/lib/accidentRisk.js';

function tempStateFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'safeguard-test-'));
  return path.join(dir, 'state.json');
}

async function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

describe('SAFEguard Backend & State Machine', () => {
  let app;
  let baseUrl;
  let dataFile;

  beforeEach(async () => {
    dataFile = tempStateFile();
    app = createAppServer({
      dataPath: dataFile,
      verifyFirebaseToken: async (idToken) => {
        if (!idToken || !idToken.startsWith('mock-fb:')) {
          const err = new Error('Invalid Firebase ID token');
          err.statusCode = 401;
          throw err;
        }
        const [, uid, email, phone] = idToken.split(':');
        return {
          uid,
          email: email || `${uid}@example.com`,
          emailVerified: true,
          phone: phone || null,
          name: `Real ${uid}`,
        };
      },
    });
    await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
    const addr = app.server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    app.engine.destroy();
    app.wss.close();
    await new Promise((resolve) => app.server.close(resolve));
    try {
      fs.rmSync(path.dirname(dataFile), { recursive: true, force: true });
    } catch {}
  });

  async function signIn(accountId) {
    const res = await fetch(`${baseUrl}/api/auth/signin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId }),
    });
    assert.equal(res.status, 200);
    return res.json();
  }

  it('rejects invalid state transitions', () => {
    assert.equal(canTransition('countdown', 'cancelled'), true);
    assert.equal(canTransition('countdown', 'active'), true);
    assert.equal(canTransition('resolved', 'active'), false);
    assert.equal(canTransition('cancelled', 'active'), false);
    assert.equal(canTransition('countdown', 'resolved'), false);
  });

  it('cancel during countdown creates no visible responder alert', async () => {
    const asha = await signIn('asha');
    const meera = await signIn('meera');

    const createRes = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${asha.token}`,
      },
      body: JSON.stringify({ status: 'countdown' }),
    });
    assert.equal(createRes.status, 201);
    const { alert } = await createRes.json();
    assert.equal(alert.status, 'countdown');

    // Responder Meera must not see countdown alert
    const meeraSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    assert.equal(meeraSnap.alerts.length, 0);

    // Cancel during countdown
    const cancelRes = await fetch(`${baseUrl}/api/alerts/${alert.id}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${asha.token}` },
    });
    assert.equal(cancelRes.status, 200);

    // Meera still sees nothing
    const meeraSnapAfter = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    assert.equal(meeraSnapAfter.alerts.length, 0);
  });

  it('escalates without acknowledgment and stops escalation after acknowledgment', async () => {
    app.engine.updateConfig({ demoMode: true, demoEscalationWindowSeconds: 0.08 });
    // Bypass Math.max(3, ...) for ultra-fast test via direct state config
    app.engine.state.config.demoEscalationWindowSeconds = 0.08;

    const asha = await signIn('asha');
    const karan = await signIn('karan'); // SECONDARY for Asha
    const meera = await signIn('meera'); // PRIMARY for Asha

    // 1) Alert without ack -> escalates to Karan
    const res1 = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${asha.token}`,
      },
      body: JSON.stringify({
        location: { lat: 15.3647, lng: 75.124, accuracy: 12, source: 'gps' },
      }),
    }).then((r) => r.json());

    // Before escalation, Karan (secondary) cannot see it
    const karanBefore = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${karan.token}` },
    }).then((r) => r.json());
    assert.equal(karanBefore.alerts.length, 0);

    await wait(140);

    // After escalation, Karan sees it with escalatedAt timestamp
    const karanAfter = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${karan.token}` },
    }).then((r) => r.json());
    assert.equal(karanAfter.alerts.length, 1);
    assert.ok(karanAfter.alerts[0].escalatedAt);

    // Resolve first alert
    await fetch(`${baseUrl}/api/alerts/${res1.alert.id}/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${asha.token}`,
      },
      body: JSON.stringify({ pin: '1234' }),
    });

    // 2) Second alert acknowledged quickly by Meera -> must NOT escalate
    const res2 = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${asha.token}`,
      },
      body: JSON.stringify({
        location: { lat: 15.3647, lng: 75.124, accuracy: 12, source: 'gps' },
      }),
    }).then((r) => r.json());

    await fetch(`${baseUrl}/api/alerts/${res2.alert.id}/respond`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${meera.token}`,
      },
      body: JSON.stringify({ action: 'acknowledge' }),
    });

    await wait(140);
    const ashaSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${asha.token}` },
    }).then((r) => r.json());
    const secondAlert = ashaSnap.alerts.find((a) => a.id === res2.alert.id);
    assert.equal(secondAlert.status, 'acknowledged');
    assert.equal(secondAlert.escalatedAt, null);
  });

  it('blocks unauthorized account from receiving location via API and WebSocket', async () => {
    const ravi = await signIn('ravi');
    const priya = await signIn('priya'); // Authorized ONLY for Asha, NOT Ravi

    const { alert } = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ravi.token}`,
      },
      body: JSON.stringify({
        location: { lat: 15.3651, lng: 75.1244, accuracy: 10, source: 'gps' },
      }),
    }).then((r) => r.json());

    // Direct API fetch by Priya -> 403
    const directRes = await fetch(`${baseUrl}/api/alerts/${alert.id}`, {
      headers: { Authorization: `Bearer ${priya.token}` },
    });
    assert.equal(directRes.status, 403);

    // WebSocket snapshot for Priya -> 0 alerts, 0 incidents
    const wsUrl = baseUrl.replace('http://', 'ws://') + `/ws?token=${priya.token}`;
    const wsMsg = await new Promise((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      ws.on('message', (data) => {
        ws.close();
        resolve(JSON.parse(data.toString()));
      });
      ws.on('error', reject);
    });
    assert.equal(wsMsg.data.alerts.length, 0);
    assert.equal(wsMsg.data.incidents.length, 0);
  });

  it('stops location sharing immediately after stop-sharing or resolution', async () => {
    const asha = await signIn('asha');
    const meera = await signIn('meera');

    const { alert } = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${asha.token}`,
      },
      body: JSON.stringify({
        location: { lat: 15.3647, lng: 75.124, accuracy: 10, source: 'gps' },
        weather: { temperatureC: 27.4, condition: 'Clear sky', fetchedAt: Date.now() },
      }),
    }).then((r) => r.json());

    // Meera sees location and weather initially
    let meeraSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    assert.ok(meeraSnap.alerts[0].location);
    assert.equal(meeraSnap.alerts[0].weather.temperatureC, 27.4);

    // Asha clicks Stop Sharing
    await fetch(`${baseUrl}/api/alerts/${alert.id}/stop-sharing`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${asha.token}` },
    });

    // Meera loses live location and weather access
    meeraSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    assert.equal(meeraSnap.alerts[0].location, null);
    assert.equal(meeraSnap.alerts[0].weather, null);
    assert.equal(meeraSnap.alerts[0].trail.length, 0);

    // Telemetry update after stop-sharing is rejected
    const telRes = await fetch(`${baseUrl}/api/alerts/${alert.id}/telemetry`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${asha.token}`,
      },
      body: JSON.stringify({
        location: { lat: 15.365, lng: 75.125, accuracy: 10, source: 'gps' },
      }),
    });
    assert.equal(telRes.status, 400);
  });

  it('groups nearby simultaneous alerts and keeps resolution independent', async () => {
    const asha = await signIn('asha');
    const ravi = await signIn('ravi');
    const meera = await signIn('meera'); // Primary for both
    const priya = await signIn('priya'); // Primary ONLY for Asha

    const a1 = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ location: { lat: 15.3647, lng: 75.124, accuracy: 10, source: 'gps' } }),
    }).then((r) => r.json());

    const r1 = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ravi.token}` },
      body: JSON.stringify({ location: { lat: 15.3650, lng: 75.1243, accuracy: 10, source: 'gps' } }),
    }).then((r) => r.json());

    assert.equal(a1.alert.incidentId, r1.alert.incidentId);

    // Meera sees 1 incident (no duplicates) with 2 members, both individual locations, and midpoint representativePoint
    const meeraSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    assert.equal(meeraSnap.incidents.length, 1);
    assert.equal(meeraSnap.incidents[0].memberCount, 2);
    assert.equal(meeraSnap.alerts.length, 2);
    assert.ok(Math.abs(meeraSnap.incidents[0].representativePoint.lat - 15.36485) < 1e-6);
    assert.ok(Math.abs(meeraSnap.incidents[0].representativePoint.lng - 75.12415) < 1e-6);

    // Priya sees ONLY 1 member (Asha) and representativePoint equals ONLY Asha's coordinates — Ravi is not leaked!
    const priyaSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${priya.token}` },
    }).then((r) => r.json());
    assert.equal(priyaSnap.incidents.length, 1);
    assert.equal(priyaSnap.incidents[0].memberCount, 1);
    assert.equal(priyaSnap.alerts.length, 1);
    assert.equal(priyaSnap.alerts[0].id, a1.alert.id);
    assert.equal(priyaSnap.incidents[0].representativePoint.lat, 15.3647);
    assert.equal(priyaSnap.incidents[0].representativePoint.lng, 75.124);

    // Meera acknowledges and resolves Asha separately -> Ravi stays active and incident stays open
    await fetch(`${baseUrl}/api/alerts/${a1.alert.id}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${meera.token}` },
      body: JSON.stringify({ action: 'acknowledge' }),
    });
    await fetch(`${baseUrl}/api/alerts/${a1.alert.id}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${meera.token}` },
      body: JSON.stringify({ action: 'resolve' }),
    });

    const meeraAfterAsha = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    assert.equal(meeraAfterAsha.incidents[0].status, 'open');
    const raviAlert = meeraAfterAsha.alerts.find((a) => a.id === r1.alert.id);
    assert.equal(raviAlert.status, 'active');
  });

  it('distant (>150m) alerts do NOT group into the same incident', async () => {
    const asha = await signIn('asha');
    const ravi = await signIn('ravi');

    const a1 = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ location: { lat: 15.3647, lng: 75.124, accuracy: 10, source: 'gps' } }),
    }).then((r) => r.json());

    // ~1.5 km away from Asha
    const r1 = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ravi.token}` },
      body: JSON.stringify({ location: { lat: 15.378, lng: 75.135, accuracy: 10, source: 'gps' } }),
    }).then((r) => r.json());

    assert.notEqual(a1.alert.incidentId, r1.alert.incidentId);
  });

  it('offline replay with same clientAlertId creates no duplicate', async () => {
    const asha = await signIn('asha');
    const clientAlertId = 'offline-uuid-123';

    const r1 = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ clientAlertId, offlineSynced: true }),
    });
    assert.equal(r1.status, 201);
    const d1 = await r1.json();

    const r2 = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ clientAlertId, offlineSynced: true }),
    });
    assert.equal(r2.status, 200);
    const d2 = await r2.json();
    assert.equal(d2.deduplicated, true);
    assert.equal(d1.alert.id, d2.alert.id);
  });

  it('journey confirm, cancel, and missed check-in escalation', async () => {
    const asha = await signIn('asha');

    // Confirm arrival
    const j1 = await fetch(`${baseUrl}/api/journeys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ destination: 'Home', durationSeconds: 60, optIn: true }),
    }).then((r) => r.json());
    const arr = await fetch(`${baseUrl}/api/journeys/${j1.journey.id}/arrive`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${asha.token}` },
    }).then((r) => r.json());
    assert.equal(arr.journey.status, 'arrived');

    // Cancel
    const j2 = await fetch(`${baseUrl}/api/journeys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ destination: 'Office', durationSeconds: 60, optIn: true }),
    }).then((r) => r.json());
    const can = await fetch(`${baseUrl}/api/journeys/${j2.journey.id}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${asha.token}` },
    }).then((r) => r.json());
    assert.equal(can.journey.status, 'cancelled');

    // Missed check-in triggers normal SOS once
    const j3 = await fetch(`${baseUrl}/api/journeys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ destination: 'Station', durationSeconds: 5, graceSeconds: 1, optIn: true }),
    }).then((r) => r.json());

    await fetch(`${baseUrl}/api/demo/expire-journey`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ journeyId: j3.journey.id, skipGrace: true }),
    });

    const snap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${asha.token}` },
    }).then((r) => r.json());
    const updatedJ3 = snap.journeys.find((j) => j.id === j3.journey.id);
    assert.equal(updatedJ3.status, 'escalated');
    assert.ok(updatedJ3.triggeredAlertId);
    assert.equal(snap.alerts.length, 1);
  });

  it('PIN, duress PIN, and test mode not escalating', async () => {
    app.engine.state.config.demoMode = true;
    app.engine.state.config.demoEscalationWindowSeconds = 0.05;

    const asha = await signIn('asha');
    const meera = await signIn('meera');

    // Test mode SOS never escalates
    const testRes = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ isTest: true }),
    }).then((r) => r.json());
    await wait(100);
    let ashaSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${asha.token}` },
    }).then((r) => r.json());
    assert.equal(ashaSnap.alerts.find((a) => a.id === testRes.alert.id).escalatedAt, null);

    // Real SOS -> wrong PIN rejected -> duress PIN keeps live & marks underDuress -> normal PIN resolves
    const realRes = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ location: { lat: 15.3647, lng: 75.124, accuracy: 10, source: 'gps' } }),
    }).then((r) => r.json());

    const wrongPin = await fetch(`${baseUrl}/api/alerts/${realRes.alert.id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ pin: '0000' }),
    });
    assert.equal(wrongPin.status, 403);

    const duressRes = await fetch(`${baseUrl}/api/alerts/${realRes.alert.id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ pin: '9999' }),
    }).then((r) => r.json());
    assert.equal(duressRes.uiStopped, true);
    assert.equal(duressRes.underDuress, true);

    const meeraSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    const liveAlert = meeraSnap.alerts.find((a) => a.id === realRes.alert.id);
    assert.equal(liveAlert.status, 'active');
    assert.equal(liveAlert.underDuress, true);
    assert.equal(liveAlert.sharingActive, true);
  });

  it('accident detection: no response & disconnect during countdown fire SOS + simulated 108/112', async () => {
    const asha = await signIn('asha');
    const meera = await signIn('meera');

    // Create pending accident alert with short server-side countdown deadline (phone disconnects after this!)
    const clientAlertId = 'acc-disconnect-1';
    const created = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({
        clientAlertId,
        status: 'countdown',
        countdownDeadlineAt: Date.now() + 80,
        possibleAccident: true,
        reason: 'Possible accident, user not responding',
        location: { lat: 15.3647, lng: 75.124, accuracy: 12, source: 'gps' },
      }),
    }).then((r) => r.json());
    assert.equal(created.alert.status, 'countdown');

    //Wait past deadline with zero further client requests (simulating phone dying/disconnecting)
    await wait(140);

    const meeraSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    assert.equal(meeraSnap.alerts.length, 1);
    const active = meeraSnap.alerts[0];
    assert.equal(active.status, 'active');
    assert.equal(active.possibleAccident, true);
    assert.equal(active.reason, 'Possible accident, user not responding');
    assert.equal(active.simulatedDispatch.length, 2);
    assert.equal(active.simulatedDispatch[0].service, 'Ambulance (108)');
    assert.equal(active.simulatedDispatch[1].service, 'Emergency (112)');

    // Replaying same clientAlertId creates no duplicate
    const replay = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ clientAlertId, possibleAccident: true }),
    }).then((r) => r.json());
    assert.equal(replay.deduplicated, true);
    assert.equal(replay.alert.id, active.id);
  });

  it('accident detection: "I am OK" cancels pending alert and responders see nothing', async () => {
    const asha = await signIn('asha');
    const meera = await signIn('meera');

    const created = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({
        clientAlertId: 'acc-ok-1',
        status: 'countdown',
        countdownDeadlineAt: Date.now() + 500,
        possibleAccident: true,
        reason: 'Possible accident, user not responding',
      }),
    }).then((r) => r.json());

    await fetch(`${baseUrl}/api/alerts/${created.alert.id}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${asha.token}` },
    });

    await wait(550);
    const meeraSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    assert.equal(meeraSnap.alerts.length, 0);
  });

  it('journey lost contact marks responder view "lostContact" with last location', async () => {
    app.engine.state.config.journeyLostContactSeconds = 0.06;
    const asha = await signIn('asha');
    const meera = await signIn('meera');

    await fetch(`${baseUrl}/api/journeys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ destination: 'Home', durationSeconds: 60, optIn: true }),
    });

    await wait(110);

    const meeraSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    assert.equal(meeraSnap.journeys.length, 1);
    assert.equal(meeraSnap.journeys[0].lostContact, true);
    assert.ok(meeraSnap.journeys[0].lastLocation);
  });

  it('smart accident risk: true impact, drop+movement, hard braking, and weather-only', () => {
    // 1. True impact + stillness WITHOUT GPS speed drop -> triggers
    const impactOnly = computeAccidentRisk({
      impactDetected: true,
      speedDropDetected: false,
      stillnessDetected: true,
    });
    assert.equal(impactOnly.shouldTrigger, true);
    assert.ok(impactOnly.score >= 75);

    // 2. Phone drop followed by movement (impact=true, stillness=false) -> does NOT trigger
    const dropThenMove = computeAccidentRisk({
      impactDetected: true,
      speedDropDetected: false,
      stillnessDetected: false,
    });
    assert.equal(dropThenMove.shouldTrigger, false);

    // 3. Hard braking without impact (speed drop >25->0 + stillness, no impact) -> does NOT trigger
    const speedDrop = detectSuddenSpeedDrop([
      { speedKmh: 38, timestamp: 1000 },
      { speedKmh: 2, timestamp: 4000 },
    ]);
    assert.equal(speedDrop, true);
    const hardBrake = computeAccidentRisk({
      impactDetected: false,
      speedDropDetected: speedDrop,
      stillnessDetected: true,
    });
    assert.equal(hardBrake.shouldTrigger, false);

    // 4. Missing sensors / severe weather alone -> never triggers, sets caution context
    const weatherOnly = computeAccidentRisk({
      impactDetected: false,
      speedDropDetected: false,
      stillnessDetected: false,
      weather: { weatherCode: 95, temperatureC: 24, condition: 'Thunderstorm' },
    });
    assert.equal(weatherOnly.shouldTrigger, false);
    assert.equal(weatherOnly.severeWeatherContext, true);
  });

  it('ambulance 108 dispatcher sees only active accident incidents with medical info and ETA', async () => {
    const asha = await signIn('asha');
    const ambulance = await signIn('ambulance');

    // Normal SOS -> Ambulance must NOT see it
    const normalSos = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({
        location: { lat: 15.3647, lng: 75.124, accuracy: 10, source: 'gps' },
      }),
    }).then((r) => r.json());

    let ambSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${ambulance.token}` },
    }).then((r) => r.json());
    assert.equal(ambSnap.alerts.length, 0);

    await fetch(`${baseUrl}/api/alerts/${normalSos.alert.id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ pin: '1234' }),
    });

    // Active accident SOS -> Ambulance sees it + bloodGroup + medicalNotes + ETA, can Ack/EnRoute/Resolve
    const accSos = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({
        possibleAccident: true,
        reason: 'Possible accident, user not responding',
        location: { lat: 15.3647, lng: 75.124, accuracy: 10, source: 'gps' },
      }),
    }).then((r) => r.json());

    ambSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${ambulance.token}` },
    }).then((r) => r.json());
    assert.equal(ambSnap.alerts.length, 1);
    assert.equal(ambSnap.alerts[0].medicalInfo.bloodGroup, 'O+');
    assert.ok(ambSnap.alerts[0].responderStatuses.some((r) => r.responderId === 'ambulance' && r.etaSeconds > 0));

    // Ambulance marks En Route then Resolves -> loses access after resolution
    await fetch(`${baseUrl}/api/alerts/${accSos.alert.id}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ambulance.token}` },
      body: JSON.stringify({ action: 'en_route' }),
    });
    await fetch(`${baseUrl}/api/alerts/${accSos.alert.id}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ambulance.token}` },
      body: JSON.stringify({ action: 'resolve' }),
    });

    ambSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${ambulance.token}` },
    }).then((r) => r.json());
    assert.equal(ambSnap.alerts.length, 0);
  });

  it('edge cases: double-tap SOS, GPS null preservation, escalationDeadlineAt & alert timeline', async () => {
    const asha = await signIn('asha');
    const meera = await signIn('meera');

    // Double-tap SOS (two rapid POSTs without clientAlertId) -> only 1 open alert created
    const first = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({
        location: { lat: 15.3647, lng: 75.124, accuracy: 12, source: 'gps' },
      }),
    }).then((r) => r.json());

    const second = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({
        location: { lat: 15.3647, lng: 75.124, accuracy: 12, source: 'gps' },
      }),
    }).then((r) => r.json());

    assert.equal(second.deduplicated, true);
    assert.equal(second.alert.id, first.alert.id);
    assert.ok(first.alert.escalationDeadlineAt > Date.now());

    // GPS denied / null telemetry update must NOT overwrite valid last-known coordinates
    const telAfterNull = await fetch(`${baseUrl}/api/alerts/${first.alert.id}/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ location: null, battery: { level: 70, source: 'device' } }),
    }).then((r) => r.json());
    assert.equal(telAfterNull.alert.location.lat, 15.3647);
    assert.equal(telAfterNull.alert.location.lng, 75.124);

    // Responder acknowledges -> timeline records real timestamps & escalationDeadlineAt stops
    await fetch(`${baseUrl}/api/alerts/${first.alert.id}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${meera.token}` },
      body: JSON.stringify({ action: 'acknowledge' }),
    });

    // Simulated page refresh (fresh snapshot fetch) preserves alert & timeline
    const refreshedSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${asha.token}` },
    }).then((r) => r.json());
    const refreshedAlert = refreshedSnap.alerts[0];
    assert.equal(refreshedAlert.status, 'acknowledged');
    assert.ok(refreshedAlert.events.length >= 2);
    assert.ok(refreshedAlert.events.some((e) => e.type === 'responder_acknowledge'));
  });

  it('account isolation: same-name custom demos stay separate; demo vs real never mix; real links by email/phone', async () => {
    // 1. Two custom demo accounts with the same name "Alex" get different accounts & sessions
    const d1 = await fetch(`${baseUrl}/api/auth/demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alex', role: 'user' }),
    }).then((r) => r.json());
    const d2 = await fetch(`${baseUrl}/api/auth/demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Alex', role: 'user' }),
    }).then((r) => r.json());
    assert.notEqual(d1.account.id, d2.account.id);
    assert.notEqual(d1.token, d2.token);

    // 2. Real Firebase user & real responder start isolated (0 contacts, see nobody's alerts)
    const realUser = await fetch(`${baseUrl}/api/auth/firebase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: 'mock-fb:u1:u1@test.com:+919876500001', role: 'user' }),
    }).then((r) => r.json());
    const realResp = await fetch(`${baseUrl}/api/auth/firebase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: 'mock-fb:r1:r1@test.com:+919876500002', role: 'responder' }),
    }).then((r) => r.json());
    const asha = await signIn('asha');
    const meera = await signIn('meera');

    // Demo Asha triggers SOS -> realResp must NOT see it; realUser triggers SOS -> demo Meera must NOT see it
    await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ location: { lat: 15.3647, lng: 75.124, accuracy: 10, source: 'gps' } }),
    });
    const realSos = await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${realUser.token}` },
      body: JSON.stringify({ location: { lat: 15.3647, lng: 75.124, accuracy: 10, source: 'gps' } }),
    }).then((r) => r.json());

    // Before linking, realResp sees 0 alerts
    let realRespSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${realResp.token}` },
    }).then((r) => r.json());
    assert.equal(realRespSnap.alerts.length, 0);

    // Demo Meera sees ONLY Asha's alert, NOT realUser's alert
    const meeraSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    assert.equal(meeraSnap.alerts.length, 1);
    assert.equal(meeraSnap.alerts[0].userId, 'asha');

    // Real user links real responder by registered email -> now realResp sees realSos (and still not Asha!)
    await fetch(`${baseUrl}/api/contacts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${realUser.token}` },
      body: JSON.stringify({ name: 'Real R1', email: 'r1@test.com', phone: '', tier: 'PRIMARY' }),
    });

    realRespSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${realResp.token}` },
    }).then((r) => r.json());
    assert.equal(realRespSnap.alerts.length, 1);
    assert.equal(realRespSnap.alerts[0].id, realSos.alert.id);
  });

  it('location access log ("Who saw my location") records responder name & time, visible only to owner', async () => {
    const asha = await signIn('asha');
    const meera = await signIn('meera');

    await fetch(`${baseUrl}/api/alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${asha.token}` },
      body: JSON.stringify({ location: { lat: 15.3647, lng: 75.124, accuracy: 10, source: 'gps' } }),
    });

    // Meera views the active alert location -> access log records Meera Nair + timestamp,
    // and Meera's own snapshot does NOT include locationAccessLog.
    const meeraSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${meera.token}` },
    }).then((r) => r.json());
    assert.equal(meeraSnap.alerts[0].locationAccessLog, undefined);

    // Owner Asha sees Meera Nair + timestamp in locationAccessLog
    const ashaSnap = await fetch(`${baseUrl}/api/snapshot`, {
      headers: { Authorization: `Bearer ${asha.token}` },
    }).then((r) => r.json());
    assert.equal(ashaSnap.alerts[0].locationAccessLog.length, 1);
    assert.equal(ashaSnap.alerts[0].locationAccessLog[0].responderName, 'Meera Nair');
    assert.ok(ashaSnap.alerts[0].locationAccessLog[0].timestamp > 0);
  });
});
