import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Route } from 'lucide-react';
import LiveMap from './LiveMap';

export default function IncidentReplay({ resolvedAlerts = [] }) {
  const [selectedId, setSelectedId] = useState(resolvedAlerts[0]?.id || null);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  const selected = resolvedAlerts.find((a) => a.id === selectedId) || resolvedAlerts[0] || null;
  const trail = selected?.trail || [];
  const events = selected?.events || [];
  const maxStep = Math.max(0, trail.length - 1);

  useEffect(() => {
    setStepIdx(0);
    setPlaying(false);
  }, [selected?.id]);

  useEffect(() => {
    if (!playing || maxStep === 0) return;
    const id = setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= maxStep) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 900);
    return () => clearInterval(id);
  }, [playing, maxStep]);

  if (resolvedAlerts.length === 0) return null;

  const currentPoint = trail[Math.min(stepIdx, maxStep)] || null;
  const visibleTrail = trail.slice(0, Math.min(stepIdx + 1, trail.length));
  const currentTime = currentPoint?.timestamp || selected?.resolvedAt || Date.now();

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold flex items-center gap-2">
          <Route className="w-4 h-4 text-blue-400" />
          Incident Replay (Resolved Alerts)
        </h3>
        <select
          value={selected?.id || ''}
          onChange={(e) => setSelectedId(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white min-h-[40px]"
        >
          {resolvedAlerts.map((a) => (
            <option key={a.id} value={a.id}>
              {new Date(a.createdAt).toLocaleTimeString()} — {a.source} ({a.trail?.length || 0} pts)
            </option>
          ))}
        </select>
      </div>

      {trail.length > 0 ? (
        <>
          <LiveMap
            markers={
              currentPoint
                ? [{ id: 'replay', label: 'Replay Position', location: currentPoint, color: '#3B82F6' }]
                : []
            }
            trail={visibleTrail}
            heightClass="h-56"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (stepIdx >= maxStep) setStepIdx(0);
                setPlaying((p) => !p);
              }}
              className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {playing ? 'Pause' : 'Play Trail'}
            </button>

            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setStepIdx(0);
              }}
              className="px-3 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>

            <input
              type="range"
              min={0}
              max={maxStep}
              value={Math.min(stepIdx, maxStep)}
              onChange={(e) => {
                setPlaying(false);
                setStepIdx(Number(e.target.value));
              }}
              className="flex-1 min-w-[120px] accent-blue-500"
              aria-label="Replay timeline step"
            />
            <span className="text-xs font-mono text-slate-300">
              {Math.min(stepIdx + 1, trail.length)}/{trail.length}
            </span>
          </div>
        </>
      ) : (
        <div className="text-xs text-slate-400">No GPS trail points recorded for this resolved alert.</div>
      )}

      {events.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-slate-800">
          <div className="text-xs font-semibold text-slate-300">Recorded Timeline</div>
          {events.map((ev, i) => {
            const reached = ev.timestamp <= currentTime || stepIdx >= maxStep;
            return (
              <div
                key={i}
                className={`flex items-center justify-between text-xs px-2 py-1 rounded-lg ${
                  reached ? 'text-slate-100 bg-slate-900/70' : 'text-slate-500'
                }`}
              >
                <span>{ev.label}</span>
                <span className="font-mono text-[11px]">{new Date(ev.timestamp).toLocaleTimeString()}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
