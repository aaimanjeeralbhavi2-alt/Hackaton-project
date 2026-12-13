const SESSION_KEY = 'safeguard_session_v1';
const FIREBASE_ROLE_KEY = 'safeguard_fb_role_v1';
const PRESET_DEMO_IDS = new Set(['asha', 'ravi', 'meera', 'karan', 'priya', 'ambulance']);

function defaultStores() {
  return {
    sessionStore: typeof sessionStorage !== 'undefined' ? sessionStorage : null,
    localStore: typeof localStorage !== 'undefined' ? localStorage : null,
  };
}

/**
 * Per-tab sessionStorage takes priority so different tabs can stay different demo users;
 * falls back to localStorage so the demo session persists across app close/reopen.
 */
export function getStoredSession(stores = defaultStores()) {
  const { sessionStore, localStore } = stores;
  try {
    const tabRaw = sessionStore?.getItem(SESSION_KEY);
    if (tabRaw) return JSON.parse(tabRaw);
  } catch {}
  try {
    const localRaw = localStore?.getItem(SESSION_KEY);
    if (localRaw) return JSON.parse(localRaw);
  } catch {}
  return null;
}

export function setStoredSession(session, stores = defaultStores()) {
  const { sessionStore, localStore } = stores;
  try {
    if (session) {
      const serialized = JSON.stringify(session);
      sessionStore?.setItem(SESSION_KEY, serialized);
      // Persist demo sessions in localStorage; real accounts use Firebase browserLocalPersistence
      if (session.account?.isDemo !== false) {
        localStore?.setItem(SESSION_KEY, serialized);
      }
    } else {
      sessionStore?.removeItem(SESSION_KEY);
      localStore?.removeItem(SESSION_KEY);
    }
  } catch {}
}

export function getSavedFirebaseRole(localStore = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const r = localStore?.getItem(FIREBASE_ROLE_KEY);
    return r === 'responder' ? 'responder' : 'user';
  } catch {
    return 'user';
  }
}

export function saveFirebaseRole(role, localStore = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    if (role) {
      localStore?.setItem(FIREBASE_ROLE_KEY, role === 'responder' ? 'responder' : 'user');
    } else {
      localStore?.removeItem(FIREBASE_ROLE_KEY);
    }
  } catch {}
}

/**
 * Re-authenticates a saved demo session if the server no longer recognises its token.
 */
export async function reauthDemoSession(expiredSession, requestFn = apiRequest) {
  const account = expiredSession?.account;
  if (!account || account.isDemo === false) return null;

  if (PRESET_DEMO_IDS.has(account.id)) {
    return requestFn('/api/auth/signin', {
      method: 'POST',
      body: { accountId: account.id },
    });
  }

  if (account.name) {
    const data = await requestFn('/api/auth/demo', {
      method: 'POST',
      body: {
        name: account.name,
        role: account.role === 'responder' ? 'responder' : 'user',
        tier: expiredSession.demoTier || account.tier || 'PRIMARY',
      },
    });
    return {
      ...data,
      demoTier: expiredSession.demoTier || account.tier || 'PRIMARY',
    };
  }

  return null;
}

export function getAccountStorageKey(accountId, key) {
  return `safeguard_${accountId || 'anon'}_${key}`;
}

export function getOfflineQueue(accountId) {
  try {
    const raw = localStorage.getItem(getAccountStorageKey(accountId, 'offline_queue'));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(accountId, queue) {
  try {
    localStorage.setItem(getAccountStorageKey(accountId, 'offline_queue'), JSON.stringify(queue));
  } catch {}
}

export function getCachedSnapshot(accountId) {
  try {
    const raw = localStorage.getItem(getAccountStorageKey(accountId, 'last_snapshot'));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveCachedSnapshot(accountId, snapshot) {
  try {
    localStorage.setItem(getAccountStorageKey(accountId, 'last_snapshot'), JSON.stringify(snapshot));
  } catch {}
}

export async function apiRequest(path, options = {}) {
  const { token, method = 'GET', body, simulateOffline = false } = options;
  if (simulateOffline) {
    const err = new Error('Simulated network loss');
    err.isNetworkError = true;
    throw err;
  }

  const headers = { ...(options.headers || {}) };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (networkErr) {
    const err = new Error('Network connection unavailable');
    err.isNetworkError = true;
    err.cause = networkErr;
    throw err;
  }

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}
