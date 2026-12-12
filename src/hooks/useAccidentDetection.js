import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_RISK_CONFIG,
  computeAccidentRisk,
  detectSuddenSpeedDrop,
} from '../lib/accidentRisk';
import { haversineMeters } from '../lib/telemetry';

export function useAccidentDetection({
  enabledForUser,
  location,
  weather,
  onImpactAndStillness,
}) {
  const [accidentEnabled, setAccidentEnabled] = useState(false);
  const [impactG, setImpactG] = useState(DEFAULT_RISK_CONFIG.impactG);
  const [motionPermission, setMotionPermission] = useState('prompt');
  const [stillnessMonitoring, setStillnessMonitoring] = useState(false);

  // Live sensor telemetry for Sensor Demo panel
  const [liveAccelG, setLiveAccelG] = useState(null);
  const [liveSpeedKmh, setLiveSpeedKmh] = useState(null);
  const [stillnessSeconds, setStillnessSeconds] = useState(0);
  const [impactDetected, setImpactDetected] = useState(false);
  const [speedDropDetected, setSpeedDropDetected] = useState(false);
  const [stillnessDetected, setStillnessDetected] = useState(false);

  const impactAtRef = useRef(null);
  const stillnessTimerRef = useRef(null);
  const stillnessTickRef = useRef(null);
  const speedSamplesRef = useRef([]);
  const prevLocRef = useRef(null);

  const motionAvailable =
    typeof window !== 'undefined' &&
    'DeviceMotionEvent' in window &&
    motionPermission !== 'denied' &&
    motionPermission !== 'unsupported';

  // Track GPS speed from location updates
  useEffect(() => {
    if (!location?.lat || !location?.lng) {
      setLiveSpeedKmh(null);
      return;
    }
    const now = location.timestamp || Date.now();
    let speedKmh = null;
    if (Number.isFinite(location.speed) && location.speed >= 0) {
      speedKmh = Math.round(location.speed * 3.6 * 10) / 10;
    } else if (prevLocRef.current && now > prevLocRef.current.timestamp) {
      const distM = haversineMeters(
        prevLocRef.current.lat,
        prevLocRef.current.lng,
        location.lat,
        location.lng
      );
      const dtSec = (now - prevLocRef.current.timestamp) / 1000;
      if (dtSec > 0.5 && dtSec < 30) {
        speedKmh = Math.round(((distM / dtSec) * 3.6) * 10) / 10;
      }
    }
    prevLocRef.current = { lat: location.lat, lng: location.lng, timestamp: now };

    if (speedKmh !== null) {
      setLiveSpeedKmh(speedKmh);
      speedSamplesRef.current.push({ speedKmh, timestamp: now });
      if (speedSamplesRef.current.length > 12) speedSamplesRef.current.shift();
      if (detectSuddenSpeedDrop(speedSamplesRef.current)) {
        setSpeedDropDetected(true);
      }
    }
  }, [location?.lat, location?.lng, location?.timestamp, location?.speed]);

  const risk = useMemo(
    () =>
      computeAccidentRisk(
        {
          impactDetected,
          speedDropDetected,
          stillnessDetected,
          weather,
        },
        { impactG }
      ),
    [impactDetected, speedDropDetected, stillnessDetected, weather, impactG]
  );

  const toggleAccidentDetection = useCallback(async (nextValue) => {
    if (!nextValue) {
      setAccidentEnabled(false);
      setStillnessMonitoring(false);
      setImpactDetected(false);
      setStillnessDetected(false);
      setStillnessSeconds(0);
      impactAtRef.current = null;
      if (stillnessTimerRef.current) clearTimeout(stillnessTimerRef.current);
      if (stillnessTickRef.current) clearInterval(stillnessTickRef.current);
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

  const evaluateAndTrigger = useCallback(
    (signals) => {
      const result = computeAccidentRisk({ ...signals, weather }, { impactG });
      if (result.shouldTrigger) {
        impactAtRef.current = null;
        setStillnessMonitoring(false);
        if (stillnessTimerRef.current) clearTimeout(stillnessTimerRef.current);
        if (stillnessTickRef.current) clearInterval(stillnessTickRef.current);
        onImpactAndStillness(result);
      }
    },
    [weather, impactG, onImpactAndStillness]
  );

  // Shared "Simulate crash" path using the exact same risk evaluation code
  const simulateCrash = useCallback(() => {
    setLiveAccelG(3.4);
    setLiveSpeedKmh(0.8);
    setImpactDetected(true);
    setSpeedDropDetected(true);
    setStillnessDetected(true);
    setStillnessSeconds(10);
    evaluateAndTrigger({
      impactDetected: true,
      speedDropDetected: true,
      stillnessDetected: true,
    });
  }, [evaluateAndTrigger]);

  useEffect(() => {
    if (!enabledForUser || !accidentEnabled) return;
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) return;

    const thresholdMs2 = impactG * 9.81;

    const onMotion = (event) => {
      const acc = event.accelerationIncludingGravity || event.acceleration;
      if (!acc) return;
      const mag = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      const delta = event.accelerationIncludingGravity ? Math.abs(mag - 9.81) : mag;
      setLiveAccelG(Math.round((delta / 9.81) * 100) / 100);

      if (!impactAtRef.current && delta >= thresholdMs2) {
        impactAtRef.current = Date.now();
        setImpactDetected(true);
        setStillnessMonitoring(true);
        setStillnessSeconds(0);

        if (stillnessTickRef.current) clearInterval(stillnessTickRef.current);
        stillnessTickRef.current = setInterval(() => {
          if (impactAtRef.current) {
            setStillnessSeconds(Math.min(10, Math.floor((Date.now() - impactAtRef.current) / 1000)));
          }
        }, 1000);

        if (stillnessTimerRef.current) clearTimeout(stillnessTimerRef.current);
        stillnessTimerRef.current = setTimeout(() => {
          setStillnessDetected(true);
          setStillnessSeconds(10);
          evaluateAndTrigger({
            impactDetected: true,
            speedDropDetected,
            stillnessDetected: true,
          });
        }, 10000);
      } else if (impactAtRef.current && delta > 3.5) {
        // Movement resumed -> reset stillness (e.g. phone drop followed by movement)
        impactAtRef.current = null;
        setImpactDetected(false);
        setStillnessDetected(false);
        setStillnessMonitoring(false);
        setStillnessSeconds(0);
        if (stillnessTimerRef.current) clearTimeout(stillnessTimerRef.current);
        if (stillnessTickRef.current) clearInterval(stillnessTickRef.current);
      }
    };

    window.addEventListener('devicemotion', onMotion);
    return () => {
      window.removeEventListener('devicemotion', onMotion);
      if (stillnessTimerRef.current) clearTimeout(stillnessTimerRef.current);
      if (stillnessTickRef.current) clearInterval(stillnessTickRef.current);
    };
  }, [enabledForUser, accidentEnabled, impactG, speedDropDetected, evaluateAndTrigger]);

  return {
    accidentEnabled,
    toggleAccidentDetection,
    impactG,
    setImpactG,
    motionPermission,
    motionAvailable,
    stillnessMonitoring,
    liveAccelG,
    liveSpeedKmh,
    stillnessSeconds,
    risk,
    simulateAccident: simulateCrash,
  };
}
