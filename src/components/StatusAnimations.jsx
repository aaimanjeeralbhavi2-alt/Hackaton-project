import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Clock } from 'lucide-react';

const STEPS = ['active', 'acknowledged', 'en_route', 'resolved'];

export function AlertStatusProgression({ status }) {
  const currentIdx = Math.max(0, STEPS.indexOf(status));

  return (
    <div className="space-y-1.5" aria-label="Alert status progression">
      <div className="grid grid-cols-4 gap-1.5">
        {STEPS.map((step, idx) => {
          const active = idx <= currentIdx;
          const isCurrent = idx === currentIdx;
          return (
            <div key={step} className="space-y-1">
              <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <motion.div
                  initial={false}
                  animate={{ width: active ? '100%' : '0%' }}
                  transition={{ duration: 0.35, ease: 'easeOut' }}
                  className={`h-full rounded-full ${
                    step === 'resolved'
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                      : isCurrent
                        ? 'bg-gradient-to-r from-red-500 to-pink-500'
                        : 'bg-gradient-to-r from-blue-500 to-cyan-400'
                  }`}
                />
              </div>
              <div
                className={`text-[10px] uppercase font-semibold text-center truncate ${
                  isCurrent ? 'text-white' : active ? 'text-blue-300' : 'text-slate-500'
                }`}
              >
                {step.replace('_', ' ')}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SuccessTick({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <motion.circle
        cx="12"
        cy="12"
        r="10"
        stroke="#22C55E"
        strokeWidth="2"
        initial={{ pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.35 }}
      />
      <motion.path
        d="M7.5 12.5L10.5 15.5L16.5 9"
        stroke="#22C55E"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.15, duration: 0.3 }}
      />
    </svg>
  );
}

export function GpsRadarSweep({ active = true }) {
  return (
    <div className="relative w-7 h-7 rounded-full bg-indigo-500/15 border border-indigo-400/40 flex items-center justify-center overflow-hidden shrink-0">
      <span className="w-2 h-2 rounded-full bg-indigo-400" />
      {active && (
        <motion.span
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 2.8, ease: 'linear' }}
          className="absolute inset-0 rounded-full bg-gradient-to-tr from-transparent via-transparent to-violet-400/55"
        />
      )}
    </div>
  );
}

export function EscalationCountdown({ deadlineAt, escalatedAt, isTest, status }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (status !== 'active' || escalatedAt || isTest || !deadlineAt) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [status, escalatedAt, isTest, deadlineAt]);

  if (isTest) {
    return (
      <div className="px-3 py-2 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-xs text-cyan-200 flex items-center gap-2">
        <Clock className="w-4 h-4 shrink-0" />
        <span>Test Mode: escalation timer disabled</span>
      </div>
    );
  }

  if (escalatedAt) {
    return (
      <div className="px-3 py-2 rounded-xl bg-amber-500/20 border border-amber-400/45 text-xs text-amber-200 flex items-center gap-2 font-semibold">
        <Clock className="w-4 h-4 shrink-0 text-amber-300" />
        <span>Escalated to Secondary contacts at {new Date(escalatedAt).toLocaleTimeString()}</span>
      </div>
    );
  }

  if (status === 'acknowledged' || status === 'en_route') {
    return (
      <div className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200 flex items-center gap-2">
        <Clock className="w-4 h-4 shrink-0 text-emerald-300" />
        <span>Escalation timer stopped (responder acknowledged)</span>
      </div>
    );
  }

  if (status === 'active' && deadlineAt) {
    const remainingSec = Math.max(0, Math.ceil((deadlineAt - now) / 1000));
    return (
      <div className="px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-100 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-amber-300 shrink-0 animate-pulse" />
          <span>Escalates to Secondary contacts in</span>
        </span>
        <span className="font-mono font-bold text-sm text-amber-300">{remainingSec}s</span>
      </div>
    );
  }

  return null;
}

export function AlertTimeline({ events = [] }) {
  if (!events?.length) return null;
  return (
    <div className="space-y-2 pt-2 border-t border-slate-700/60" aria-label="Alert timeline">
      <div className="text-xs font-semibold text-slate-300">Alert Timeline</div>
      <div className="space-y-1.5">
        {events.map((ev, idx) => (
          <div key={idx} className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
              <span className="text-slate-200 truncate">{ev.label}</span>
            </div>
            <span className="font-mono text-[11px] text-slate-400 shrink-0">
              {new Date(ev.timestamp).toLocaleTimeString()}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
