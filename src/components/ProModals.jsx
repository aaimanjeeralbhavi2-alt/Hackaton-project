import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Hand, Lock, MapPin, Phone, PhoneOff, Shield, Users, X } from 'lucide-react';
import { triggerHaptic } from '../lib/telemetry';

/**
 * 5B.1 Hold Until Safe:
 * Press and hold while feeling unsafe. On release (or interrupted touch),
 * user has 10s to enter their 4-digit PIN, otherwise a normal SOS starts.
 */
export function HoldUntilSafeButton({ onTriggerSos, expectedPin = '1234', disabled }) {
  const [holding, setHolding] = useState(false);
  const [pinWindowSec, setPinWindowSec] = useState(null);
  const [pinInput, setPinInput] = useState('');
  const [pinErr, setPinErr] = useState('');
  const timerRef = useRef(null);

  const startHold = (e) => {
    if (disabled || pinWindowSec !== null) return;
    e.preventDefault();
    setHolding(true);
    triggerHaptic([30]);
  };

  const releaseHold = () => {
    if (!holding) return;
    setHolding(false);
    setPinInput('');
    setPinErr('');
    setPinWindowSec(10);
  };

  useEffect(() => {
    if (pinWindowSec === null) return;
    if (pinWindowSec <= 0) {
      setPinWindowSec(null);
      onTriggerSos({ source: 'hold_until_safe' });
      return;
    }
    timerRef.current = setTimeout(() => setPinWindowSec((s) => (s === null ? null : s - 1)), 1000);
    return () => clearTimeout(timerRef.current);
  }, [pinWindowSec, onTriggerSos]);

  const handleVerifyPin = (e) => {
    e.preventDefault();
    if (pinInput === expectedPin) {
      clearTimeout(timerRef.current);
      setPinWindowSec(null);
      setPinInput('');
      triggerHaptic([40]);
    } else {
      setPinErr('Incorrect PIN');
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onPointerDown={startHold}
        onPointerUp={releaseHold}
        onPointerCancel={releaseHold}
        onPointerLeave={releaseHold}
        className={`w-full py-3.5 px-4 rounded-2xl border font-semibold text-sm flex items-center justify-center gap-2 select-none touch-none transition ${
          holding
            ? 'bg-blue-600 border-blue-400 text-white scale-[0.98]'
            : 'bg-slate-900/80 hover:bg-slate-800 border-slate-700 text-slate-200'
        }`}
      >
        <Hand className="w-4 h-4 text-blue-400" />
        {holding ? 'Holding... Release when safe' : 'Hold Until Safe (10s PIN on release)'}
      </button>

      {pinWindowSec !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form onSubmit={handleVerifyPin} className="glass-card rounded-2xl p-5 w-full max-w-sm space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Enter PIN to Cancel SOS</h3>
              <span className="px-2.5 py-1 rounded-full bg-red-500/20 text-red-300 font-mono font-bold text-sm">
                {pinWindowSec}s
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Button released. Enter your 4-digit safety PIN within {pinWindowSec}s, or SOS will trigger automatically.
            </p>
            {pinErr && <div className="text-xs text-red-400">{pinErr}</div>}
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter 4-digit PIN (default 1234)"
              className="w-full min-h-[48px] px-4 rounded-xl bg-slate-900 border border-slate-700 text-center text-xl tracking-[0.5em] text-white"
            />
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm"
            >
              I Am Safe (Verify PIN)
            </button>
          </form>
        </div>
      )}
    </>
  );
}

/**
 * 5B.2 PIN Modal to end active alert (supports normal PIN & Duress PIN)
 */
