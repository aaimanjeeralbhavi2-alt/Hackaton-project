import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  apiRequest,
  getCachedSnapshot,
  getOfflineQueue,
  getSavedFirebaseRole,
  getStoredSession,
  reauthDemoSession,
  saveCachedSnapshot,
  saveFirebaseRole,
  saveOfflineQueue,
  setStoredSession,
} from '../lib/api';
import {
  HUBBALLI_ROUTES,
  haversineMeters,
  readBatteryStatus,
  triggerHaptic,
} from '../lib/telemetry';
import { fetchOpenMeteoWeather, getCachedWeather } from '../lib/weather';
import { firebaseSignOut, getFirebaseAuth, onFirebaseAuthChange } from '../lib/firebase';

export function useSafeguard() {
  const [session, setSession] = useState(() => getStoredSession());
  const [accounts, setAccounts] = useState([]);
  const [snapshot, setSnapshot] = useState(() =>
    session?.account?.id ? getCachedSnapshot(session.account.id) : null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Demo controls & simulated states
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [simulateGpsLoss, setSimulateGpsLoss] = useState(false);
  const [gpsMode, setGpsMode] = useState('simulated'); // 'real' | 'simulated'
  const [gpsPermission, setGpsPermission] = useState('prompt'); // 'prompt' | 'granted' | 'denied'
  const [gpsStatus, setGpsStatus] = useState('idle'); // 'idle' | 'fixing' | 'active' | 'lost' | 'denied'
  const [lastValidLocation, setLastValidLocation] = useState(null);
  const [battery, setBattery] = useState({ level: 82, charging: false, source: 'simulated' });
  const [weather, setWeather] = useState(() => getCachedWeather());

  // Local 5s SOS countdown (nothing sent to server until countdown completes)
  const [countdown, setCountdown] = useState(null); // { secondsLeft, options, clientAlertId }
  const countdownTimerRef = useRef(null);

  // Offline SOS queue (E1)
  const [offlineQueue, setOfflineQueue] = useState(() =>
    session?.account?.id ? getOfflineQueue(session.account.id) : []
  );

  // Duress UI-stopped alert IDs (5B.2): appears stopped to user, stays live on server
  const [duressHiddenIds, setDuressHiddenIds] = useState([]);

  // Simulated route index
  const simIndexRef = useRef(0);
  const wsRef = useRef(null);
  const reconnectAttemptRef = useRef(0);
  const reauthInFlightRef = useRef(false);

  const isOffline = !browserOnline || simulateOffline || (!wsConnected && Boolean(session));

  // Load demo accounts list
  const fetchAccounts = useCallback(async () => {
    try {
      const data = await apiRequest('/api/accounts', { simulateOffline });
      setAccounts(data.accounts || []);
    } catch {
      // Fallback for offline shell
      setAccounts([
        { id: 'asha', name: 'Asha Rao', role: 'user', phone: '+91 90000 10001' },
        { id: 'ravi', name: 'Ravi Kumar', role: 'user', phone: '+91 90000 10002' },
        { id: 'meera', name: 'Meera Nair', role: 'responder', phone: '+91 90000 20001' },
        { id: 'karan', name: 'Karan Desai', role: 'responder', phone: '+91 90000 20002' },
        { id: 'priya', name: 'Priya Joshi', role: 'responder', phone: '+91 90000 20003' },
      ]);
    } finally {
      setLoading(false);
    }
  }, [simulateOffline]);

  useEffect(() => {
    fetchAccounts();
  }, [fetchAccounts]);

  // Browser online/offline listeners
  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Battery polling
  useEffect(() => {
    let mounted = true;
    const updateBat = async () => {
      const b = await readBatteryStatus(true);
      if (mounted) setBattery(b);
    };
    updateBat();
    const id = setInterval(updateBat, 15000);
    return () => {
      mounted = false;
      clearInterval(id);
    };
  }, []);

  // Open-Meteo non-blocking weather fetch (cached with timestamp, never delays alerts)
  useEffect(() => {
    if (!lastValidLocation?.lat || !lastValidLocation?.lng || simulateOffline || !browserOnline) return;
    const cached = getCachedWeather();
    if (cached && Date.now() - cached.fetchedAt < 10 * 60 * 1000) {
      setWeather(cached);
      return;
    }
    let cancelled = false;
    fetchOpenMeteoWeather(lastValidLocation.lat, lastValidLocation.lng).then((reading) => {
      if (!cancelled && reading) setWeather(reading);
    });
    return () => {
      cancelled = true;
    };
  }, [lastValidLocation?.lat, lastValidLocation?.lng, simulateOffline, browserOnline]);

  const recoverExpiredSession = useCallback(
    async (expiredSession) => {
      if (reauthInFlightRef.current || !expiredSession) return null;
      reauthInFlightRef.current = true;
      try {
        let nextSession = null;
        if (expiredSession.account?.isDemo !== false) {
          nextSession = await reauthDemoSession(expiredSession, (path, opts) =>
            apiRequest(path, { ...opts, simulateOffline })
          );
        } else {
          const fbUser = getFirebaseAuth()?.currentUser;
          if (fbUser) {
            const idToken = await fbUser.getIdToken(true);
            nextSession = await apiRequest('/api/auth/firebase', {
              method: 'POST',
              simulateOffline,
              body: { idToken, role: expiredSession.account?.role || getSavedFirebaseRole() },
            });
          }
        }

        if (nextSession?.token) {
          setSession(nextSession);
          setStoredSession(nextSession);
          const snap = await apiRequest('/api/snapshot', {
            token: nextSession.token,
            simulateOffline,
          });
          setSnapshot(snap);
          saveCachedSnapshot(nextSession.account.id, snap);
          return snap;
        }
      } catch {
        // Fall through to clearing invalid session
      } finally {
        reauthInFlightRef.current = false;
      }
      setSession(null);
      setStoredSession(null);
      return null;
    },
    [simulateOffline]
  );

  // Restore Firebase real-account session across app close/reopen (browserLocalPersistence)
  useEffect(() => {
    const unsub = onFirebaseAuthChange(async (fbUser) => {
      if (!fbUser || getStoredSession() || reauthInFlightRef.current) return;
      reauthInFlightRef.current = true;
      try {
        const idToken = await fbUser.getIdToken();
        const role = getSavedFirebaseRole();
        const data = await apiRequest('/api/auth/firebase', {
          method: 'POST',
          simulateOffline,
          body: { idToken, role },
        });
        setSession(data);
        setStoredSession(data);
        setOfflineQueue(getOfflineQueue(data.account.id));
        const snap = await apiRequest('/api/snapshot', { token: data.token, simulateOffline });
        setSnapshot(snap);
        saveCachedSnapshot(data.account.id, snap);
      } catch {
        // Leave on sign-in if backend verification fails
      } finally {
        reauthInFlightRef.current = false;
      }
    });
    return () => unsub();
  }, [simulateOffline]);

  // Fetch snapshot via HTTP
  const refreshSnapshot = useCallback(async () => {
    if (!session?.token) return null;
    try {
      const data = await apiRequest('/api/snapshot', {
        token: session.token,
        simulateOffline,
      });
      setSnapshot(data);
      saveCachedSnapshot(session.account.id, data);
      if (data.account?.lastKnownLocation && !lastValidLocation) {
        setLastValidLocation(data.account.lastKnownLocation);
      }
      return data;
    } catch (err) {
      if (err.status === 401) {
        return recoverExpiredSession(session);
      }
      return null;
    }
  }, [session, simulateOffline, lastValidLocation, recoverExpiredSession]);

  // WebSocket with exponential backoff
  useEffect(() => {
    if (!session?.token || simulateOffline || !browserOnline) {
      setWsConnected(false);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let retryTimer = null;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws?token=${encodeURIComponent(session.token)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        reconnectAttemptRef.current = 0;
        setWsConnected(true);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'snapshot' && msg.data) {
            setSnapshot(msg.data);
            saveCachedSnapshot(session.account.id, msg.data);
          }
        } catch {}
      };

      ws.onclose = (evt) => {
        if (cancelled) return;
        setWsConnected(false);
        if (evt.code === 4001) {
          // Token unrecognised after server restart or reset -> re-authenticate saved session
          recoverExpiredSession(session);
          return;
        }
        const delay = Math.min(10000, 800 * 2 ** reconnectAttemptRef.current);
        reconnectAttemptRef.current += 1;
        retryTimer = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();
    refreshSnapshot();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [session?.token, session?.account?.id, simulateOffline, browserOnline]);

  // Replay offline queue when back online (E1)
  useEffect(() => {
    if (!session?.token || isOffline || offlineQueue.length === 0) return;

    let cancelled = false;
    const replay = async () => {
      const remaining = [];
      for (const item of offlineQueue) {
        try {
          await apiRequest('/api/alerts', {
            method: 'POST',
            token: session.token,
            body: {
              clientAlertId: item.clientAlertId,
              location: item.location,
              battery: item.battery,
              isSilent: item.isSilent,
              isTest: item.isTest,
              source: item.source || 'offline_sms_fallback',
              offlineSynced: true,
            },
          });
        } catch (err) {
          if (err.isNetworkError) remaining.push(item);
        }
      }
      if (!cancelled) {
        setOfflineQueue(remaining);
        saveOfflineQueue(session.account.id, remaining);
        refreshSnapshot();
      }
    };
    replay();
    return () => {
      cancelled = true;
    };
  }, [session?.token, session?.account?.id, isOffline, offlineQueue, refreshSnapshot]);

  // Real GPS watchPosition when gpsMode === 'real'
  useEffect(() => {
    if (gpsMode !== 'real' || simulateGpsLoss) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('lost');
      return;
    }

    setGpsStatus('fixing');
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsPermission('granted');
        setGpsStatus('active');
        setLastValidLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 15),
          timestamp: pos.timestamp || Date.now(),
          source: 'gps',
        });
      },
      (geoErr) => {
        if (geoErr.code === 1) {
          setGpsPermission('denied');
          setGpsStatus('denied');
        } else {
          setGpsStatus('lost');
        }
        // Never overwrite valid lastValidLocation with null!
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [gpsMode, simulateGpsLoss]);

  // Simulated Hubballi GPS route ticker
  useEffect(() => {
    if (gpsMode !== 'simulated' || simulateGpsLoss) {
      if (simulateGpsLoss) setGpsStatus('lost');
      return;
    }
    const route = HUBBALLI_ROUTES[session?.account?.id] || HUBBALLI_ROUTES.asha;
    const emitStep = () => {
      const pt = route[simIndexRef.current % route.length];
      simIndexRef.current += 1;
      setGpsStatus('active');
      setLastValidLocation({
        lat: pt.lat,
        lng: pt.lng,
        accuracy: pt.accuracy,
        timestamp: Date.now(),
        source: 'simulated',
        label: pt.label,
      });
    };
    emitStep();
    const id = setInterval(emitStep, 4000);
    return () => clearInterval(id);
  }, [gpsMode, simulateGpsLoss, session?.account?.id]);

  // Active alert & active journey derived from snapshot (respecting duress UI-hidden IDs)
  const myActiveAlert = useMemo(() => {
    if (!snapshot?.alerts || !session?.account) return null;
    return (
      snapshot.alerts.find(
        (a) =>
          a.userId === session.account.id &&
          a.status !== 'resolved' &&
          a.status !== 'cancelled' &&
          !duressHiddenIds.includes(a.id)
      ) || null
    );
  }, [snapshot?.alerts, session?.account, duressHiddenIds]);

  const myActiveJourney = useMemo(() => {
    if (!snapshot?.journeys || !session?.account) return null;
    return (
      snapshot.journeys.find(
        (j) =>
          j.userId === session.account.id &&
          (j.status === 'active' || j.status === 'grace')
      ) || null
    );
  }, [snapshot?.journeys, session?.account]);

  // Send live telemetry every 4s during active alert (when sharingActive) or active journey
  useEffect(() => {
    if (!session?.token || isOffline) return;
    if (!myActiveAlert?.sharingActive && !myActiveJourney) return;

    const sendTelemetry = async () => {
      if (myActiveAlert?.sharingActive) {
        try {
          await apiRequest(`/api/alerts/${myActiveAlert.id}/telemetry`, {
            method: 'POST',
            token: session.token,
            simulateOffline,
            body: {
              location: simulateGpsLoss ? null : lastValidLocation,
              battery,
              weather,
            },
          });
        } catch {}
      }
      if (myActiveJourney && !simulateGpsLoss && lastValidLocation) {
        try {
          await apiRequest(`/api/journeys/${myActiveJourney.id}/location`, {
            method: 'POST',
            token: session.token,
            simulateOffline,
            body: { location: lastValidLocation },
          });
        } catch {}
      }
    };

    const id = setInterval(sendTelemetry, 4000);
    return () => clearInterval(id);
  }, [
    session?.token,
    isOffline,
    simulateOffline,
    simulateGpsLoss,
    myActiveAlert?.id,
    myActiveAlert?.sharingActive,
    myActiveJourney?.id,
    lastValidLocation,
    battery,
  ]);

  // Auto-suggest arrival if within 100m of journey destination
  const journeyNearDestination = useMemo(() => {
    if (!myActiveJourney?.destinationCoords || !lastValidLocation) return false;
    const dist = haversineMeters(
      lastValidLocation.lat,
      lastValidLocation.lng,
      myActiveJourney.destinationCoords.lat,
      myActiveJourney.destinationCoords.lng
    );
    return dist <= 100;
  }, [myActiveJourney, lastValidLocation]);

  // --- Actions ---

  const signIn = useCallback(
    async (accountId) => {
      setError(null);
      const data = await apiRequest('/api/auth/signin', {
        method: 'POST',
        simulateOffline,
        body: { accountId },
      });
      setSession(data);
      setStoredSession(data);
      setOfflineQueue(getOfflineQueue(data.account.id));
      setDuressHiddenIds([]);
      const snap = await apiRequest('/api/snapshot', { token: data.token, simulateOffline });
      setSnapshot(snap);
      saveCachedSnapshot(data.account.id, snap);
      return data;
    },
    [simulateOffline]
  );

  const signInCustomDemo = useCallback(
    async ({ name, role, tier }) => {
      setError(null);
      const data = await apiRequest('/api/auth/demo', {
        method: 'POST',
        simulateOffline,
        body: { name, role, tier },
      });
      const sessionData = { ...data, demoTier: tier || 'PRIMARY' };
      setSession(sessionData);
      setStoredSession(sessionData);
      setOfflineQueue(getOfflineQueue(data.account.id));
      setDuressHiddenIds([]);
      const snap = await apiRequest('/api/snapshot', { token: data.token, simulateOffline });
      setSnapshot(snap);
      saveCachedSnapshot(data.account.id, snap);
      return sessionData;
    },
    [simulateOffline]
  );

  const signInFirebase = useCallback(
    async (idToken, role = 'user') => {
      setError(null);
      saveFirebaseRole(role);
      const data = await apiRequest('/api/auth/firebase', {
        method: 'POST',
        simulateOffline,
        body: { idToken, role },
      });
      setSession(data);
      setStoredSession(data);
      setOfflineQueue(getOfflineQueue(data.account.id));
      setDuressHiddenIds([]);
      const snap = await apiRequest('/api/snapshot', { token: data.token, simulateOffline });
      setSnapshot(snap);
      saveCachedSnapshot(data.account.id, snap);
      return data;
    },
    [simulateOffline]
  );

  const signOut = useCallback(async () => {
    if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
    setCountdown(null);
    setError(null);
    if (session?.token) {
      apiRequest('/api/auth/signout', { method: 'POST', token: session.token }).catch(() => {});
    }
    saveFirebaseRole(null);
    await firebaseSignOut();
    setSession(null);
    setStoredSession(null);
    setSnapshot(null);
    setDuressHiddenIds([]);
  }, [session?.token]);

  const dispatchSosNow = useCallback(
    async (options = {}) => {
      if (!session?.token) return null;
      const clientAlertId = options.clientAlertId || `sos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const payload = {
        clientAlertId,
        location: lastValidLocation,
        battery,
        weather,
        isTest: Boolean(options.isTest),
        isSilent: Boolean(options.isSilent),
        source: options.source || 'sos_button',
      };

      if (!options.isSilent) triggerHaptic([120, 60, 120]);

      try {
        const res = await apiRequest('/api/alerts', {
          method: 'POST',
          token: session.token,
          simulateOffline,
          body: payload,
        });
        await refreshSnapshot();
        return { online: true, alert: res.alert };
      } catch (err) {
        if (err.isNetworkError) {
          // E1: Queue offline with Prepared/Queued status
          const queuedItem = {
            ...payload,
            createdAt: Date.now(),
            smsStatus: 'Queued',
          };
          const nextQ = [queuedItem, ...offlineQueue];
          setOfflineQueue(nextQ);
          saveOfflineQueue(session.account.id, nextQ);
          return { online: false, queuedItem };
        }
        setError(err.message);
        throw err;
      }
    },
    [session, lastValidLocation, battery, simulateOffline, offlineQueue, refreshSnapshot]
  );

  // F1: 5-second countdown with double-tap guard
  const startSosCountdown = useCallback(
    (options = {}) => {
      if (countdown || myActiveAlert) return; // Double-tap guard
      if (!options.isSilent) triggerHaptic([60]);

      const clientAlertId = `sos-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      let left = 5;
      setCountdown({ secondsLeft: left, options, clientAlertId });

      countdownTimerRef.current = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
          setCountdown(null);
          dispatchSosNow({ ...options, clientAlertId });
        } else {
          setCountdown({ secondsLeft: left, options, clientAlertId });
        }
      }, 1000);
    },
    [countdown, myActiveAlert, dispatchSosNow]
  );

  const cancelSosCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);
    triggerHaptic([30]);
  }, []);

  const updateOfflineSmsStatus = useCallback(
    (clientAlertId, smsStatus) => {
      if (!session?.account?.id) return;
      const next = offlineQueue.map((item) =>
        item.clientAlertId === clientAlertId ? { ...item, smsStatus } : item
      );
      setOfflineQueue(next);
      saveOfflineQueue(session.account.id, next);
    },
    [offlineQueue, session?.account?.id]
  );

  const stopSharing = useCallback(
    async (alertId) => {
      await apiRequest(`/api/alerts/${alertId}/stop-sharing`, {
        method: 'POST',
        token: session.token,
        simulateOffline,
      });
      await refreshSnapshot();
    },
    [session?.token, simulateOffline, refreshSnapshot]
  );

  const resolveAlert = useCallback(
    async (alertId, pin = '') => {
      const res = await apiRequest(`/api/alerts/${alertId}/resolve`, {
        method: 'POST',
        token: session.token,
        simulateOffline,
        body: { pin },
      });
      if (res.uiStopped) {
        // Duress PIN entered: hide alert from user UI while keeping it live on server
        setDuressHiddenIds((prev) => [...prev, alertId]);
      }
      await refreshSnapshot();
      return res;
    },
    [session?.token, simulateOffline, refreshSnapshot]
  );

  const responderAction = useCallback(
    async (alertId, action) => {
      const res = await apiRequest(`/api/alerts/${alertId}/respond`, {
        method: 'POST',
        token: session.token,
        simulateOffline,
        body: {
          action,
          responderLocation: lastValidLocation,
        },
      });
      await refreshSnapshot();
      return res;
    },
    [session?.token, simulateOffline, lastValidLocation, refreshSnapshot]
  );

  const requestRealGps = useCallback(() => {
    setGpsMode('real');
    setSimulateGpsLoss(false);
  }, []);

  return {
    session,
    accounts,
    snapshot,
    loading,
    error,
    setError,
    wsConnected,
    isOffline,
    simulateOffline,
    setSimulateOffline,
    simulateGpsLoss,
    setSimulateGpsLoss,
    gpsMode,
    setGpsMode,
    gpsPermission,
    gpsStatus,
    requestRealGps,
    lastValidLocation,
    battery,
    weather,
    countdown,
    startSosCountdown,
    cancelSosCountdown,
    dispatchSosNow,
    offlineQueue,
    updateOfflineSmsStatus,
    myActiveAlert,
    myActiveJourney,
    journeyNearDestination,
    signIn,
    signInCustomDemo,
    signInFirebase,
    signOut,
    refreshSnapshot,
    stopSharing,
    resolveAlert,
    responderAction,
  };
}
