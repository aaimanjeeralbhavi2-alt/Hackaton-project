export const SHAKE_THRESHOLDS = {
  low: 18,
  medium: 12,
  high: 8,
};

/**
 * Computes the change in acceleration between two readings (cancels constant gravity).
 * Returns 0 on the first reading when prev is null.
 */
export function computeAccelerationDelta(prev, curr) {
  if (!curr) return 0;
  const x = Number(curr.x) || 0;
  const y = Number(curr.y) || 0;
  const z = Number(curr.z) || 0;
  if (!prev) return 0;
  const dx = x - (Number(prev.x) || 0);
  const dy = y - (Number(prev.y) || 0);
  const dz = z - (Number(prev.z) || 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Creates a deterministic 3-shake detector:
 * - Counts 1 shake per peak >= threshold
 * - Ignores further readings for 250ms (cooldownMs)
 * - Resets count if 3000ms (windowMs) pass since the first shake
 * - Triggers only on 3 separate moderate shakes within 3000ms
 */
export function createShakeDetector({
  threshold = SHAKE_THRESHOLDS.medium,
  cooldownMs = 250,
  windowMs = 3000,
  requiredShakes = 3,
} = {}) {
  let count = 0;
  let windowStartAt = null;
  let lastPeakAt = -Infinity;

  const reset = () => {
    count = 0;
    windowStartAt = null;
  };

  const getState = (now = Date.now()) => {
    if (windowStartAt !== null && now - windowStartAt > windowMs) {
      reset();
    }
    return { count, windowStartAt };
  };

  const processReading = (delta, now = Date.now()) => {
    if (windowStartAt !== null && now - windowStartAt > windowMs) {
      reset();
    }

    if (delta < threshold) {
      return { count, triggered: false, ignored: false };
    }

    if (now - lastPeakAt < cooldownMs) {
      return { count, triggered: false, ignored: true };
    }

    lastPeakAt = now;
    if (count === 0) {
      windowStartAt = now;
    }
    count += 1;

    if (count >= requiredShakes) {
      reset();
      return { count: requiredShakes, triggered: true, ignored: false };
    }

    return { count, triggered: false, ignored: false };
  };

  return {
    processReading,
    reset,
    getState,
  };
}
