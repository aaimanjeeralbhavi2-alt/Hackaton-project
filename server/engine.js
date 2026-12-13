import crypto from 'node:crypto';
import { estimateEtaSeconds, haversineMeters, isValidCoord } from './geo.js';
import { canTransition, isAlertOpen, transitionAlert } from './stateMachine.js';
import { verifyFirebaseIdToken } from './firebaseAuth.js';

export class SafeguardEngine {
  constructor(store, options = {}) {
    this.store = store;
    this.now = options.now || (() => Date.now());
    this.onBroadcast = options.onBroadcast || (() => {});
    this.verifyFirebaseToken = options.verifyFirebaseToken || verifyFirebaseIdToken;
    this.escalationTimers = new Map();
    this.countdownTimers = new Map();
    this.journeyTimers = new Map();
    this.journeyLostTimers = new Map();
  }

  init() {
    this.store.load();
    this.rearmTimers();
  }

  destroy() {
    for (const t of this.escalationTimers.values()) clearTimeout(t);
    for (const t of this.countdownTimers.values()) clearTimeout(t);
    for (const t of this.journeyTimers.values()) clearTimeout(t);
    for (const t of this.journeyLostTimers.values()) clearTimeout(t);
    this.escalationTimers.clear();
    this.countdownTimers.clear();
    this.journeyTimers.clear();
    this.journeyLostTimers.clear();
  }

  get state() {
    return this.store.state;
  }

  save() {
    this.store.save();
  }

  addHistory(entry) {
    const item = {
      id: `hist-${crypto.randomUUID().slice(0, 8)}`,
      timestamp: this.now(),
      ...entry,
    };
    this.state.history.unshift(item);
    if (this.state.history.length > 250) {
      this.state.history.length = 250;
    }
    return item;
  }

  // --- Auth & Accounts ---

  signIn(accountId) {
    const account = this.state.accounts.find((a) => a.id === accountId);
    if (!account) {
      const err = new Error('Account not found');
      err.statusCode = 404;
      throw err;
    }
    const token = crypto.randomBytes(24).toString('hex');
    this.state.sessions[token] = {
      accountId: account.id,
      createdAt: this.now(),
    };
    this.save();
    return {
      token,
      account: this.sanitizeAccount(account),
    };
  }

  /**
   * Custom Demo sign-in: any name, role ('user'|'responder'), tier ('PRIMARY'|'SECONDARY').
   * Always creates a unique account ID so same names NEVER share a session.
   * Auto-links demo users to demo responders.
   */
  signInCustomDemo({ name, role = 'user', tier = 'PRIMARY' }) {
    const cleanName = String(name || '').trim();
    if (cleanName.length < 2) {
      throw Object.assign(new Error('Name must be at least 2 characters'), { statusCode: 400 });
    }
    const cleanRole = role === 'responder' ? 'responder' : 'user';
    const cleanTier = tier === 'SECONDARY' ? 'SECONDARY' : 'PRIMARY';
    const now = this.now();
    const id = `demo-${crypto.randomUUID().slice(0, 8)}`;
    const fakePhone = `+91 90000 ${String(Math.floor(10000 + Math.random() * 89999))}`;

    const account = {
      id,
      name: cleanName,
      role: cleanRole,
      isDemo: true,
      phone: fakePhone,
      pin: '1234',
      duressPin: '9999',
      onboardingDone: true,
      ...(cleanRole === 'user'
        ? {
            lastKnownLocation: {
              lat: 15.3647,
              lng: 75.124,
              accuracy: 18,
              timestamp: now,
              source: 'simulated',
            },
          }
        : {
            responderLocation: {
              lat: 15.3685,
              lng: 75.1225,
              accuracy: 15,
              timestamp: now,
              source: 'simulated',
            },
          }),
    };
    this.state.accounts.push(account);

    if (cleanRole === 'user') {
      const demoResponders = this.state.accounts.filter(
        (a) => a.isDemo && a.role === 'responder'
      );
      for (const resp of demoResponders) {
        this.state.contacts.push({
          id: `c-${crypto.randomUUID().slice(0, 8)}`,
          userId: id,
          responderId: resp.id,
          name: resp.name,
          phone: resp.phone,
          relation: 'Demo Responder',
          tier: resp.id === 'karan' ? 'SECONDARY' : 'PRIMARY',
        });
      }
    } else {
      const demoUsers = this.state.accounts.filter((a) => a.isDemo && a.role === 'user');
      for (const u of demoUsers) {
        this.state.contacts.push({
          id: `c-${crypto.randomUUID().slice(0, 8)}`,
          userId: u.id,
          responderId: id,
          name: cleanName,
          phone: fakePhone,
          relation: 'Demo Responder',
          tier: cleanTier,
        });
      }
    }

    return this.signIn(id);
  }

  /**
   * Real Firebase account sign-in: verifies ID token on the server.
   * Completely isolated from Demo accounts (isDemo: false).
   * New real users start with zero contacts and see nobody's location until linked.
   */
  async signInFirebase(idToken, requestedRole = 'user') {
    const claims = await this.verifyFirebaseToken(idToken);
    const id = `fb-${claims.uid}`;
    let account = this.state.accounts.find((a) => a.id === id);
    const now = this.now();

    if (!account) {
      const cleanRole = requestedRole === 'responder' ? 'responder' : 'user';
      account = {
        id,
        firebaseUid: claims.uid,
        name: claims.name || claims.email || claims.phone || 'SAFE YOU User',
        email: claims.email || null,
        emailVerified: Boolean(claims.emailVerified),
        phone: claims.phone || '',
        role: cleanRole,
        isDemo: false,
        pin: '1234',
        duressPin: '9999',
        onboardingDone: false,
        ...(cleanRole === 'responder'
          ? {
              responderLocation: {
                lat: 15.3647,
                lng: 75.124,
                accuracy: 20,
                timestamp: now,
                source: 'gps',
              },
            }
          : {}),
      };
      this.state.accounts.push(account);
    } else {
      if (claims.email) account.email = claims.email;
      if (claims.phone) account.phone = claims.phone;
      if (claims.name) account.name = claims.name;
      account.emailVerified = Boolean(claims.emailVerified);
      if (requestedRole === 'responder' || requestedRole === 'user') {
        account.role = requestedRole;
      }
    }

    return this.signIn(account.id);
  }