export function ResolvePinModal({ isOpen, onClose, onSubmit, hasPin }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSubmit(pin);
      setPin('');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <form onSubmit={handleSubmit} className="glass-card rounded-2xl p-5 w-full max-w-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Lock className="w-5 h-5 text-emerald-400" /> Confirm I Am Safe
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-2 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-400">
          {hasPin
            ? 'Enter your 4-digit safety PIN to end the active SOS. (Entering your Duress PIN appears to stop the alert while keeping live tracking active for responders.)'
            : 'Confirm you are safe to resolve this alert.'}
        </p>

        {error && (
          <div role="alert" className="p-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-xs text-red-200">
            {error}
          </div>
        )}

        {hasPin && (
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="4-digit PIN"
            className="w-full min-h-[48px] px-4 rounded-xl bg-slate-900 border border-slate-700 text-center text-xl tracking-[0.5em] text-white"
          />
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl bg-slate-800 text-slate-300 text-sm font-semibold"
          >
            Back
          </button>
          <button
            type="submit"
            disabled={busy}
            className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
          >
            {busy ? 'Verifying...' : 'Confirm Safe'}
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * 5B.6 Fake Call Screen (clearly simulated)
 */
export function FakeCallOverlay({ callerName = 'Mom', active, onClose }) {
  const [answered, setAnswered] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!active) {
      setAnswered(false);
      setElapsed(0);
      return;
    }
    triggerHaptic([300, 200, 300]);
  }, [active]);

  useEffect(() => {
    if (!active || !answered) return;
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [active, answered]);

  if (!active) return null;

  const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const secs = String(elapsed % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 bg-gradient-to-b from-slate-900 via-slate-950 to-black flex flex-col items-center justify-between py-12 px-6 text-white">
      <div className="text-center space-y-2">
        <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-semibold">
          SIMULATED FAKE CALL
        </span>
        <div className="text-3xl font-bold mt-4">{callerName}</div>
        <div className="text-sm text-slate-400">
          {answered ? `Connected • ${mins}:${secs}` : 'Incoming voice call...'}
        </div>
      </div>

      <div className="w-28 h-28 rounded-full bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-4xl font-bold text-blue-300">
        {callerName.slice(0, 1).toUpperCase()}
      </div>

      <div className="flex items-center justify-center gap-12 w-full max-w-xs">
        <button
          type="button"
          onClick={onClose}
          aria-label="Decline or end fake call"
          className="w-16 h-16 rounded-full bg-red-600 hover:bg-red-500 flex items-center justify-center shadow-lg"
        >
          <PhoneOff className="w-7 h-7" />
        </button>

        {!answered && (
          <button
            type="button"
            onClick={() => setAnswered(true)}
            aria-label="Answer fake call"
            className="w-16 h-16 rounded-full bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center shadow-lg"
          >
            <Phone className="w-7 h-7" />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * 5C First-run Onboarding (3 short steps)
 */
export function OnboardingModal({ isOpen, onComplete, onRequestGps }) {
  const [step, setStep] = useState(0);
  if (!isOpen) return null;

  const steps = [
    {
      icon: Shield,
      title: '1. One-Handed Emergency SOS',
      body: 'Tap SOS for a 5-second countdown with a large Cancel button. Nothing is sent if you cancel. All dispatch & SMS in this demo are simulated.',
    },
    {
      icon: Users,
      title: '2. Tiered Trusted Responders',
      body: 'Primary contacts are notified first. If unanswered within the escalation window, Secondary contacts are notified automatically.',
    },
    {
      icon: MapPin,
      title: '3. Location Permission (Optional for Demo)',
      body: 'SAFEguard only uses GPS when an SOS or Safe Journey is active. You can use Real GPS or the Hubballi Simulated Route.',
      actionLabel: 'Allow Real GPS',
      onAction: onRequestGps,
    },
  ];

  const current = steps[step];
  const Icon = current.icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="glass-card rounded-2xl p-6 w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-blue-400">
            Step {step + 1} of {steps.length}
          </span>
          <button type="button" onClick={onComplete} className="text-xs text-slate-400 hover:text-white min-h-0">
            Skip
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center shrink-0">
            <Icon className="w-6 h-6 text-blue-400" />
          </div>
          <h3 className="text-lg font-bold">{current.title}</h3>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">{current.body}</p>

        {current.actionLabel && (
          <button
            type="button"
            onClick={current.onAction}
            className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-sm font-semibold text-blue-300"
          >
            {current.actionLabel}
          </button>
        )}

        <div className="flex items-center justify-between gap-2 pt-2">
          <div className="flex gap-1.5">
            {steps.map((_, i) => (
              <span
                key={i}
                className={`h-2 rounded-full transition-all ${
                  i === step ? 'w-6 bg-blue-500' : 'w-2 bg-slate-700'
                }`}
              />
            ))}
          </div>

          {step < steps.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={onComplete}
              className="px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" /> Get Started
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
