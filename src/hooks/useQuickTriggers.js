import { useCallback, useEffect, useRef, useState } from 'react';

const SENSITIVITY_THRESHOLDS = {
  low: 28,
  medium: 20,
  high: 14,
};

export function useQuickTriggers({ enabledForUser, onTriggerSos }) {
  const [shakeEnabled, setShakeEnabled] = useState(false);
  const [shakeSensitivity, setShakeSensitivity] = useState('medium');
  const [motionPermission, setMotionPermission] = useState('prompt'); // 'prompt' | 'granted' | 'denied' | 'unsupported'
  const [tripleTapCount, setTripleTapCount] = useState(0);

  const tapTimestampsRef = useRef([]);
  const lastShakeAtRef = useRef(0);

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
    if (!enabledForUser || !shakeEnabled) return;
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;

    const threshold = SENSITIVITY_THRESHOLDS[shakeSensitivity] || 20;
    const onMotion = (event) => {
      const acc = event.accelerationIncludingGravity || event.acceleration;
      if (!acc) return;
      const mag = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      // Subtract ~9.8 gravity baseline if using accelerationIncludingGravity
      const delta = event.accelerationIncludingGravity ? Math.abs(mag - 9.81) : mag;
      const now = Date.now();
      if (delta >= threshold && now - lastShakeAtRef.current > 2500) {
        lastShakeAtRef.current = now;
        onTriggerSos({ source: 'shake_trigger' });
      }
    };

    window.addEventListener('devicemotion', onMotion);
    return () => window.removeEventListener('devicemotion', onMotion);
  }, [enabledForUser, shakeEnabled, shakeSensitivity, onTriggerSos]);

  return {
    shakeEnabled,
    toggleShake,
    shakeSensitivity,
    setShakeSensitivity,
    motionPermission,
    tripleTapCount,
    handleSosZoneTap,
  };
}