  signOutToken(token) {
    if (token && this.state.sessions[token]) {
      delete this.state.sessions[token];
      this.save();
    }
  }

  authenticate(token) {
    if (!token) return null;
    const session = this.state.sessions[token];
    if (!session) return null;
    const account = this.state.accounts.find((a) => a.id === session.accountId);
    return account || null;
  }

  sanitizeAccount(account) {
    if (!account) return null;
    const { pin, duressPin, ...rest } = account;
    return {
      ...rest,
      hasPin: Boolean(pin),
      hasDuressPin: Boolean(duressPin),
    };
  }

  getAccount(accountId) {
    return this.state.accounts.find((a) => a.id === accountId) || null;
  }

  updateAccountSettings(accountId, patch) {
    const account = this.getAccount(accountId);
    if (!account) throw Object.assign(new Error('Account not found'), { statusCode: 404 });
    if (typeof patch.onboardingDone === 'boolean') {
      account.onboardingDone = patch.onboardingDone;
    }
    if (typeof patch.bloodGroup === 'string') {
      account.bloodGroup = patch.bloodGroup.trim().slice(0, 12);
    }
    if (typeof patch.medicalNotes === 'string') {
      account.medicalNotes = patch.medicalNotes.trim().slice(0, 200);
    }
    if (typeof patch.pin === 'string') {
      if (!/^\d{4}$/.test(patch.pin)) {
        throw Object.assign(new Error('PIN must be 4 digits'), { statusCode: 400 });
      }
      account.pin = patch.pin;
    }
    if (typeof patch.duressPin === 'string') {
      if (!/^\d{4}$/.test(patch.duressPin)) {
        throw Object.assign(new Error('Duress PIN must be 4 digits'), { statusCode: 400 });
      }
      if (patch.duressPin === account.pin) {
        throw Object.assign(new Error('Duress PIN must differ from normal PIN'), { statusCode: 400 });
      }
      account.duressPin = patch.duressPin;
    }
    if (isValidCoord(patch.responderLocation) && (account.role === 'responder' || account.role === 'ambulance')) {
      account.responderLocation = {
        lat: patch.responderLocation.lat,
        lng: patch.responderLocation.lng,
        accuracy: patch.responderLocation.accuracy ?? 20,
        timestamp: this.now(),
        source: patch.responderLocation.source || 'gps',
      };
    }
    this.save();
    this.onBroadcast();
    return this.sanitizeAccount(account);
  }

  // --- Contacts (F1) ---

  getContacts(userId) {
    return this.state.contacts.filter((c) => c.userId === userId);
  }

  validateContactInput(data, ownerAccount = null) {
    const name = String(data.name || '').trim();
    const phone = String(data.phone || '').trim();
    const email = String(data.email || '').trim().toLowerCase();
    const tier = data.tier === 'SECONDARY' ? 'SECONDARY' : data.tier === 'PRIMARY' ? 'PRIMARY' : null;
    if (name.length < 2) {
      throw Object.assign(new Error('Contact name must be at least 2 characters'), { statusCode: 400 });
    }
    const digits = phone.replace(/\D/g, '');
    if (!email && (digits.length < 7 || digits.length > 15)) {
      throw Object.assign(new Error('Enter a valid phone number (7-15 digits) or registered email'), { statusCode: 400 });
    }
    if (!tier) {
      throw Object.assign(new Error('Contact tier must be PRIMARY or SECONDARY'), { statusCode: 400 });
    }

    // Strict isolation: Demo users only match Demo accounts; Real users only match Real accounts
    const ownerIsDemo = ownerAccount ? Boolean(ownerAccount.isDemo) : true;
    const matchedResponder = this.state.accounts.find((a) => {
      if (Boolean(a.isDemo) !== ownerIsDemo) return false;
      if (a.role !== 'responder') return false;
      if (email && a.email && a.email.toLowerCase() === email) return true;
      if (digits && a.phone && a.phone.replace(/\D/g, '') === digits) return true;
      return false;
    });

    return {
      name,
      phone,
      email: email || null,
      relation: String(data.relation || 'Trusted Contact').trim() || 'Trusted Contact',
      tier,
      responderId: matchedResponder?.id || (ownerIsDemo ? data.responderId || null : null),
    };
  }

