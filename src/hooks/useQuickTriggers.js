import { useCallback, useEffect, useRef, useState } from 'react';
import { SHAKE_THRESHOLDS, createShakeDetector } from '../lib/shakeDetector';

export function useQuickTriggers({ enabledForUser, onTriggerSos }) {
  const [shakeEnabled, setShakeEnabled] = useState(false);
  const [shakeSensitivity, setShakeSensitivity] = useState('medium');
  const [motionPermission, setMotionPermission] = useState('prompt'); // 'prompt' | 'granted' | 'denied' | 'unsupported'
  const [shakeCount, setShakeCount] = useState(0);
  const [tripleTapCount, setTripleTapCount] = useState(0);

  const tapTimestampsRef = useRef([]);
  const shakeResetTimerRef = useRef(null);

  // Triple-tap handler (3 taps within 900ms)
  const handleSosZoneTap = useCallback(() => {
    const now = Date.now();
    const recent = tapTimestampsRef.current.filter((t) => now - t < 900);
    recent.push(now);
    tapTimestampsRef.current = recent;
    setTripleTapCount(recent.length);

    if (recent.length >= 3) {
      tapTimestampsRef.current = [];
      setTripleTapCount(0);
      onTriggerSos({ source: 'triple_tap' });
    } else {
      setTimeout(() => {
        const cur = Date.now();
        tapTimestampsRef.current = tapTimestampsRef.current.filter((t) => cur - t < 900);
        setTripleTapCount(tapTimestampsRef.current.length);
      }, 950);
    }
  }, [onTriggerSos]);

  const toggleShake = useCallback(async (nextValue) => {
    if (!nextValue) {
      setShakeEnabled(false);
      setShakeCount(0);
      return;
    }
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setMotionPermission('unsupported');
      setShakeEnabled(false);
      return;
    }
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        const perm = await DeviceMotionEvent.requestPermission();
        if (perm !== 'granted') {
          setMotionPermission('denied');
          setShakeEnabled(false);
          return;
        }
        setMotionPermission('granted');
      } catch {
        setMotionPermission('denied');
        setShakeEnabled(false);
        return;
      }
    } else {
      setMotionPermission('granted');
    }
    setShakeEnabled(true);
  }, []);

  useEffect(() => {
    if (!enabledForUser || !shakeEnabled) {
      setShakeCount(0);
      if (shakeResetTimerRef.current) {
        clearTimeout(shakeResetTimerRef.current);
        shakeResetTimerRef.current = null;
      }
      return;
    }
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;

    const threshold = SHAKE_THRESHOLDS[shakeSensitivity] || SHAKE_THRESHOLDS.medium;
    const detector = createShakeDetector({
      threshold,
      cooldownMs: 300,
      windowMs: 2000,
      requiredShakes: 3,
    });

    const onMotion = (event) => {
      const acc = event.accelerationIncludingGravity || event.acceleration;
      if (!acc) return;
      const mag = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      const delta = event.accelerationIncludingGravity ? Math.abs(mag - 9.81) : mag;
      const now = Date.now();
      const result = detector.processReading(delta, now);

      if (result.ignored) return;

      if (result.triggered) {
        if (shakeResetTimerRef.current) {
          clearTimeout(shakeResetTimerRef.current);
          shakeResetTimerRef.current = null;
        }
        setShakeCount(0);
        onTriggerSos({ source: 'shake_trigger' });
      } else if (result.count > 0) {
        setShakeCount(result.count);
        if (result.count === 1) {
          if (shakeResetTimerRef.current) clearTimeout(shakeResetTimerRef.current);
          shakeResetTimerRef.current = setTimeout(() => {
            detector.reset();
            setShakeCount(0);
            shakeResetTimerRef.current = null;
          }, 2050);
        }
      } else {
        setShakeCount(0);
      }
    };

    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
      if (shakeResetTimerRef.current) {
        clearTimeout(shakeResetTimerRef.current);
        shakeResetTimerRef.current = null;
      }
    };
  }, [enabledForUser, shakeEnabled, shakeSensitivity, onTriggerSos]);

  return {
    shakeEnabled,
    toggleShake,
    shakeSensitivity,
    setShakeSensitivity,
    motionPermission,
    shakeCount,
    tripleTapCount,
    handleSosZoneTap,
  };
}
