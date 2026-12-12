const SESSION_KEY = 'safeguard_session_v1';

export function getStoredSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredSession(session) {
  try {
    if (session) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {}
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