  addContact(userId, data) {
    const owner = this.getAccount(userId);
    const valid = this.validateContactInput(data, owner);
    const contact = {
      id: `c-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      ...valid,
    };
    this.state.contacts.push(contact);
    this.save();
    this.onBroadcast();
    return contact;
  }

  updateContact(userId, contactId, data) {
    const owner = this.getAccount(userId);
    const contact = this.state.contacts.find((c) => c.id === contactId && c.userId === userId);
    if (!contact) throw Object.assign(new Error('Contact not found'), { statusCode: 404 });
    const valid = this.validateContactInput({ ...contact, ...data }, owner);
    Object.assign(contact, valid);
    this.save();
    this.onBroadcast();
    return contact;
  }

  deleteContact(userId, contactId) {
    const idx = this.state.contacts.findIndex((c) => c.id === contactId && c.userId === userId);
    if (idx === -1) throw Object.assign(new Error('Contact not found'), { statusCode: 404 });
    this.state.contacts.splice(idx, 1);
    this.save();
    this.onBroadcast();
    return { deleted: true };
  }

  // --- Authorization (F4 / F5) ---

  getAuthorizedTierForResponder(responderId, userId) {
    const responder = this.getAccount(responderId);
    const owner = this.getAccount(userId);
    if (!responder || !owner) return null;
    // Complete isolation between Demo and Real accounts
    if (Boolean(responder.isDemo) !== Boolean(owner.isDemo)) return null;

    const responderDigits = (responder.phone || '').replace(/\D/g, '');
    const responderEmail = (responder.email || '').trim().toLowerCase();
    const matches = this.state.contacts.filter(
      (c) =>
        c.userId === userId &&
        (c.responderId === responderId ||
          (responderDigits && (c.phone || '').replace(/\D/g, '') === responderDigits) ||
          (responderEmail && (c.email || '').trim().toLowerCase() === responderEmail))
    );
    if (!matches.length) return null;
    if (matches.some((m) => m.tier === 'PRIMARY')) return 'PRIMARY';
    return 'SECONDARY';
  }

  isViewerAuthorizedForAlert(viewerId, alert) {
    if (!viewerId || !alert) return false;
    if (alert.userId === viewerId) return true;
    // Countdown alerts (and alerts cancelled before activation) are never visible to responders
    if (alert.status === 'countdown' || !alert.activatedAt) return false;

    const viewer = this.getAccount(viewerId);
    const owner = this.getAccount(alert.userId);
    if (!viewer || !owner) return false;
    if (Boolean(viewer.isDemo) !== Boolean(owner.isDemo)) return false;

    if (viewer.role === 'ambulance') {
      // Ambulance dispatcher only sees active accident incidents (and loses access once resolved/cancelled)
      return Boolean(alert.possibleAccident && !alert.isTest && isAlertOpen(alert));
    }

    const tier = this.getAuthorizedTierForResponder(viewerId, alert.userId);
    if (!tier) return false;

    // Before escalation, only PRIMARY contacts are authorized
    if (tier === 'PRIMARY') return true;
    if (tier === 'SECONDARY') {
      return Boolean(
        alert.escalatedAt ||
          alert.acknowledgedBy.includes(viewerId) ||
          alert.enRouteBy.includes(viewerId)
      );
    }
    return false;
  }

  // --- Alerts & Escalation (F1, F2, F3, F4, F5, E1, 5B) ---

  getEffectiveEscalationSeconds() {
    return this.state.config.demoMode
      ? this.state.config.demoEscalationWindowSeconds
      : this.state.config.escalationWindowSeconds;
  }

  createAlert(userId, payload = {}) {
    const user = this.getAccount(userId);
    if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });

    const now = this.now();
    const clientAlertId = payload.clientAlertId ? String(payload.clientAlertId) : null;

    // Idempotency for offline replay & double-tap protection
    if (clientAlertId) {
      const existingByClientId = this.state.alerts.find(
        (a) => a.userId === userId && a.clientAlertId === clientAlertId
      );
      if (existingByClientId) {
        return { alert: existingByClientId, deduplicated: true };
      }
    }

    const isTest = Boolean(payload.isTest);
    // Double-tap guard: if user already has an open non-test alert (and this isn't a test), return it
    if (!isTest) {
      const openAlert = this.state.alerts.find(
        (a) => a.userId === userId && !a.isTest && isAlertOpen(a)
      );
      if (openAlert) {
        return { alert: openAlert, deduplicated: true };
      }
    }

    const initialStatus = payload.status === 'countdown' ? 'countdown' : 'active';
    const validLoc = isValidCoord(payload.location)
      ? {
          lat: payload.location.lat,
          lng: payload.location.lng,
          accuracy: payload.location.accuracy ?? null,
          timestamp: payload.location.timestamp || now,
          source: payload.location.source || 'gps',
        }
      : user.lastKnownLocation
        ? { ...user.lastKnownLocation }
        : null;

    if (validLoc) {
      user.lastKnownLocation = { ...validLoc };
    }

    const contacts = this.getContacts(userId);
    const countdownDeadlineAt =
      initialStatus === 'countdown'
        ? Number.isFinite(Number(payload.countdownDeadlineAt))
          ? Number(payload.countdownDeadlineAt)
          : Number.isFinite(Number(payload.countdownSeconds))
            ? now + Number(payload.countdownSeconds) * 1000
            : null
        : null;

    const alert = {
      id: `sos-${crypto.randomUUID().slice(0, 8)}`,
      clientAlertId,
      userId,
      userName: user.name,
      status: initialStatus,
      createdAt: now,
      updatedAt: now,
      countdownDeadlineAt,
      activatedAt: initialStatus === 'active' ? now : null,
      acknowledgedAt: null,
      resolvedAt: null,
      cancelledAt: null,
      escalatedAt: null,
      escalatedTo: [],
      escalationWindowSeconds: this.getEffectiveEscalationSeconds(),
      escalationDeadlineAt:
        initialStatus === 'active' && !isTest
          ? now + this.getEffectiveEscalationSeconds() * 1000
          : null,
      sharingActive: initialStatus === 'active',
      acknowledgedBy: [],
      enRouteBy: [],
      location: validLoc,
      trail: Array.isArray(payload.trail) && payload.trail.length
        ? payload.trail
        : validLoc
          ? [validLoc]
          : [],
      battery: payload.battery || { level: null, source: 'unavailable' },
      weather: payload.weather || null,
      isTest,
      isSilent: Boolean(payload.isSilent),
      possibleAccident: Boolean(payload.possibleAccident),
      reason: payload.reason ? String(payload.reason) : null,
      simulatedDispatch: [],
      underDuress: false,
      duressTriggeredAt: null,
      source: payload.source || 'sos_button',
      noContactsWarning: contacts.length === 0,
      incidentId: null,
      offlineSynced: Boolean(payload.offlineSynced),
      events: [
        {
          type: initialStatus === 'countdown' ? 'countdown_started' : 'sos_activated',
          label: initialStatus === 'countdown' ? 'Pending countdown started' : 'SOS activated',
          timestamp: now,
          actor: user.name,
        },
      ],
    };

    this.state.alerts.unshift(alert);

    if (initialStatus === 'active') {
      this.onAlertActivated(alert);
    } else if (initialStatus === 'countdown' && countdownDeadlineAt) {
      this.scheduleCountdownActivation(alert);
    }

    this.save();
    this.onBroadcast();
    return { alert, deduplicated: false };
  }

  onAlertActivated(alert) {
    const now = this.now();
    if (!alert.isTest && !alert.escalationDeadlineAt && !alert.escalatedAt) {
      alert.escalationDeadlineAt =
        (alert.activatedAt || now) +
        (alert.escalationWindowSeconds || this.getEffectiveEscalationSeconds()) * 1000;
    }
    if (!alert.isTest) {
      alert.simulatedDispatch = [
        {
          service: 'Ambulance (108)',
          status: 'SIMULATED DISPATCH',
          location: alert.location,
          timestamp: now,
        },
        {
          service: 'Emergency (112)',
          status: 'SIMULATED DISPATCH',
          location: alert.location,
          timestamp: now,
        },
      ];
    }

    this.addHistory({
      type: alert.isTest
        ? 'test_sos'
        : alert.possibleAccident
          ? 'accident_sos_triggered'
          : alert.offlineSynced
            ? 'offline_sos_synced'
            : 'sos_triggered',
      userId: alert.userId,
      alertId: alert.id,
      summary: alert.isTest
        ? `${alert.userName} started a TEST SOS`
        : alert.possibleAccident
          ? `${alert.userName}: ${alert.reason || 'Possible accident, user not responding'} (Simulated 108/112 logged)`
          : alert.isSilent
            ? `${alert.userName} triggered Silent SOS`
            : `${alert.userName} triggered SOS (Simulated 108/112 dispatch logged)`,
      location: alert.location,
    });

    if (!alert.isTest) {
      this.assignToIncident(alert);
      this.scheduleEscalation(alert);
    }
  }

  scheduleCountdownActivation(alert) {
    this.clearCountdownTimer(alert.id);
    if (alert.status !== 'countdown' || !alert.countdownDeadlineAt) return;
    const ms = Math.max(10, alert.countdownDeadlineAt - this.now());
    const t = setTimeout(() => {
      this.countdownTimers.delete(alert.id);
      const target = this.state.alerts.find((a) => a.id === alert.id);
      if (!target || target.status !== 'countdown') return;
      transitionAlert(target, 'active', { now: this.now() });
      this.onAlertActivated(target);
      this.save();
      this.onBroadcast();
    }, ms);
    if (t.unref) t.unref();
    this.countdownTimers.set(alert.id, t);
  }

  clearCountdownTimer(alertId) {
    const t = this.countdownTimers.get(alertId);
    if (t) {
      clearTimeout(t);
      this.countdownTimers.delete(alertId);
    }
  }

  activateCountdownAlert(userId, alertId) {
    const alert = this.state.alerts.find((a) => a.id === alertId && a.userId === userId);
    if (!alert) throw Object.assign(new Error('Alert not found'), { statusCode: 404 });
    if (alert.status === 'active') return alert;
    this.clearCountdownTimer(alert.id);
    transitionAlert(alert, 'active', { now: this.now() });
    if (!Array.isArray(alert.events)) alert.events = [];
    alert.events.push({
      type: 'sos_activated',
      label: 'SOS activated',
      timestamp: this.now(),
      actor: alert.userName,
    });
    this.onAlertActivated(alert);
    this.save();
    this.onBroadcast();
    return alert;
  }

  cancelAlert(userId, alertId) {
    const alert = this.state.alerts.find((a) => a.id === alertId && a.userId === userId);
    if (!alert) throw Object.assign(new Error('Alert not found'), { statusCode: 404 });
    const wasCountdown = alert.status === 'countdown';
    this.clearCountdownTimer(alert.id);
    transitionAlert(alert, 'cancelled', { now: this.now() });
    this.clearEscalationTimer(alert.id);
    this.syncIncidentStatus(alert.incidentId);
    if (!wasCountdown) {
      this.addHistory({
        type: 'sos_cancelled',
        userId: alert.userId,
        alertId: alert.id,
        summary: `${alert.userName} cancelled SOS`,
        location: alert.location,
      });
    }
    this.save();
    this.onBroadcast();
    return alert;
  }

  updateAlertTelemetry(userId, alertId, payload = {}) {
    const alert = this.state.alerts.find((a) => a.id === alertId && a.userId === userId);
    if (!alert) throw Object.assign(new Error('Alert not found'), { statusCode: 404 });
    if (!isAlertOpen(alert) || !alert.sharingActive) {
      throw Object.assign(new Error('Location sharing is stopped for this alert'), { statusCode: 400 });
    }

    const now = this.now();
    // Never overwrite valid last-known coordinates with null or invalid data
    if (isValidCoord(payload.location)) {
      const nextLoc = {
        lat: payload.location.lat,
        lng: payload.location.lng,
        accuracy: payload.location.accuracy ?? null,
        timestamp: payload.location.timestamp || now,
        source: payload.location.source || 'gps',
      };
      alert.location = nextLoc;
      alert.trail.push(nextLoc);
      if (alert.trail.length > 100) alert.trail.shift();

      const user = this.getAccount(userId);
      if (user) user.lastKnownLocation = { ...nextLoc };
    }

    if (payload.battery && typeof payload.battery === 'object') {
      alert.battery = {
        level:
          typeof payload.battery.level === 'number'
            ? Math.max(0, Math.min(100, Math.round(payload.battery.level)))
            : alert.battery?.level ?? null,
        charging: Boolean(payload.battery.charging),
        source: payload.battery.source || alert.battery?.source || 'unavailable',
      };
    }

    if (payload.weather && typeof payload.weather === 'object' && Number.isFinite(payload.weather.temperatureC)) {
      alert.weather = {
        temperatureC: payload.weather.temperatureC,
        condition: String(payload.weather.condition || 'Clear/Variable'),
        fetchedAt: payload.weather.fetchedAt || now,
      };
    }

    alert.updatedAt = now;
    this.save();
    this.onBroadcast();
    return alert;
  }

  stopSharing(userId, alertId) {
    const alert = this.state.alerts.find((a) => a.id === alertId && a.userId === userId);
    if (!alert) throw Object.assign(new Error('Alert not found'), { statusCode: 404 });
    alert.sharingActive = false;
    alert.updatedAt = this.now();
    if (!Array.isArray(alert.events)) alert.events = [];
    alert.events.push({
      type: 'sharing_stopped',
      label: 'Live location sharing stopped',
      timestamp: this.now(),
      actor: alert.userName,
    });
    this.addHistory({
      type: 'sharing_stopped',
      userId,
      alertId: alert.id,
      summary: `${alert.userName} stopped live location sharing`,
      location: null,
    });
    this.save();
    this.onBroadcast();
    return alert;
  }

  resolveAlert(actorId, alertId, options = {}) {
    const alert = this.state.alerts.find((a) => a.id === alertId);
    if (!alert) throw Object.assign(new Error('Alert not found'), { statusCode: 404 });

    const isOwner = alert.userId === actorId;
    const isAuthResponder = this.isViewerAuthorizedForAlert(actorId, alert);
    if (!isOwner && !isAuthResponder) {
      throw Object.assign(new Error('Forbidden'), { statusCode: 403 });
    }

    // PIN & Duress PIN check when owner marks "I am safe"
    if (isOwner && !alert.isTest && alert.status !== 'countdown') {
      const owner = this.getAccount(alert.userId);
      const pin = options.pin !== undefined ? String(options.pin) : '';
      if (owner?.duressPin && pin === owner.duressPin && owner.duressPin !== owner.pin) {
        alert.underDuress = true;
        alert.duressTriggeredAt = this.now();
        alert.sharingActive = true;
        alert.updatedAt = this.now();
        if (!Array.isArray(alert.events)) alert.events = [];
        alert.events.push({
          type: 'duress_pin',
          label: 'Duress PIN entered (alert kept live)',
          timestamp: this.now(),
          actor: owner.name,
        });
        this.addHistory({
          type: 'duress_pin',
          userId: alert.userId,
          alertId: alert.id,
          summary: `DURESS PIN entered for ${alert.userName} — alert remains live`,
          location: alert.location,
        });
        this.save();
        this.onBroadcast();
        return { alert, uiStopped: true, underDuress: true };
      }
      if (owner?.pin && pin !== owner.pin) {
        throw Object.assign(new Error('Incorrect safety PIN'), { statusCode: 403 });
      }
    }

    transitionAlert(alert, 'resolved', { now: this.now(), responderId: actorId });
    this.clearEscalationTimer(alert.id);
    this.syncIncidentStatus(alert.incidentId);

    const actor = this.getAccount(actorId);
    if (!Array.isArray(alert.events)) alert.events = [];
    alert.events.push({
      type: 'resolved',
      label: isOwner ? 'User marked safe (resolved)' : `Resolved by ${actor?.name || actorId}`,
      timestamp: this.now(),
      actor: actor?.name || actorId,
    });
    this.addHistory({
      type: 'sos_resolved',
      userId: alert.userId,
      alertId: alert.id,
      summary: isOwner
        ? `${alert.userName} marked safe (resolved)`
        : `Alert for ${alert.userName} resolved by ${actor?.name || actorId}`,
      location: alert.location,
    });

    this.save();
    this.onBroadcast();
    return { alert, uiStopped: false, underDuress: false };
  }

  responderAction(responderId, alertId, action, responderLocation = null) {
    const alert = this.state.alerts.find((a) => a.id === alertId);
    if (!alert) throw Object.assign(new Error('Alert not found'), { statusCode: 404 });
    if (!this.isViewerAuthorizedForAlert(responderId, alert)) {
      throw Object.assign(new Error('Forbidden: not authorized for this alert'), { statusCode: 403 });
    }

    const responder = this.getAccount(responderId);
    if (isValidCoord(responderLocation) && responder) {
      responder.responderLocation = {
        lat: responderLocation.lat,
        lng: responderLocation.lng,
        accuracy: responderLocation.accuracy ?? 20,
        timestamp: this.now(),
        source: responderLocation.source || 'gps',
      };
    }

    const targetState =
      action === 'acknowledge'
        ? 'acknowledged'
        : action === 'en_route'
          ? 'en_route'
          : action === 'resolve'
            ? 'resolved'
            : null;

    if (!targetState) {
      throw Object.assign(new Error(`Invalid responder action: ${action}`), { statusCode: 400 });
    }

    transitionAlert(alert, targetState, { now: this.now(), responderId });
    this.clearEscalationTimer(alert.id);
    if (!Array.isArray(alert.events)) alert.events = [];
    alert.events.push({
      type: `responder_${action}`,
      label: `${responder?.name || responderId} marked ${action.replace('_', ' ')}`,
      timestamp: this.now(),
      actor: responder?.name || responderId,
    });

    if (targetState === 'resolved') {
      this.syncIncidentStatus(alert.incidentId);
    }

    this.addHistory({
      type: `responder_${action}`,
      userId: alert.userId,
      alertId: alert.id,
      responderId,
      summary: `${responder?.name || responderId} marked ${action.replace('_', ' ')} for ${alert.userName}`,
      location: alert.location,
    });

    this.save();
    this.onBroadcast();
    return alert;
  }

  // --- Escalation Timers (F4) ---

  scheduleEscalation(alert) {
    this.clearEscalationTimer(alert.id);
    if (alert.isTest || alert.status !== 'active' || alert.escalatedAt) return;

    const totalMs = (alert.escalationWindowSeconds || this.getEffectiveEscalationSeconds()) * 1000;
    if (!alert.escalationDeadlineAt) {
      alert.escalationDeadlineAt = (alert.activatedAt || alert.createdAt) + totalMs;
    }
    const remainingMs = Math.max(10, alert.escalationDeadlineAt - this.now());

    const timer = setTimeout(() => {
      this.escalationTimers.delete(alert.id);
      this.triggerEscalation(alert.id);
    }, remainingMs);
    if (timer.unref) timer.unref();
    this.escalationTimers.set(alert.id, timer);
  }

  clearEscalationTimer(alertId) {
    const t = this.escalationTimers.get(alertId);
    if (t) {
      clearTimeout(t);
      this.escalationTimers.delete(alertId);
    }
  }

  triggerEscalation(alertId) {
    const alert = this.state.alerts.find((a) => a.id === alertId);
    if (!alert) return null;
    if (alert.isTest || alert.status !== 'active' || alert.escalatedAt) {
      return null;
    }

    const secondary = this.getContacts(alert.userId).filter((c) => c.tier === 'SECONDARY');
    alert.escalatedAt = this.now();
    alert.escalationDeadlineAt = null;
    alert.escalatedTo = secondary.map((c) => ({ id: c.id, name: c.name, responderId: c.responderId }));
    alert.updatedAt = this.now();
    if (!Array.isArray(alert.events)) alert.events = [];
    alert.events.push({
      type: 'escalated',
      label: `Escalated to ${secondary.length} secondary contact(s)`,
      timestamp: this.now(),
      actor: 'Server',
    });

    this.addHistory({
      type: 'escalated',
      userId: alert.userId,
      alertId: alert.id,
      summary: `Unanswered SOS for ${alert.userName} escalated to ${secondary.length} secondary contact(s)`,
      location: alert.location,
    });

    this.save();
    this.onBroadcast();
    return alert;
  }

  // --- Incident Grouping (F5) ---

  assignToIncident(alert) {
    if (alert.isTest || !isValidCoord(alert.location)) return null;
    const owner = this.getAccount(alert.userId);
    const ownerIsDemo = Boolean(owner?.isDemo);
    const radius = this.state.config.incidentRadiusMeters;
    const windowMs = this.state.config.incidentWindowSeconds * 1000;
    const alertTime = alert.activatedAt || alert.createdAt;

    for (const inc of this.state.incidents) {
      if (inc.status !== 'open') continue;
      const members = inc.alertIds
        .map((id) => this.state.alerts.find((a) => a.id === id))
        .filter((a) => {
          if (!a || !isAlertOpen(a) || !isValidCoord(a.location)) return false;
          const mOwner = this.getAccount(a.userId);
          return Boolean(mOwner?.isDemo) === ownerIsDemo;
        });

      const matches = members.some((m) => {
        const dist = haversineMeters(
          alert.location.lat,
          alert.location.lng,
          m.location.lat,
          m.location.lng
        );
        const dt = Math.abs(alertTime - (m.activatedAt || m.createdAt));
        return dist <= radius && dt <= windowMs;
      });

      if (matches) {
        if (!inc.alertIds.includes(alert.id)) inc.alertIds.push(alert.id);
        inc.updatedAt = this.now();
        alert.incidentId = inc.id;
        return inc;
      }
    }

    const inc = {
      id: `inc-${crypto.randomUUID().slice(0, 8)}`,
      status: 'open',
      createdAt: this.now(),
      updatedAt: this.now(),
      alertIds: [alert.id],
    };
    this.state.incidents.unshift(inc);
    alert.incidentId = inc.id;
    return inc;
  }

  syncIncidentStatus(incidentId) {
    if (!incidentId) return;
    const inc = this.state.incidents.find((i) => i.id === incidentId);
    if (!inc) return;
    const anyOpen = inc.alertIds.some((id) => {
      const a = this.state.alerts.find((x) => x.id === id);
      return a && isAlertOpen(a);
    });
    inc.status = anyOpen ? 'open' : 'resolved';
    inc.updatedAt = this.now();
  }

  // --- Safe Journey & Follow Me (E2, 5B.4, 5B.5) ---

  createJourney(userId, payload = {}) {
    const user = this.getAccount(userId);
    if (!user) throw Object.assign(new Error('User not found'), { statusCode: 404 });

    const isFollowMe = Boolean(payload.isFollowMe);
    if (!isFollowMe && !payload.optIn) {
      throw Object.assign(new Error('Explicit monitoring opt-in is required'), { statusCode: 400 });
    }
    const destination = String(payload.destination || '').trim();
    if (!destination) {
      throw Object.assign(new Error('Destination is required'), { statusCode: 400 });
    }
    const durationSeconds = Number(payload.durationSeconds);
    if (!Number.isFinite(durationSeconds) || durationSeconds < 5) {
      throw Object.assign(new Error('Duration must be at least 5 seconds'), { statusCode: 400 });
    }

    const now = this.now();
    const graceSeconds = Number.isFinite(Number(payload.graceSeconds))
      ? Number(payload.graceSeconds)
      : this.state.config.journeyGraceSeconds;

    const journey = {
      id: `jrn-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      userName: user.name,
      destination,
      destinationCoords: isValidCoord(payload.destinationCoords) ? payload.destinationCoords : null,
      note: String(payload.note || '').trim(),
      contactId: payload.contactId || null,
      shareMode: payload.shareMode === 'location_battery_route' ? 'location_battery_route' : 'location_battery',
      isFollowMe,
      optIn: Boolean(payload.optIn),
      status: 'active',
      createdAt: now,
      deadlineAt: now + durationSeconds * 1000,
      graceSeconds,
      graceDeadlineAt: null,
      lastHeartbeatAt: now,
      lostContact: false,
      lastLocation: user.lastKnownLocation ? { ...user.lastKnownLocation } : null,
      arrivedAt: null,
      cancelledAt: null,
      escalatedAt: null,
      triggeredAlertId: null,
      route: user.lastKnownLocation ? [user.lastKnownLocation] : [],
    };

    this.state.journeys.unshift(journey);
    this.addHistory({
      type: isFollowMe ? 'follow_me_started' : 'journey_started',
      userId,
      journeyId: journey.id,
      summary: `${user.name} started ${isFollowMe ? 'Follow Me' : 'Safe Journey'} to ${destination}`,
      location: user.lastKnownLocation,
    });

    this.scheduleJourneyTimer(journey);
    this.scheduleJourneyLostTimer(journey);
    this.save();
    this.onBroadcast();
    return journey;
  }

