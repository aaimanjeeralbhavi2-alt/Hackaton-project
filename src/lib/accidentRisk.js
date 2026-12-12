/**
 * Explainable Smart Accident Risk Engine.
 * Combines:
 *  - Motion impact (configurable g threshold, default 3.0g)
 *  - Sudden GPS speed drop (> 25 km/h to <= 5 km/h within <= 6 s)
 *  - Stillness afterwards (~10 s without significant movement)
 * Weather/temperature is context only and NEVER triggers an alert alone.
 */

export const DEFAULT_RISK_CONFIG = {
  impactG: 3.0,
  speedDropFromKmh: 25,
  speedDropToKmh: 5,
  speedDropWindowMs: 6000,
  stillnessDurationMs: 10000,
  triggerScoreThreshold: 75,
};

export function isSevereWeather(weather) {
  if (!weather) return false;
  const code = weather.weatherCode;
  const temp = weather.temperatureC;
  // Thunderstorms, heavy rain/snow, or extreme temperatures
  if ([65, 75, 82, 95, 96, 99].includes(code)) return true;
  if (Number.isFinite(temp) && (temp >= 42 || temp <= 2)) return true;
  return false;
}

export function computeAccidentRisk(signals = {}, config = DEFAULT_RISK_CONFIG) {
  const cfg = { ...DEFAULT_RISK_CONFIG, ...config };
  const impactDetected = Boolean(signals.impactDetected);
  const speedDropDetected = Boolean(signals.speedDropDetected);
  const stillnessDetected = Boolean(signals.stillnessDetected);
  const severeWeatherContext = isSevereWeather(signals.weather);

  const factors = [];
  let score = 0;

  if (impactDetected) {
    score += 45;
    factors.push({ key: 'impact', label: `High-G Impact (>= ${cfg.impactG}g)`, points: 45 });
  }
  if (speedDropDetected) {
    score += 30;
    factors.push({
      key: 'speed_drop',
      label: `Sudden Speed Drop (>${cfg.speedDropFromKmh} km/h to near zero)`,
      points: 30,
    });
  }
  if (stillnessDetected) {
    score += 35;
    factors.push({
      key: 'stillness',
      label: `Post-impact Stillness (~${Math.round(cfg.stillnessDurationMs / 1000)}s)`,
      points: 35,
    });
  }
  if (severeWeatherContext) {
    score += 5;
    factors.push({
      key: 'weather_context',
      label: 'Severe Weather Caution (context only, never triggers alone)',
      points: 5,
    });
  }

  // Hard braking without impact (30 + 35 = 65 < 75) does NOT trigger.
  // Impact + stillness without GPS speed (45 + 35 = 80 >= 75) DOES trigger.
  // Weather alone (5 < 75) NEVER triggers.
  const shouldTrigger = impactDetected && stillnessDetected && score >= cfg.triggerScoreThreshold;

  return {
    score: Math.min(100, score),
    threshold: cfg.triggerScoreThreshold,
    shouldTrigger,
    severeWeatherContext,
    factors,
  };
}

/**
 * Evaluates a sequence of speed samples [{ speedKmh, timestamp }] to detect a sudden drop
 * from > 25 km/h to <= 5 km/h within <= 6 seconds.
 */
export function detectSuddenSpeedDrop(samples = [], config = DEFAULT_RISK_CONFIG) {
  const cfg = { ...DEFAULT_RISK_CONFIG, ...config };
  if (!Array.isArray(samples) || samples.length < 2) return false;
  const latest = samples[samples.length - 1];
  if (!Number.isFinite(latest?.speedKmh) || latest.speedKmh > cfg.speedDropToKmh) {
    return false;
  }
  return samples.some(
    (s) =>
      Number.isFinite(s.speedKmh) &&
      s.speedKmh > cfg.speedDropFromKmh &&
      latest.timestamp - s.timestamp <= cfg.speedDropWindowMs &&
      latest.timestamp >= s.timestamp
  );
}
