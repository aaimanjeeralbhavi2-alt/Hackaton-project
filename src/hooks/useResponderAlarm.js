import { useCallback, useEffect, useRef, useState } from 'react';

// Shared across tab switches so unlocking audio once persists during the session.
let sharedAudioCtx = null;

function getOrCreateAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

function playAlarmPulse(ctx) {
  if (!ctx || ctx.state === 'closed') return;
  try {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(660, now + 0.25);
    osc.frequency.setValueAtTime(920, now + 0.5);

    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.02, now + 0.72);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.72);
  } catch {
    // Ignore audio errors when autoplay is blocked
  }
}

function showBackgroundNotification(alert, isEscalated) {
  if (typeof document === 'undefined' || !document.hidden) return;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

  const title = isEscalated
    ? `ESCALATED SOS: ${alert.userName}`
    : `EMERGENCY SOS: ${alert.userName}`;
  const body = alert.possibleAccident
    ? `${alert.userName} — Possible accident. Tap to respond.`
    : `${alert.userName} needs immediate help. Tap to acknowledge.`;
  const options = {
    body,
    tag: `safeyou-alert-${alert.id}`,
    requireInteraction: true,
    vibrate: [400, 200, 400],
  };

  try {
    new Notification(title, options);
  } catch {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker?.ready) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title, options))
        .catch(() => {});
    }
  }
}

/**
 * Manages responder emergency alarm sound, vibration, full-screen warning state,
 * and background browser notifications for new or escalated alerts.
 */
export function useResponderAlarm(alerts = []) {
  const [soundEnabled, setSoundEnabled] = useState(() => {
    return Boolean(sharedAudioCtx && sharedAudioCtx.state === 'running');
  });
  const [notifPermission, setNotifPermission] = useState(() => {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });
  const [activeAlarmAlertId, setActiveAlarmAlertId] = useState(null);

  const seenActiveIdsRef = useRef(new Set());
  const seenEscalatedIdsRef = useRef(new Set());
  const alarmIntervalRef = useRef(null);
  const vibrateIntervalRef = useRef(null);

  const stopAlarm = useCallback(() => {
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    if (vibrateIntervalRef.current) {
      clearInterval(vibrateIntervalRef.current);
      vibrateIntervalRef.current = null;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {}
    }
    setActiveAlarmAlertId(null);
  }, []);

  const enableAlertSound = useCallback(async () => {
    const ctx = getOrCreateAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        // Short confirmation tone to confirm audio unlock
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
        setSoundEnabled(true);
      } catch {
        setSoundEnabled(true);
      }
    } else {
      setSoundEnabled(true);
    }

    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        const perm = await Notification.requestPermission();
        setNotifPermission(perm);
      } catch {}
    }
  }, []);

  // Detect new active alerts or newly escalated alerts
  useEffect(() => {
    let triggeredAlert = null;
    let triggeredByEscalation = false;

    for (const a of alerts) {
      const isOpen = a.status !== 'resolved' && a.status !== 'cancelled';
      if (!isOpen) continue;

      const isNewActive = a.status === 'active' && !seenActiveIdsRef.current.has(a.id);
      const isNewEscalated = Boolean(a.escalatedAt) && !seenEscalatedIdsRef.current.has(a.id);

      if (a.status === 'active') seenActiveIdsRef.current.add(a.id);
      if (a.escalatedAt) seenEscalatedIdsRef.current.add(a.id);

      if (isNewEscalated || isNewActive) {
        triggeredAlert = a;
        triggeredByEscalation = isNewEscalated;
      }
    }

    if (triggeredAlert) {
      setActiveAlarmAlertId(triggeredAlert.id);
      showBackgroundNotification(triggeredAlert, triggeredByEscalation);
    }
  }, [alerts]);

  const alarmAlert = alerts.find((a) => a.id === activeAlarmAlertId) || null;

  // Stop alarm automatically when the alert is acknowledged, en_route, resolved, or cancelled
  useEffect(() => {
    if (!activeAlarmAlertId) return;
    if (
      !alarmAlert ||
      alarmAlert.status === 'acknowledged' ||
      alarmAlert.status === 'en_route' ||
      alarmAlert.status === 'resolved' ||
      alarmAlert.status === 'cancelled'
    ) {
      stopAlarm();
    }
  }, [activeAlarmAlertId, alarmAlert, stopAlarm]);

  // Play loud alarm & vibrate while activeAlarmAlertId is set
  useEffect(() => {
    if (!activeAlarmAlertId) return;

    if (soundEnabled) {
      const ctx = getOrCreateAudioContext();
      playAlarmPulse(ctx);
      alarmIntervalRef.current = setInterval(() => {
        playAlarmPulse(ctx);
      }, 780);
    }

    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const triggerVibrate = () => {
        try {
          navigator.vibrate([450, 200, 450, 200, 450]);
        } catch {}
      };
      triggerVibrate();
      vibrateIntervalRef.current = setInterval(triggerVibrate, 1900);
    }

    return () => {
      if (alarmIntervalRef.current) {
        clearInterval(alarmIntervalRef.current);
        alarmIntervalRef.current = null;
      }
      if (vibrateIntervalRef.current) {
        clearInterval(vibrateIntervalRef.current);
        vibrateIntervalRef.current = null;
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(0);
        } catch {}
      }
    };
  }, [activeAlarmAlertId, soundEnabled]);

  return {
    alarmAlert,
    soundEnabled,
    notifPermission,
    enableAlertSound,
    stopAlarm,
  };
}