  extendJourney(userId, journeyId, extraSeconds = 600) {
    const journey = this.state.journeys.find((j) => j.id === journeyId && j.userId === userId);
    if (!journey) throw Object.assign(new Error('Journey not found'), { statusCode: 404 });
    if (journey.status !== 'active' && journey.status !== 'grace') {
      throw Object.assign(new Error('Journey is no longer active'), { statusCode: 400 });
    }
    const base = Math.max(this.now(), journey.deadlineAt);
    journey.deadlineAt = base + extraSeconds * 1000;
    journey.status = 'active';
    journey.graceDeadlineAt = null;
    this.scheduleJourneyTimer(journey);
    this.scheduleJourneyLostTimer(journey);
    this.save();
    this.onBroadcast();
    return journey;
  }

  updateJourneyLocation(userId, journeyId, location) {
    const journey = this.state.journeys.find((j) => j.id === journeyId && j.userId === userId);
    if (!journey || (journey.status !== 'active' && journey.status !== 'grace')) return null;
    if (isValidCoord(location)) {
      const point = {
        lat: location.lat,
        lng: location.lng,
        accuracy: location.accuracy ?? null,
        timestamp: location.timestamp || this.now(),
        source: location.source || 'gps',
      };
      journey.route.push(point);
      if (journey.route.length > 100) journey.route.shift();
      journey.lastHeartbeatAt = this.now();
      journey.lostContact = false;
      journey.lastLocation = { ...point };
      this.scheduleJourneyLostTimer(journey);
      const user = this.getAccount(userId);
      if (user) user.lastKnownLocation = { ...point };
      this.save();
      this.onBroadcast();
    }
    return journey;
  }

