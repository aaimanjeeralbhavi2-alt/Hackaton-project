import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SHAKE_THRESHOLDS,
  computeAccelerationDelta,
  createShakeDetector,
} from '../lib/shakeDetector';

function readAcceleration(event) {
  const linear = event.acceleration;
  if (
    linear &&
    (linear.x !== null || linear.y !== null || linear.z !== null) &&
    (linear.x !== undefined || linear.y !== undefined || linear.z !== undefined)
  ) {
    return { x: linear.x || 0, y: linear.y || 0, z: linear.z || 0 };
  }
  const withGravity = event.accelerationIncludingGravity;
  if (withGravity) {
    return {
      x: withGravity.x || 0,
      y: withGravity.y || 0,
      z: withGravity.z || 0,
    };
  }
  return null;
}

export function useQuickTriggers({ enabledForUser, onTriggerSos }) {
  const [shakeEnabled, setShakeEnabled] = useState(false);
  const [shakeSensitivity, setShakeSensitivity] = useState('medium');
  const [motionPermission, setMotionPermission] = useState('prompt'); // 'prompt' | 'granted' | 'denied' | 'unsupported'
  const [shakeCount, setShakeCount] = useState(0);
  const [tripleTapCount, setTripleTapCount] = useState(0);

  const tapTimestampsRef = useRef([]);
  const shakeResetTimerRef = useRef(null);
  const onTriggerSosRef = useRef(onTriggerSos);
  onTriggerSosRef.current = onTriggerSos;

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
      onTriggerSosRef.current({ source: 'triple_tap' });
    } else {
      setTimeout(() => {
        const cur = Date.now();
        tapTimestampsRef.current = tapTimestampsRef.current.filter((t) => cur - t < 900);
        setTripleTapCount(tapTimestampsRef.current.length);
      }, 950);
    }
  }, []);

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
      cooldownMs: 250,
      windowMs: 3000,
      requiredShakes: 3,
    });
    let prevAcc = null;

    const onMotion = (event) => {
      const currAcc = readAcceleration(event);
      if (!currAcc) return;
      const delta = computeAccelerationDelta(prevAcc, currAcc);
      prevAcc = currAcc;

      const now = Date.now();
      const result = detector.processReading(delta, now);

      if (result.ignored) return;

      if (result.triggered) {
        if (shakeResetTimerRef.current) {
          clearTimeout(shakeResetTimerRef.current);
          shakeResetTimerRef.current = null;
        }
        setShakeCount(0);
        onTriggerSosRef.current({ source: 'shake_trigger' });
      } else if (result.count > 0) {
        setShakeCount(result.count);
        if (result.count === 1) {
          if (shakeResetTimerRef.current) clearTimeout(shakeResetTimerRef.current);
          shakeResetTimerRef.current = setTimeout(() => {
            detector.reset();
            setShakeCount(0);
            shakeResetTimerRef.current = null;
          }, 3050);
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
  }, [enabledForUser, shakeEnabled, shakeSensitivity]);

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
