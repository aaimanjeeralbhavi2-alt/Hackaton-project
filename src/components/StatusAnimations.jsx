import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Clock, Eye, ShieldOff } from 'lucide-react';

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

export function WhoSawMyLocationLog({ log = [] }) {
  return (
    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-700/70 space-y-2 text-xs" aria-label="Who saw my location">
      <div className="font-semibold text-blue-300 flex items-center gap-1.5">
        <Eye className="w-3.5 h-3.5" />
        Who Saw My Location (Only Visible to You)
      </div>
      {log.length === 0 ? (
        <div className="text-slate-400">No responder has viewed your live location yet.</div>
      ) : (
        <div className="space-y-1 max-h-28 overflow-y-auto">
          {[...log].reverse().map((entry, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2 text-slate-200">
              <span className="truncate">{entry.responderName}</span>
              <span className="font-mono text-[11px] text-slate-400 shrink-0">
                {new Date(entry.timestamp).toLocaleTimeString()}
              </span>
            </div>
          ))}
        </div>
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

export function WhoCanSeePanel({ activeAlert, activeJourney, contacts = [], onStopSharing }) {
  const isAlertSharing = Boolean(activeAlert?.sharingActive);
  const isJourneySharing = Boolean(activeJourney && (activeJourney.status === 'active' || activeJourney.status === 'grace'));

  const viewers = [];
  if (isAlertSharing) {
    for (const c of contacts) {
      if (c.tier === 'PRIMARY' || activeAlert.escalatedAt) {
        viewers.push({ id: c.id, name: c.name, role: c.tier });
      }
    }
    if (activeAlert.possibleAccident && !activeAlert.isTest) {
      viewers.push({ id: 'ambulance-108', name: 'Ambulance 108 (Simulated)', role: 'ACCIDENT ONLY' });
    }
  } else if (isJourneySharing) {
    const chosen = contacts.find((c) => c.id === activeJourney.contactId);
    if (chosen) {
      viewers.push({ id: chosen.id, name: chosen.name, role: `${chosen.tier} (Journey)` });
    } else {
      for (const c of contacts) {
        viewers.push({ id: c.id, name: c.name, role: `${c.tier} (Journey)` });
      }
    }
  }

  return (
    <div className="glass-card rounded-2xl p-4 space-y-3" aria-label="Who can see my location">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Eye className={`w-4 h-4 ${viewers.length ? 'text-rose-400' : 'text-emerald-400'}`} />
          <h3 className="text-sm font-semibold">Who Can See My Location</h3>
        </div>
        {isAlertSharing && onStopSharing && (
          <button
            type="button"
            onClick={() => onStopSharing(activeAlert.id)}
            className="px-3 py-1.5 rounded-xl bg-red-600/25 hover:bg-red-600/40 border border-red-500/50 text-red-200 text-xs font-semibold flex items-center gap-1.5 min-h-[36px]"
          >
            <ShieldOff className="w-3.5 h-3.5" /> Stop Sharing
          </button>
        )}
      </div>

      {viewers.length === 0 ? (
        <p className="text-xs text-slate-400">
          Nobody can see your live location right now. Sharing starts only when you trigger an SOS or Safe Journey.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {viewers.map((v) => (
            <span
              key={v.id}
              className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-xs text-slate-200"
            >
              {v.name} <span className="text-[10px] text-blue-300 font-semibold">({v.role})</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