  confirmJourneyArrival(userId, journeyId) {
    const journey = this.state.journeys.find((j) => j.id === journeyId && j.userId === userId);
    if (!journey) throw Object.assign(new Error('Journey not found'), { statusCode: 404 });
    if (journey.status === 'arrived' || journey.status === 'cancelled' || journey.status === 'escalated') {
      return journey;
    }
    journey.status = 'arrived';
    journey.arrivedAt = this.now();
    journey.lostContact = false;
    this.clearJourneyTimer(journey.id);
    this.clearJourneyLostTimer(journey.id);
    this.addHistory({
      type: 'journey_arrived',
      userId,
      journeyId: journey.id,
      summary: `${journey.userName} confirmed safe arrival at ${journey.destination}`,
      location: this.getAccount(userId)?.lastKnownLocation || null,
    });
    this.save();
    this.onBroadcast();
    return journey;
  }

  cancelJourney(userId, journeyId) {
    const journey = this.state.journeys.find((j) => j.id === journeyId && j.userId === userId);
    if (!journey) throw Object.assign(new Error('Journey not found'), { statusCode: 404 });
    if (journey.status === 'arrived' || journey.status === 'cancelled' || journey.status === 'escalated') {
      return journey;
    }
    journey.status = 'cancelled';
    journey.cancelledAt = this.now();
    journey.lostContact = false;
    this.clearJourneyTimer(journey.id);
    this.clearJourneyLostTimer(journey.id);
    this.addHistory({
      type: 'journey_cancelled',
      userId,
      journeyId: journey.id,
      summary: `${journey.userName} cancelled journey to ${journey.destination}`,
      location: null,
    });
    this.save();
    this.onBroadcast();
    return journey;
  }

