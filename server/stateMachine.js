/**
 * Alert State Machine & Transition Validator.
 * States: countdown, active, acknowledged, en_route, resolved, cancelled
 * Escalation is recorded separately with its timestamp.
 */

export const ALERT_STATES = [
  'countdown',
  'active',
  'acknowledged',
  'en_route',
  'resolved',
  'cancelled',
];

export const VALID_TRANSITIONS = {
  countdown: ['active', 'cancelled'],
  active: ['acknowledged', 'en_route', 'resolved', 'cancelled'],
  acknowledged: ['en_route', 'resolved'],
  en_route: ['resolved'],
  resolved: [],
  cancelled: [],
};

export function canTransition(fromState, toState) {
  const allowed = VALID_TRANSITIONS[fromState];
  if (!allowed) return false;
  return allowed.includes(toState);
}

export function transitionAlert(alert, nextState, meta = {}) {
  if (!ALERT_STATES.includes(nextState)) {
    throw new Error(`Unknown alert state: ${nextState}`);
  }
  if (alert.status === nextState) {
    return alert;
  }
  if (!canTransition(alert.status, nextState)) {
    const err = new Error(`Invalid state transition from ${alert.status} to ${nextState}`);
    err.statusCode = 400;
    throw err;
  }

  const now = meta.now || Date.now();
  alert.status = nextState;
  alert.updatedAt = now;

  if (nextState === 'active' && !alert.activatedAt) {
    alert.activatedAt = now;
    alert.sharingActive = true;
  }
  if (nextState === 'acknowledged') {
    if (!alert.acknowledgedAt) alert.acknowledgedAt = now;
    if (meta.responderId && !alert.acknowledgedBy.includes(meta.responderId)) {
      alert.acknowledgedBy.push(meta.responderId);
    }
  }
  if (nextState === 'en_route') {
    if (!alert.acknowledgedAt) alert.acknowledgedAt = now;
    if (meta.responderId && !alert.acknowledgedBy.includes(meta.responderId)) {
      alert.acknowledgedBy.push(meta.responderId);
    }
    if (meta.responderId && !alert.enRouteBy.includes(meta.responderId)) {
      alert.enRouteBy.push(meta.responderId);
    }
  }
  if (nextState === 'resolved' || nextState === 'cancelled') {
    alert.sharingActive = false;
    if (nextState === 'resolved') alert.resolvedAt = now;
    if (nextState === 'cancelled') alert.cancelledAt = now;
  }

  return alert;
}

export function isAlertOpen(alert) {
  return alert && alert.status !== 'resolved' && alert.status !== 'cancelled';
}
