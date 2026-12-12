import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Compass, Info, Navigation, Plus, ShieldAlert, XCircle } from 'lucide-react';
import { apiRequest } from '../lib/api';

const PRESET_DESTINATIONS = [
  { name: 'Vidyanagar Home', coords: { lat: 15.3647, lng: 75.1240 } },
  { name: 'KIMS Hospital Gate', coords: { lat: 15.3616, lng: 75.1271 } },
  { name: 'Unkal Cross', coords: { lat: 15.3594, lng: 75.1297 } },
];

export default function JourneyView({
  activeJourney,
  contacts = [],
  token,
  simulateOffline,
  journeyNearDestination,
  onUpdated,
}) {
  const [destination, setDestination] = useState('Vidyanagar Home');
  const [destinationCoords, setDestinationCoords] = useState(PRESET_DESTINATIONS[0].coords);
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [contactId, setContactId] = useState(contacts[0]?.id || '');
  const [note, setNote] = useState('');
  const [optIn, setOptIn] = useState(false);
  const [shareMode, setShareMode] = useState('location_battery');
  const [isFollowMe, setIsFollowMe] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const handleStart = async (e) => {
    e.preventDefault();
    setError('');
    if (!isFollowMe && !optIn) {
      setError('Please check the explicit monitoring opt-in box to start Safe Journey.');
      return;
    }
    try {
      await apiRequest('/api/journeys', {
        method: 'POST',
        token,
        simulateOffline,
        body: {
          destination: destination.trim(),
          destinationCoords,
          durationSeconds: Math.max(15, Number(durationMinutes) * 60),
          contactId: contactId || contacts[0]?.id || null,
          note: note.trim(),
          optIn,
          shareMode,
          isFollowMe,
        },
      });
      onUpdated();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleExtend = async () => {
    if (!activeJourney) return;
    await apiRequest(`/api/journeys/${activeJourney.id}/extend`, {
      method: 'POST',
      token,
      simulateOffline,
      body: { extraSeconds: 600 },
    });
    onUpdated();
  };

  const handleArrive = async () => {
    if (!activeJourney) return;
    await apiRequest(`/api/journeys/${activeJourney.id}/arrive`, {
      method: 'POST',
      token,
      simulateOffline,
    });
    onUpdated();
  };

  const handleCancel = async () => {
    if (!activeJourney) return;
    await apiRequest(`/api/journeys/${activeJourney.id}/cancel`, {
      method: 'POST',
      token,
      simulateOffline,
    });
    onUpdated();
  };

  if (activeJourney) {
    const isGrace = activeJourney.status === 'grace';
    const targetMs = isGrace ? activeJourney.graceDeadlineAt : activeJourney.deadlineAt;
    const remainingSec = Math.max(0, Math.round((targetMs - now) / 1000));
    const totalSec = isGrace
      ? activeJourney.graceSeconds || 30
      : Math.max(1, Math.round((activeJourney.deadlineAt - activeJourney.createdAt) / 1000));
    const pct = Math.min(100, Math.max(0, (remainingSec / totalSec) * 100));
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;

    return (
      <div className="space-y-4">
        <div
          className={`rounded-2xl p-5 space-y-4 ${
            isGrace ? 'glass-card-danger' : 'glass-card'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                {activeJourney.isFollowMe ? 'Follow Me Live Share' : 'Safe Journey Check-In'}
              </span>
              <h2 className="text-xl font-bold mt-0.5">{activeJourney.destination}</h2>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                isGrace
                  ? 'bg-red-500/30 text-red-200 border border-red-400/50 animate-pulse'
                  : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              }`}
            >
              {isGrace ? 'GRACE PERIOD — CONFIRM NOW' : 'MONITORING ACTIVE'}
            </span>
          </div>

          {/* Countdown Ring */}
          <div className="flex flex-col items-center py-3">
            <div className="relative w-40 h-40 flex items-center justify-center">
              <svg className="w-40 h-40 -rotate-90" viewBox="0 0 120 120">
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke="rgba(148,163,184,0.2)"
                  strokeWidth="8"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="52"
                  fill="none"
                  stroke={isGrace ? '#EF4444' : '#3B82F6'}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 52}
                  strokeDashoffset={2 * Math.PI * 52 * (1 - pct / 100)}
                />
              </svg>
              <div className="absolute text-center">
                <div className="text-3xl font-bold font-mono">
                  {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                </div>
                <div className="text-[11px] text-slate-400">
                  {isGrace ? 'Grace left' : 'Remaining'}
                </div>
              </div>
            </div>
          </div>

          {journeyNearDestination && (
            <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-xs text-emerald-200 flex items-center justify-between gap-2">
              <span>You are within 100m of {activeJourney.destination}. Ready to confirm arrival?</span>
              <button
                type="button"
                onClick={handleArrive}
                className="px-3 py-2 rounded-lg bg-emerald-600 text-white font-semibold shrink-0"
              >
                Confirm
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={handleArrive}
              className="px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" /> Confirm Arrival
            </button>

            {!activeJourney.isFollowMe && (
              <button
                type="button"
                onClick={handleExtend}
                className="px-4 py-3 rounded-xl bg-blue-600/25 hover:bg-blue-600/40 border border-blue-500/40 text-blue-200 font-semibold text-sm flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" /> Add 10 min
              </button>
            )}

            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2"
            >
              <XCircle className="w-4 h-4" /> Cancel
            </button>
          </div>

          <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-xs text-slate-400 flex items-start gap-2">
            <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <span>
              Server-side deadline is stored: even if this tab is closed, missed check-ins escalate automatically after the grace period. Note: background browser GPS updates pause if the browser is suspended; a native app is required for continuous background GPS.
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleStart} className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-blue-400" />
          <h2 className="text-lg font-semibold">Safe Journey &amp; Follow Me</h2>
        </div>
        <div className="flex rounded-xl bg-slate-900 p-1 border border-slate-700">
          <button
            type="button"
            onClick={() => setIsFollowMe(false)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] ${
              !isFollowMe ? 'bg-blue-600 text-white' : 'text-slate-400'
            }`}
          >
            Safe Journey
          </button>
          <button
            type="button"
            onClick={() => setIsFollowMe(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] ${
              isFollowMe ? 'bg-blue-600 text-white' : 'text-slate-400'
            }`}
          >
            Follow Me
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-400">
        {isFollowMe
          ? 'Follow Me shares your live journey with trusted contacts without raising an SOS. It ends when you confirm arrival.'
          : 'Safe Journey sets a server-side arrival deadline. If you miss check-in and the grace period expires, an SOS alert triggers automatically.'}
      </p>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {PRESET_DESTINATIONS.map((p) => (
          <button
            key={p.name}
            type="button"
            onClick={() => {
              setDestination(p.name);
              setDestinationCoords(p.coords);
            }}
            className="px-3 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 border border-slate-700 min-h-[36px]"
          >
            <Navigation className="w-3 h-3 inline mr-1 text-blue-400" />
            {p.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block text-xs text-slate-300 space-y-1">
          <span>Destination</span>
          <input
            type="text"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
          />
        </label>

        <label className="block text-xs text-slate-300 space-y-1">
          <span>Expected Duration (minutes)</span>
          <input
            type="number"
            min={1}
            max={240}
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(e.target.value)}
            className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
          />
        </label>

        <label className="block text-xs text-slate-300 space-y-1">
          <span>Notify Contact</span>
          <select
            value={contactId}
            onChange={(e) => setContactId(e.target.value)}
            className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
          >
            {contacts.length === 0 && <option value="">No contacts assigned</option>}
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.tier})
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs text-slate-300 space-y-1">
          <span>If Check-In Missed, Share:</span>
          <select
            value={shareMode}
            onChange={(e) => setShareMode(e.target.value)}
            className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
          >
            <option value="location_battery">Location &amp; Battery Only</option>
            <option value="location_battery_route">Location, Battery &amp; Route Trail</option>
          </select>
        </label>
      </div>

      <label className="block text-xs text-slate-300 space-y-1">
        <span>Optional Note (e.g. cab plate, route)</span>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Auto-rickshaw KA-25..."
          className="w-full min-h-[48px] px-3 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white"
        />
      </label>

      {!isFollowMe && (
        <label className="flex items-start gap-3 p-3 rounded-xl bg-slate-900/70 border border-slate-700/80 cursor-pointer">
          <input
            type="checkbox"
            checked={optIn}
            onChange={(e) => setOptIn(e.target.checked)}
            className="mt-1 w-5 h-5 rounded accent-blue-500"
          />
          <span className="text-xs text-slate-300">
            I explicitly opt in to Safe Journey monitoring. If I do not confirm arrival before the deadline and grace period, SAFEguard will trigger an SOS alert with my latest valid location. (Browser background GPS pauses if suspended.)
          </span>
        </label>
      )}

      <button
        type="submit"
        className="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center justify-center gap-2"
      >
        <Clock className="w-4 h-4" />
        {isFollowMe ? 'Start Follow Me Share' : 'Start Safe Journey'}
      </button>
    </form>
  );
}