  scheduleJourneyTimer(journey) {
    this.clearJourneyTimer(journey.id);
    const now = this.now();
    if (journey.status === 'active') {
      const ms = Math.max(10, journey.deadlineAt - now);
      const t = setTimeout(() => {
        this.journeyTimers.delete(journey.id);
        this.onJourneyDeadline(journey.id);
      }, ms);
      if (t.unref) t.unref();
      this.journeyTimers.set(journey.id, t);
    } else if (journey.status === 'grace' && journey.graceDeadlineAt) {
      const ms = Math.max(10, journey.graceDeadlineAt - now);
      const t = setTimeout(() => {
        this.journeyTimers.delete(journey.id);
        this.onJourneyGraceExpired(journey.id);
      }, ms);
      if (t.unref) t.unref();
      this.journeyTimers.set(journey.id, t);
    }
  }

  clearJourneyTimer(journeyId) {
    const t = this.journeyTimers.get(journeyId);
    if (t) {
      clearTimeout(t);
      this.journeyTimers.delete(journeyId);
    }
  }

  scheduleJourneyLostTimer(journey) {
    this.clearJourneyLostTimer(journey.id);
    if (journey.status !== 'active' && journey.status !== 'grace') return;
    const timeoutSec = this.state.config.journeyLostContactSeconds || 20;
    const t = setTimeout(() => {
      this.journeyLostTimers.delete(journey.id);
      const j = this.state.journeys.find((x) => x.id === journey.id);
      if (!j || (j.status !== 'active' && j.status !== 'grace')) return;
      j.lostContact = true;
      this.save();
      this.onBroadcast();
    }, timeoutSec * 1000);
    if (t.unref) t.unref();
    this.journeyLostTimers.set(journey.id, t);
  }

