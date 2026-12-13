import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getStoredSession,
  reauthDemoSession,
  setStoredSession,
} from '../src/lib/api.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('session persistence: sessionStorage takes priority over localStorage, and demo persists across reopen', () => {
  const localStore = createMemoryStorage();
  const tabA = createMemoryStorage();
  const tabB = createMemoryStorage();

  const ashaSession = { token: 'tok-asha', account: { id: 'asha', name: 'Asha Rao', role: 'user', isDemo: true } };
  const meeraSession = { token: 'tok-meera', account: { id: 'meera', name: 'Meera Nair', role: 'responder', isDemo: true } };

  // Tab A signs in as Asha -> saved in both Tab A sessionStorage and shared localStorage
  setStoredSession(ashaSession, { sessionStore: tabA, localStore });
  assert.equal(getStoredSession({ sessionStore: tabA, localStore }).account.id, 'asha');

  // Tab B signs in as Meera -> Tab B keeps Meera while Tab A still has Asha (sessionStorage priority)
  setStoredSession(meeraSession, { sessionStore: tabB, localStore });
  assert.equal(getStoredSession({ sessionStore: tabA, localStore }).account.id, 'asha');
  assert.equal(getStoredSession({ sessionStore: tabB, localStore }).account.id, 'meera');

  // New tab / reopened app has empty sessionStorage -> restores saved demo session from localStorage
  const reopenedTab = createMemoryStorage();
  assert.equal(getStoredSession({ sessionStore: reopenedTab, localStore }).account.id, 'meera');

  // Sign out clears both sessionStorage and localStorage
  setStoredSession(null, { sessionStore: reopenedTab, localStore });
  assert.equal(getStoredSession({ sessionStore: reopenedTab, localStore }), null);
  assert.equal(localStore.getItem('safeguard_session_v1'), null);
});

test('session persistence: real Firebase sessions are not persisted in demo localStorage slot', () => {
  const localStore = createMemoryStorage();
  const sessionStore = createMemoryStorage();
  const realSession = { token: 'tok-fb', account: { id: 'fb-123', name: 'Real User', role: 'user', isDemo: false } };

  setStoredSession(realSession, { sessionStore, localStore });
  assert.equal(getStoredSession({ sessionStore, localStore }).account.id, 'fb-123');
  assert.equal(localStore.getItem('safeguard_session_v1'), null);
});

test('session persistence: reauthDemoSession re-signs-in preset and custom demo accounts when server forgets token', async () => {
  const calls = [];
  const mockApi = async (path, opts) => {
    calls.push({ path, body: opts.body });
    return {
      token: 'new-token',
      account: { id: opts.body.accountId || 'demo-new', name: opts.body.name || 'Asha Rao', role: opts.body.role || 'user', isDemo: true },
    };
  };

  // Preset demo account
  const presetRes = await reauthDemoSession(
    { token: 'stale', account: { id: 'asha', name: 'Asha Rao', role: 'user', isDemo: true } },
    mockApi
  );
  assert.equal(calls[0].path, '/api/auth/signin');
  assert.deepEqual(calls[0].body, { accountId: 'asha' });
  assert.equal(presetRes.token, 'new-token');

  // Custom demo account preserves name, role, and tier
  const customRes = await reauthDemoSession(
    {
      token: 'stale-2',
      demoTier: 'SECONDARY',
      account: { id: 'demo-abc123', name: 'Helper Sam', role: 'responder', isDemo: true },
    },
    mockApi
  );
  assert.equal(calls[1].path, '/api/auth/demo');
  assert.deepEqual(calls[1].body, { name: 'Helper Sam', role: 'responder', tier: 'SECONDARY' });
  assert.equal(customRes.demoTier, 'SECONDARY');
});
