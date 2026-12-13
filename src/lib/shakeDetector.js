export const SHAKE_THRESHOLDS = {
  low: 28,
  medium: 20,
  high: 14,
};

/**
 * Creates a deterministic 3-shake detector:
 * - Counts 1 shake per peak >= threshold
 * - Ignores further readings for 300ms (cooldownMs)
 * - Resets count if 2000ms (windowMs) pass since the first shake
 * - Triggers only on 3 separate strong shakes within 2000ms
 */
export function createShakeDetector({
  threshold = SHAKE_THRESHOLDS.medium,
  cooldownMs = 300,
  windowMs = 2000,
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