  clearJourneyLostTimer(journeyId) {
    const t = this.journeyLostTimers.get(journeyId);
    if (t) {
      clearTimeout(t);
      this.journeyLostTimers.delete(journeyId);
    }
  }

  onJourneyDeadline(journeyId) {
    const journey = this.state.journeys.find((j) => j.id === journeyId);
    if (!journey || journey.status !== 'active') return;

    if (journey.isFollowMe) {
      journey.status = 'arrived';
      journey.arrivedAt = this.now();
      this.save();
      this.onBroadcast();
      return;
    }

    const now = this.now();
    journey.status = 'grace';
    journey.graceDeadlineAt = now + (journey.graceSeconds || 30) * 1000;
    this.scheduleJourneyTimer(journey);
    this.scheduleJourneyLostTimer(journey);
    this.save();
    this.onBroadcast();
  }

  onJourneyGraceExpired(journeyId) {
    const journey = this.state.journeys.find((j) => j.id === journeyId);
    if (!journey || journey.status !== 'grace' || journey.triggeredAlertId) return;

    journey.status = 'escalated';
    journey.escalatedAt = this.now();

    const user = this.getAccount(journey.userId);
    const trail =
      journey.shareMode === 'location_battery_route'
        ? journey.route
        : user?.lastKnownLocation
          ? [user.lastKnownLocation]
          : [];

    const { alert } = this.createAlert(journey.userId, {
      clientAlertId: `journey-sos-${journey.id}`,
      location: user?.lastKnownLocation || null,
      trail,
      source: 'missed_journey',
    });
    journey.triggeredAlertId = alert.id;
    this.save();
    this.onBroadcast();
  }

  rearmTimers() {
    for (const alert of this.state.alerts) {
      if (alert.status === 'countdown' && alert.countdownDeadlineAt) {
        this.scheduleCountdownActivation(alert);
      } else if (alert.status === 'active' && !alert.isTest && !alert.escalatedAt) {
        this.scheduleEscalation(alert);
      }
    }
    for (const journey of this.state.journeys) {
      if (journey.status === 'active' || journey.status === 'grace') {
        this.scheduleJourneyTimer(journey);
        this.scheduleJourneyLostTimer(journey);
      }
    }
  }

  // --- Projections (strictly filtered per viewer) ---

