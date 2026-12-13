import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { JsonStore } from './store.js';
import { SafeguardEngine } from './engine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DEFAULT_DATA_PATH = path.join(__dirname, 'data', 'state.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

function parseJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

export function createAppServer(options = {}) {
  const dataPath = options.dataPath || process.env.SAFEGUARD_DATA_PATH || DEFAULT_DATA_PATH;
  const store = new JsonStore(dataPath);
  let wss = null;

  const broadcastAll = () => {
    if (!wss) return;
    for (const client of wss.clients) {
      if (client.readyState === 1 && client.accountId) {
        const snapshot = engine.getSnapshotForViewer(client.accountId);
        if (snapshot) {
          client.send(JSON.stringify({ type: 'snapshot', data: snapshot }));
        }
      }
    }
  };

  const engine = new SafeguardEngine(store, {
    now: options.now,
    onBroadcast: broadcastAll,
    verifyFirebaseToken: options.verifyFirebaseToken,
  });
  engine.init();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    // Health check
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, time: engine.now() });
    }

    // List seeded demo accounts for quick sign-in buttons (never exposes real users)
    if (pathname === '/api/accounts' && req.method === 'GET') {
      return sendJson(res, 200, {
        accounts: engine.state.accounts
          .filter((a) => a.isDemo && !a.id.startsWith('demo-'))
          .map((a) => ({
            id: a.id,
            name: a.name,
            role: a.role,
            phone: a.phone,
          })),
      });
    }

    // Demo quick sign-in -> returns token
    if (pathname === '/api/auth/signin' && req.method === 'POST') {
      try {
        const body = await parseJsonBody(req);
        const result = engine.signIn(body.accountId);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, err.statusCode || 400, { error: err.message });
      }
    }

    // Custom Demo sign-in (any name, role, tier; unique session per sign-in)
    if (pathname === '/api/auth/demo' && req.method === 'POST') {
      try {
        const body = await parseJsonBody(req);
        const result = engine.signInCustomDemo(body);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, err.statusCode || 400, { error: err.message });
      }
    }

    // Real Firebase Auth sign-in (verifies ID token on server)
    if (pathname === '/api/auth/firebase' && req.method === 'POST') {
      try {
        const body = await parseJsonBody(req);
        const result = await engine.signInFirebase(body.idToken, body.role);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, err.statusCode || 401, { error: err.message });
      }
    }

    // Sign out
    if (pathname === '/api/auth/signout' && req.method === 'POST') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      engine.signOutToken(token);
      return sendJson(res, 200, { ok: true });
    }

    // Protected API routes
    if (pathname.startsWith('/api/')) {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const actor = engine.authenticate(token);
      if (!actor) {
        return sendJson(res, 401, { error: 'Unauthorized: valid session token required' });
      }

      try {
        if (pathname === '/api/snapshot' && req.method === 'GET') {
          return sendJson(res, 200, engine.getSnapshotForViewer(actor.id));
        }

        if (pathname === '/api/account/settings' && req.method === 'PATCH') {
          const body = await parseJsonBody(req);
          const updated = engine.updateAccountSettings(actor.id, body);
          return sendJson(res, 200, { account: updated });
        }

        // Contacts CRUD
        if (pathname === '/api/contacts' && req.method === 'GET') {
          return sendJson(res, 200, { contacts: engine.getContacts(actor.id) });
        }
        if (pathname === '/api/contacts' && req.method === 'POST') {
          const body = await parseJsonBody(req);
          const contact = engine.addContact(actor.id, body);
          return sendJson(res, 201, { contact });
        }
        const contactMatch = pathname.match(/^\/api\/contacts\/([^/]+)$/);
        if (contactMatch && req.method === 'PATCH') {
          const body = await parseJsonBody(req);
          const contact = engine.updateContact(actor.id, contactMatch[1], body);
          return sendJson(res, 200, { contact });
        }
        if (contactMatch && req.method === 'DELETE') {
          const out = engine.deleteContact(actor.id, contactMatch[1]);
          return sendJson(res, 200, out);
        }

        // Alerts
        if (pathname === '/api/alerts' && req.method === 'POST') {
          const body = await parseJsonBody(req);
          const out = engine.createAlert(actor.id, body);
          return sendJson(res, out.deduplicated ? 200 : 201, {
            ...out,
            alert: engine.projectAlertForViewer(out.alert, actor.id),
          });
        }

        const alertGetMatch = pathname.match(/^\/api\/alerts\/([^/]+)$/);
        if (alertGetMatch && req.method === 'GET') {
          const alert = engine.state.alerts.find((a) => a.id === alertGetMatch[1]);
          if (!alert) return sendJson(res, 404, { error: 'Alert not found' });
          const projected = engine.projectAlertForViewer(alert, actor.id);
          if (!projected) return sendJson(res, 403, { error: 'Forbidden' });
          return sendJson(res, 200, { alert: projected });
        }

        const alertActivateMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/activate$/);
        if (alertActivateMatch && req.method === 'POST') {
          const alert = engine.activateCountdownAlert(actor.id, alertActivateMatch[1]);
          return sendJson(res, 200, { alert: engine.projectAlertForViewer(alert, actor.id) });
        }

        const alertCancelMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/cancel$/);
        if (alertCancelMatch && req.method === 'POST') {
          const alert = engine.cancelAlert(actor.id, alertCancelMatch[1]);
          return sendJson(res, 200, { alert: engine.projectAlertForViewer(alert, actor.id) });
        }

        const alertTelemetryMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/telemetry$/);
        if (alertTelemetryMatch && req.method === 'POST') {
          const body = await parseJsonBody(req);
          const alert = engine.updateAlertTelemetry(actor.id, alertTelemetryMatch[1], body);
          return sendJson(res, 200, { alert: engine.projectAlertForViewer(alert, actor.id) });
        }

        const alertStopShareMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/stop-sharing$/);
        if (alertStopShareMatch && req.method === 'POST') {
          const alert = engine.stopSharing(actor.id, alertStopShareMatch[1]);
          return sendJson(res, 200, { alert: engine.projectAlertForViewer(alert, actor.id) });
        }

        const alertResolveMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/resolve$/);
        if (alertResolveMatch && req.method === 'POST') {
          const body = await parseJsonBody(req);
          const result = engine.resolveAlert(actor.id, alertResolveMatch[1], body);
          return sendJson(res, 200, {
            ...result,
            alert: engine.projectAlertForViewer(result.alert, actor.id),
          });
        }

        const alertRespondMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/respond$/);
        if (alertRespondMatch && req.method === 'POST') {
          const body = await parseJsonBody(req);
          const alert = engine.responderAction(
            actor.id,
            alertRespondMatch[1],
            body.action,
            body.responderLocation
          );
          return sendJson(res, 200, { alert: engine.projectAlertForViewer(alert, actor.id) });
        }

        // Journeys (E2 & Follow Me)
        if (pathname === '/api/journeys' && req.method === 'POST') {
          const body = await parseJsonBody(req);
          const journey = engine.createJourney(actor.id, body);
          return sendJson(res, 201, { journey });
        }
        const journeyLocMatch = pathname.match(/^\/api\/journeys\/([^/]+)\/location$/);
        if (journeyLocMatch && req.method === 'POST') {
          const body = await parseJsonBody(req);
          const journey = engine.updateJourneyLocation(actor.id, journeyLocMatch[1], body.location);
          return sendJson(res, 200, { journey });
        }
        const journeyExtendMatch = pathname.match(/^\/api\/journeys\/([^/]+)\/extend$/);
        if (journeyExtendMatch && req.method === 'POST') {
          const body = await parseJsonBody(req);
          const journey = engine.extendJourney(actor.id, journeyExtendMatch[1], body.extraSeconds || 600);
          return sendJson(res, 200, { journey });
        }
        const journeyArriveMatch = pathname.match(/^\/api\/journeys\/([^/]+)\/arrive$/);
        if (journeyArriveMatch && req.method === 'POST') {
          const journey = engine.confirmJourneyArrival(actor.id, journeyArriveMatch[1]);
          return sendJson(res, 200, { journey });
        }
        const journeyCancelMatch = pathname.match(/^\/api\/journeys\/([^/]+)\/cancel$/);
        if (journeyCancelMatch && req.method === 'POST') {
          const journey = engine.cancelJourney(actor.id, journeyCancelMatch[1]);
          return sendJson(res, 200, { journey });
        }

        // Demo controls
        if (pathname === '/api/demo/config' && req.method === 'PATCH') {
          const body = await parseJsonBody(req);
          const config = engine.updateConfig(body);
          return sendJson(res, 200, { config });
        }
        if (pathname === '/api/demo/reset' && req.method === 'POST') {
          const out = engine.resetDemo();
          return sendJson(res, 200, out);
        }
        if (pathname === '/api/demo/expire-journey' && req.method === 'POST') {
          const body = await parseJsonBody(req);
          if (body.journeyId) {
            engine.onJourneyDeadline(body.journeyId);
            if (body.skipGrace) engine.onJourneyGraceExpired(body.journeyId);
          }
          return sendJson(res, 200, { ok: true });
        }
        if (pathname === '/api/demo/trigger-nearby-user' && req.method === 'POST') {
          const body = await parseJsonBody(req);
          const targetUserId = body.userId || 'ravi';
          const out = engine.createAlert(targetUserId, {
            location: body.location || {
              lat: 15.3651,
              lng: 75.1244,
              accuracy: 16,
              timestamp: engine.now(),
              source: 'simulated',
            },
            battery: { level: 72, source: 'simulated' },
            source: 'demo_nearby_user',
          });
          return sendJson(res, 201, { alertId: out.alert.id });
        }

        return sendJson(res, 404, { error: 'Not found' });
      } catch (err) {
        return sendJson(res, err.statusCode || 500, { error: err.message });
      }
    }

    // Static files (dist/ for demo mode, fallback to public/)
    const safeRel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const distFile = path.join(DIST_DIR, safeRel);
    const publicFile = path.join(ROOT_DIR, 'public', safeRel);
    let targetFile = null;

    if (fs.existsSync(distFile) && fs.statSync(distFile).isFile()) {
      targetFile = distFile;
    } else if (fs.existsSync(publicFile) && fs.statSync(publicFile).isFile()) {
      targetFile = publicFile;
    } else if (fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
      targetFile = path.join(DIST_DIR, 'index.html');
    }

    if (targetFile) {
      const ext = path.extname(targetFile);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(targetFile).pipe(res);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found. Run `npm run build` first for demo mode or use Vite dev server.');
  });

  wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws, req) => {
    const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const token = reqUrl.searchParams.get('token') || '';
    const account = engine.authenticate(token);
    if (!account) {
      ws.close(4001, 'Unauthorized');
      return;
    }
    ws.accountId = account.id;
    const snapshot = engine.getSnapshotForViewer(account.id);
    if (snapshot) {
      ws.send(JSON.stringify({ type: 'snapshot', data: snapshot }));
    }
  });

  return { server, wss, engine, store };
}

// Start server when run directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3001);
  const { server } = createAppServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`SAFEguard server listening on http://0.0.0.0:${port}`);
  });
}
