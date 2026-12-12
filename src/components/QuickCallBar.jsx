import { useState } from 'react';
import { Phone, PhoneCall, PhoneOff, ShieldAlert, X } from 'lucide-react';

export default function QuickCallBar({ contacts = [], demoMode = false, onOpenContacts }) {
  const [confirmTarget, setConfirmTarget] = useState(null); // { name, phone, isEmergency112 }
  const [simulated112Active, setSimulated112Active] = useState(false);

  const callTargets = [
    { id: 'emg-112', name: '112 India', phone: '112', isEmergency112: true },
    ...contacts.slice(0, 3).map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      isEmergency112: false,
    })),
  ];

  return (
    <>
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Phone className="w-4 h-4 text-emerald-400" />
            Quick Call — Close Ones &amp; 112
          </h3>
          {onOpenContacts && (
            <button
              type="button"
              onClick={onOpenContacts}
              className="text-xs text-blue-400 hover:text-blue-300 min-h-0"
            >
              Manage
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {callTargets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setConfirmTarget(t)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition active:scale-95 ${
                t.isEmergency112
                  ? 'bg-gradient-to-r from-red-500 to-pink-600 border-rose-300/40 text-white shadow-[0_0_16px_rgba(244,63,94,0.3)]'
                  : 'bg-gradient-to-r from-emerald-600 to-teal-500 border-teal-300/35 text-white shadow-[0_0_14px_rgba(20,184,166,0.28)]'
              }`}
            >
              <PhoneCall className="w-3.5 h-3.5 shrink-0" />
              <span>{t.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Confirmation Dialog (Never auto-dials) */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="glass-card rounded-2xl p-5 w-full max-w-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-amber-400" /> Confirm Call
              </h3>
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                aria-label="Close"
                className="p-2 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-sm text-slate-300">
              {confirmTarget.isEmergency112 && demoMode ? (
                <>
                  Demo Mode is active: confirming will launch a <strong>SIMULATED 112 Emergency Call</strong> (never dials real emergency services).
                </>
              ) : (
                <>
                  Call <strong>{confirmTarget.name}</strong> ({confirmTarget.phone})?
                </>
              )}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="flex-1 py-3 rounded-xl bg-slate-800 text-slate-300 text-sm font-semibold"
              >
                Cancel
              </button>

              {confirmTarget.isEmergency112 && demoMode ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmTarget(null);
                    setSimulated112Active(true);
                  }}
                  className="flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold"
                >
                  Simulate 112 Call
                </button>
              ) : (
                <a
                  href={`tel:${confirmTarget.phone.replace(/\s+/g, '')}`}
                  onClick={() => setConfirmTarget(null)}
                  className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
                >
                  <Phone className="w-4 h-4" /> Call Now
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Simulated 112 Call Screen in Demo Mode */}
      {simulated112Active && (
        <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col items-center justify-between py-14 px-6 text-white">
          <div className="text-center space-y-2">
            <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-semibold">
              SIMULATED 112 CALL (DEMO MODE)
            </span>
            <div className="text-4xl font-bold mt-4">112 India</div>
            <div className="text-sm text-slate-400">Simulated Emergency Dispatch — Not a real call</div>
          </div>

          <button
            type="button"
            onClick={() => setSimulated112Active(false)}
            className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center shadow-lg"
            aria-label="End simulated 112 call"
          >
            <PhoneOff className="w-7 h-7" />
          </button>
        </div>
      )}
    </>
  );
}