  projectAlertForViewer(alert, viewerId) {
    if (!this.isViewerAuthorizedForAlert(viewerId, alert)) return null;

    const isOwner = alert.userId === viewerId;
    const viewer = this.getAccount(viewerId);
    const isAmbulance = viewer?.role === 'ambulance';
    const owner = this.getAccount(alert.userId);
    const allowLiveLoc = isOwner || (alert.sharingActive && isAlertOpen(alert));

    // Part 2.1: Record "Who saw my location" access log when an authorized responder views live location
    if (!isOwner && allowLiveLoc && isValidCoord(alert.location)) {
      if (!Array.isArray(alert.locationAccessLog)) alert.locationAccessLog = [];
      const now = this.now();
      const lastForViewer = [...alert.locationAccessLog]
        .reverse()
        .find((entry) => entry.responderId === viewerId);
      if (!lastForViewer || now - lastForViewer.timestamp >= 10000) {
        alert.locationAccessLog.push({
          responderId: viewerId,
          responderName: viewer?.name || viewerId,
          timestamp: now,
        });
        if (alert.locationAccessLog.length > 50) {
          alert.locationAccessLog.shift();
        }
      }
    }

    // Compute responder status, distance, and ETA estimate for authorized responders
    const contacts = this.getContacts(alert.userId);
    const responderStatuses = contacts
      .filter((c) => c.responderId)
      .map((c) => {
        const resp = this.getAccount(c.responderId);
        const acked = alert.acknowledgedBy.includes(c.responderId);
        const enRoute = alert.enRouteBy.includes(c.responderId);
        let distanceMeters = null;
        let etaSeconds = null;
        if (allowLiveLoc && isValidCoord(alert.location) && isValidCoord(resp?.responderLocation)) {
          distanceMeters = Math.round(
            haversineMeters(
              alert.location.lat,
              alert.location.lng,
              resp.responderLocation.lat,
              resp.responderLocation.lng
            )
          );
          etaSeconds = estimateEtaSeconds(distanceMeters);
        }
        return {
          responderId: c.responderId,
          name: resp?.name || c.name,
          tier: c.tier,
          status: enRoute ? 'en_route' : acked ? 'acknowledged' : 'notified',
          distanceMeters,
          etaSeconds,
          etaLabel: etaSeconds ? 'estimate' : null,
          responderLocation: resp?.responderLocation || null,
        };
      });

    // Include Ambulance 108 dispatcher status for active accident alerts
    if (alert.possibleAccident && !alert.isTest) {
      const amb = this.getAccount('ambulance');
      if (amb) {
        const acked = alert.acknowledgedBy.includes(amb.id);
        const enRoute = alert.enRouteBy.includes(amb.id);
        let distanceMeters = null;
        let etaSeconds = null;
        if (allowLiveLoc && isValidCoord(alert.location) && isValidCoord(amb.responderLocation)) {
          distanceMeters = Math.round(
            haversineMeters(
              alert.location.lat,
              alert.location.lng,
              amb.responderLocation.lat,
              amb.responderLocation.lng
            )
          );
          etaSeconds = estimateEtaSeconds(distanceMeters);
        }
        responderStatuses.push({
          responderId: amb.id,
          name: amb.name,
          tier: 'AMBULANCE 108',
          status: enRoute ? 'en_route' : acked ? 'acknowledged' : 'notified',
          distanceMeters,
          etaSeconds,
          etaLabel: etaSeconds ? 'estimate' : null,
          responderLocation: amb.responderLocation || null,
        });
      }
    }

    return {
      ...alert,
      location: allowLiveLoc ? alert.location : null,
      trail: allowLiveLoc ? alert.trail : [],
      battery: allowLiveLoc ? alert.battery : { level: null, source: 'revoked' },
      weather: allowLiveLoc ? alert.weather || null : null,
      medicalInfo:
        (isAmbulance || isOwner) && allowLiveLoc
          ? {
              bloodGroup: owner?.bloodGroup || null,
              medicalNotes: owner?.medicalNotes || null,
            }
          : null,
      locationAccessLog: isOwner ? alert.locationAccessLog || [] : undefined,
      responderStatuses,
    };
  }

  getSnapshotForViewer(viewerId) {
    const account = this.getAccount(viewerId);
    if (!account) return null;

    const visibleAlerts = this.state.alerts
      .map((a) => this.projectAlertForViewer(a, viewerId))
      .filter(Boolean);

    // Build incidents strictly from visible alerts so nothing leaks
    const visibleAlertMap = new Map(visibleAlerts.map((a) => [a.id, a]));
    const visibleIncidents = this.state.incidents
      .map((inc) => {
        const memberAlerts = inc.alertIds.map((id) => visibleAlertMap.get(id)).filter(Boolean);
        if (!memberAlerts.length) return null;
        const locMembers = memberAlerts.filter((a) => isValidCoord(a.location));
        let representativePoint = null;
        if (locMembers.length) {
          const sumLat = locMembers.reduce((s, a) => s + a.location.lat, 0);
          const sumLng = locMembers.reduce((s, a) => s + a.location.lng, 0);
          representativePoint = {
            lat: sumLat / locMembers.length,
            lng: sumLng / locMembers.length,
          };
        }
        return {
          id: inc.id,
          status: memberAlerts.some(isAlertOpen) ? 'open' : 'resolved',
          createdAt: inc.createdAt,
          updatedAt: inc.updatedAt,
          memberCount: memberAlerts.length,
          alertIds: memberAlerts.map((a) => a.id),
          representativePoint,
        };
      })
      .filter(Boolean);

    const contacts = account.role === 'user' ? this.getContacts(viewerId) : [];
    const journeys =
      account.role === 'user'
        ? this.state.journeys.filter((j) => j.userId === viewerId)
        : this.state.journeys.filter(
            (j) =>
              (j.status === 'active' || j.status === 'grace') &&
              this.getAuthorizedTierForResponder(viewerId, j.userId) !== null
          );

    const history = this.state.history.filter(
      (h) => h.userId === viewerId || h.responderId === viewerId
    );

    return {
      account: this.sanitizeAccount(account),
      config: { ...this.state.config },
      contacts,
      alerts: visibleAlerts,
      incidents: visibleIncidents,
      journeys,
      history,
      serverTime: this.now(),
    };
  }

  // --- Demo Controls ---

  updateConfig(patch) {
    if (typeof patch.demoMode === 'boolean') this.state.config.demoMode = patch.demoMode;
    if (Number.isFinite(Number(patch.escalationWindowSeconds))) {
      this.state.config.escalationWindowSeconds = Math.max(5, Number(patch.escalationWindowSeconds));
    }
    if (Number.isFinite(Number(patch.demoEscalationWindowSeconds))) {
      this.state.config.demoEscalationWindowSeconds = Math.max(3, Number(patch.demoEscalationWindowSeconds));
    }
    if (Number.isFinite(Number(patch.incidentRadiusMeters))) {
      this.state.config.incidentRadiusMeters = Math.max(10, Number(patch.incidentRadiusMeters));
    }
    if (Number.isFinite(Number(patch.incidentWindowSeconds))) {
      this.state.config.incidentWindowSeconds = Math.max(10, Number(patch.incidentWindowSeconds));
    }
    this.save();
    this.onBroadcast();
    return this.state.config;
  }

  resetDemo() {
    this.destroy();
    this.store.reset();
    this.rearmTimers();
    this.onBroadcast();
    return { reset: true };
  }
}
