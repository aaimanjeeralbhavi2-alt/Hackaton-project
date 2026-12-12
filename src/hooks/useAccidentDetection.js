import { useCallback, useEffect, useRef, useState } from 'react';

export function useAccidentDetection({ enabledForUser, onImpactAndStillness }) {
  const [accidentEnabled, setAccidentEnabled] = useState(false);
  const [impactG, setImpactG] = useState(3.0); // configurable ~3g default
  const [motionPermission, setMotionPermission] = useState('prompt');
  const [stillnessMonitoring, setStillnessMonitoring] = useState(false);

  const impactAtRef = useRef(null);
  const stillnessTimerRef = useRef(null);

  const toggleAccidentDetection = useCallback(async (nextValue) => {
    if (!nextValue) {
      setAccidentEnabled(false);
      setStillnessMonitoring(false);
      impactAtRef.current = null;
      if (stillnessTimerRef.current) clearTimeout(stillnessTimerRef.current);
      return;
    }
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setMotionPermission('unsupported');
      setAccidentEnabled(false);
      return;
    }
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        const perm = await DeviceMotionEvent.requestPermission();
        if (perm !== 'granted') {
          setMotionPermission('denied');
          setAccidentEnabled(false);
          return;
        }
        setMotionPermission('granted');
      } catch {
        setMotionPermission('denied');
        setAccidentEnabled(false);
        return;
      }
    } else {
      setMotionPermission('granted');
    }
    setAccidentEnabled(true);
  }, []);

  // Shared trigger path used by both real DeviceMotion impact+stillness AND "Simulate accident"
  const triggerAccidentDetected = useCallback(() => {
    impactAtRef.current = null;
    setStillnessMonitoring(false);
    if (stillnessTimerRef.current) {
      clearTimeout(stillnessTimerRef.current);
      stillnessTimerRef.current = null;
    }
    onImpactAndStillness();
  }, [onImpactAndStillness]);

  useEffect(() => {
    if (!enabledForUser || !accidentEnabled) return;
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;

    const thresholdMs2 = impactG * 9.81;

    const onMotion = (event) => {
      const acc = event.accelerationIncludingGravity || event.acceleration;
      if (!acc) return;
      const mag = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      const delta = event.accelerationIncludingGravity ? Math.abs(mag - 9.81) : mag;

      if (!impactAtRef.current && delta >= thresholdMs2) {
        impactAtRef.current = Date.now();
        setStillnessMonitoring(true);
        // Require ~10s of stillness after impact
        if (stillnessTimerRef.current) clearTimeout(stillnessTimerRef.current);
        stillnessTimerRef.current = setTimeout(() => {
          triggerAccidentDetected();
        }, 10000);
      } else if (impactAtRef.current && delta > 3.5) {
        // Significant movement resumed -> reset stillness detection (user is moving)
        impactAtRef.current = null;
        setStillnessMonitoring(false);
        if (stillnessTimerRef.current) {
          clearTimeout(stillnessTimerRef.current);
          stillnessTimerRef.current = null;
        }
      }
    };

    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
      if (stillnessTimerRef.current) clearTimeout(stillnessTimerRef.current);
    };
  }, [enabledForUser, accidentEnabled, impactG, triggerAccidentDetected]);

  return {
    accidentEnabled,
    toggleAccidentDetection,
    impactG,
    setImpactG,
    motionPermission,
    stillnessMonitoring,
    simulateAccident: triggerAccidentDetected,
  };
}
