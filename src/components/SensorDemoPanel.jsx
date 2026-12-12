import { Activity, AlertTriangle, CloudLightning, Gauge } from 'lucide-react';

export default function SensorDemoPanel({ accidentDetection, weather }) {
  const {
    motionAvailable,
    liveAccelG,
    liveSpeedKmh,
    stillnessSeconds,
    risk,
    simulateAccident,
  } = accidentDetection;

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4 border-blue-500/30">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-base font-semibold flex items-center gap-2 font-display">
          <Activity className="w-4 h-4 text-blue-400" />
          Live Sensor &amp; Risk Score Demo
        </h3>
        <span className="px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-xs font-mono">
          Risk: <strong className={risk.shouldTrigger ? 'text-red-400' : 'text-blue-300'}>{risk.score}/100</strong> (Threshold {risk.threshold})
        </span>
      </div>

      {risk.severeWeatherContext && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2">
          <CloudLightning className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            Severe weather caution ({weather?.condition}, {weather?.temperatureC}°C). Weather is context only and never triggers an alert alone.
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
          <div className="text-slate-400">Motion Impact</div>
          <div className="font-mono font-bold text-slate-100 mt-0.5">
            {!motionAvailable
              ? 'Unavailable'
              : liveAccelG !== null
                ? `${liveAccelG} g`
                : '0.00 g'}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
          <div className="text-slate-400">GPS Speed</div>
          <div className="font-mono font-bold text-slate-100 mt-0.5">
            {liveSpeedKmh !== null ? `${liveSpeedKmh} km/h` : 'Unavailable'}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
          <div className="text-slate-400">Stillness</div>
          <div className="font-mono font-bold text-slate-100 mt-0.5">
            {stillnessSeconds}s / 10s
          </div>
        </div>
        <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800">
          <div className="text-slate-400">Weather Context</div>
          <div className="font-bold text-slate-100 mt-0.5 truncate">
            {weather ? `${weather.temperatureC}°C` : 'Unavailable'}
          </div>
        </div>
      </div>

      {risk.factors.length > 0 ? (
        <div className="space-y-1 text-xs">
          <div className="text-slate-400 font-semibold">Explainable Risk Breakdown:</div>
          {risk.factors.map((f) => (
            <div key={f.key} className="flex items-center justify-between text-slate-300">
              <span>{f.label}</span>
              <span className="font-mono text-blue-300">+{f.points}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-xs text-slate-400 flex items-center gap-1.5">
          <Gauge className="w-4 h-4 text-slate-500" />
          No high-risk accident signals currently active.
        </div>
      )}

      <button
        type="button"
        onClick={simulateAccident}
        className="w-full py-3 rounded-xl bg-red-600/25 hover:bg-red-600/40 border border-red-500/50 text-red-200 text-xs font-bold flex items-center justify-center gap-2"
      >
        <AlertTriangle className="w-4 h-4" />
        Simulate Crash (Runs Full Risk Score &rarr; 15s Alarm)
      </button>
    </div>
  );
}
