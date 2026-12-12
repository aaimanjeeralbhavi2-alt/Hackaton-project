import { useEffect, useRef } from 'react';
import {
  AlertOctagon,
  HeartPulse,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Volume2,
} from 'lucide-react';
import { buildSmsPayload, triggerHaptic } from '../lib/telemetry';

function useLoudAlarm(active) {
  const ctxRef = useRef(null);
  const intervalRef = useRef(null);

  useEffect(() => {
    if (!active) return;

    let audioCtx = null;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        audioCtx = new AudioContext();
        ctxRef.current = audioCtx;
      }
    } catch {}

    const beep = () => {
      triggerHaptic([300, 150, 300]);
      if (!audioCtx) return;
      try {
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, audioCtx.currentTime);
        osc.frequency.setValueAtTime(660, audioCtx.currentTime + 0.25);
        gain.gain.setValueAtTime(0.35, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.5);
      } catch {}
    };

    beep();
    intervalRef.current = setInterval(beep, 1100);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      try {
        if (ctxRef.current) ctxRef.current.close();
      } catch {}
    };
  }, [active]);
}

/**
 * Full-screen "Are you OK?" 15s countdown with loud alarm, vibration, and large "I am OK" button.
 */
export function AreYouOkOverlay({ accidentState, onImOk }) {
  useLoudAlarm(Boolean(accidentState));

  if (!accidentState) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label="Possible accident detected"
      className="fixed inset-0 z-50 bg-red-950/95 flex flex-col items-center justify-between p-6 text-center text-white"
    >
      <div className="mt-4 space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/30 border border-red-400 text-xs font-bold uppercase tracking-wider">
          <Volume2 className="w-4 h-4 animate-pulse" />
          Possible Accident Detected
        </div>
        <h2 className="text-3xl font-black mt-2">Are you OK?</h2>
        <p className="text-sm text-red-100 max-w-sm">
          Impact and stillness detected. An SOS marked &ldquo;Possible accident, user not responding&rdquo; will trigger automatically if you do not respond.
        </p>
      </div>

      <div className="w-44 h-44 rounded-full bg-red-600/30 border-4 border-red-400 flex flex-col items-center justify-center shadow-[0_0_60px_rgba(239,68,68,0.6)]">
        <span className="text-6xl font-black font-mono">{accidentState.secondsLeft}</span>
        <span className="text-xs uppercase tracking-widest text-red-200 mt-1">seconds</span>
      </div>

      <button
        type="button"
        onClick={onImOk}
        className="w-full max-w-sm py-6 rounded-3xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-2xl font-black shadow-2xl flex items-center justify-center gap-3"
      >
        <ShieldCheck className="w-8 h-8" />
        I am OK
      </button>
    </div>
  );
}

/**
 * No-Internet Bystander Screen:
 * Keeps alarming and shows user's name, blood group, medical notes, last-known location,
 * one-tap Call buttons (contacts, 108, 112), and prefilled SMS labeled "Prepared, not sent".
 */
export function BystanderOfflineScreen({
  active,
  account,
  contacts = [],
  lastValidLocation,
  reason = 'Possible accident, user not responding',
  onDismiss,
}) {
  useLoudAlarm(active);

  if (!active) return null;

  const sms = buildSmsPayload(account?.name, lastValidLocation, Date.now());
  const fullSmsBody = `${sms.body} Reason: ${reason}.${
    account?.bloodGroup ? ` Blood: ${account.bloodGroup}.` : ''
  }${account?.medicalNotes ? ` Medical: ${account.medicalNotes}.` : ''}`;
  const primaryPhone = contacts.find((c) => c.tier === 'PRIMARY')?.phone || contacts[0]?.phone || '';
  const smsHref = `sms:${encodeURIComponent(primaryPhone)}?body=${encodeURIComponent(fullSmsBody)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Offline Bystander Emergency Screen"
      className="fixed inset-0 z-50 bg-[#070B19] overflow-y-auto p-4 sm:p-6 text-white"
    >
      <div className="max-w-lg mx-auto space-y-4 pb-10">
        <div className="p-4 rounded-2xl bg-red-600/25 border-2 border-red-500 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-red-300">
              <AlertOctagon className="w-4 h-4 animate-pulse" />
              No Internet — Bystander Help Screen
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px] font-bold">
              QUEUED FOR SYNC
            </span>
          </div>
          <h2 className="text-2xl font-black">{account?.name || 'SAFEguard User'}</h2>
          <p className="text-xs text-red-200">{reason}</p>
        </div>

        {/* Medical Info */}
        <div className="glass-card rounded-2xl p-4 space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
            <HeartPulse className="w-4 h-4" /> Medical Information
          </div>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="p-2.5 rounded-xl bg-slate-900/80">
              <div className="text-[11px] text-slate-400">Blood Group</div>
              <div className="font-bold text-white">{account?.bloodGroup || 'Not specified'}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-900/80">
              <div className="text-[11px] text-slate-400">Medical Notes</div>
              <div className="font-medium text-slate-200 text-xs">
                {account?.medicalNotes || 'None provided'}
              </div>
            </div>
          </div>
        </div>

        {/* Last-known Location */}
        <div className="glass-card rounded-2xl p-4 space-y-1 text-xs">
          <div className="font-semibold text-blue-300 flex items-center gap-1.5">
            <MapPin className="w-4 h-4" /> Last-Known Location
          </div>
          <div className="font-mono text-slate-100">
            {sms.lat}, {sms.lng} (at {sms.timeStr})
          </div>
        </div>

        {/* One-tap Call buttons for 108, 112, and contacts */}
        <div className="glass-card rounded-2xl p-4 space-y-2.5">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            One-Tap Emergency &amp; Contact Calls
          </div>
          <div className="grid grid-cols-2 gap-2">
            <a
              href="tel:108"
              className="py-3 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold flex items-center justify-center gap-2"
            >
              <Phone className="w-4 h-4" /> Call 108 (Ambulance)
            </a>
            <a
              href="tel:112"
              className="py-3 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold flex items-center justify-center gap-2"
            >
              <Phone className="w-4 h-4" /> Call 112 (Emergency)
            </a>
          </div>
          {contacts.map((c) => (
            <a
              key={c.id}
              href={`tel:${c.phone.replace(/\s+/g, '')}`}
              className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sm font-semibold flex items-center justify-between"
            >
              <span>
                Call {c.name} ({c.tier})
              </span>
              <span className="font-mono text-xs text-slate-300">{c.phone}</span>
            </a>
          ))}
        </div>

        {/* Prefilled SMS labeled "Prepared, not sent" */}
        <div className="glass-card rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-300">Offline SMS</span>
            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40 text-[11px] font-semibold">
              Prepared, not sent
            </span>
          </div>
          <div className="p-2.5 rounded-xl bg-slate-950/70 text-xs font-mono text-slate-300 break-words">
            {fullSmsBody}
          </div>
          <a
            href={smsHref}
            className="w-full py-3.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-bold flex items-center justify-center gap-2"
          >
            <MessageSquare className="w-4 h-4" /> Open Prefilled SMS App (Prepared, not sent)
          </a>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="w-full py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold"
        >
          Silence Alarm / I am safe
        </button>
      </div>
    </div>
  );
}
