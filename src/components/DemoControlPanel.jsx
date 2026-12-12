import { useState } from 'react';
import {
  AlertOctagon,
  Clock,
  Compass,
  RefreshCw,
  RotateCcw,
  Sliders,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiRequest } from '../lib/api';

export default function DemoControlPanel({
  token,
  config,
  activeJourney,
  simulateOffline,
  setSimulateOffline,
  simulateGpsLoss,
  setSimulateGpsLoss,
  gpsMode,
  setGpsMode,
  onSimulateAccident,
  onUpdated,
}) {
  const [statusMsg, setStatusMsg] = useState('');

  const flash = (msg) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(''), 3000);
  };

  const toggleDemoTimers = async () => {
    const nextDemoMode = !config?.demoMode;
    await apiRequest('/api/demo/config', {
      method: 'PATCH',
      token,
      simulateOffline,
      body: { demoMode: nextDemoMode, demoEscalationWindowSeconds: 15 },
    });
    onUpdated();
    flash(nextDemoMode ? 'Short 15s escalation timer enabled' : 'Standard 60s escalation timer restored');
  };

  const triggerNearbyUser = async () => {
    await apiRequest('/api/demo/trigger-nearby-user', {
      method: 'POST',
      token,
      simulateOffline,
      body: { userId: 'ravi' },
    });
    onUpdated();
    flash('Triggered nearby SOS from Ravi Kumar (within 150m)');
  };

  const expireJourney = async (skipGrace) => {
    if (!activeJourney) return;
    await apiRequest('/api/demo/expire-journey', {
      method: 'POST',
      token,
      simulateOffline,
      body: { journeyId: activeJourney.id, skipGrace },
    });
    onUpdated();
    flash(skipGrace ? 'Journey expired + grace skipped -> SOS triggered' : 'Journey deadline expired -> Grace period started');
  };

  const resetAll = async () => {
    await apiRequest('/api/demo/reset', {
      method: 'POST',
      token,
      simulateOffline: false,
    });
    setSimulateOffline(false);
    setSimulateGpsLoss(false);
    onUpdated();
    flash('All demo data reset to seeded defaults');
  };

  return (
    <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4 border-purple-500/30">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Sliders className="w-5 h-5 text-purple-400" />
          <h2 className="text-lg font-semibold">Demo Control Panel</h2>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/40 text-xs font-semibold">
          JUDGE / DEMO TOOLS
        </span>
      </div>

      {statusMsg && (
        <div className="p-2.5 rounded-xl bg-blue-500/20 border border-blue-500/40 text-xs text-blue-200">
          {statusMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setSimulateOffline((v) => !v)}
          className={`px-4 py-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 ${
            simulateOffline
              ? 'bg-amber-600/30 border-amber-400 text-amber-200'
              : 'bg-slate-900 border-slate-700 text-slate-200'
          }`}
        >
          {simulateOffline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
          {simulateOffline ? 'Restore Network Connection' : 'Simulate Network Loss'}
        </button>

        <button
          type="button"
          onClick={() => setSimulateGpsLoss((v) => !v)}
          className={`px-4 py-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 ${
            simulateGpsLoss
              ? 'bg-amber-600/30 border-amber-400 text-amber-200'
              : 'bg-slate-900 border-slate-700 text-slate-200'
          }`}
        >
          <Compass className="w-4 h-4" />
          {simulateGpsLoss ? 'Restore GPS Fix' : 'Simulate GPS Loss'}
        </button>

        <button
          type="button"
          onClick={() => setGpsMode((m) => (m === 'simulated' ? 'real' : 'simulated'))}
          className="px-4 py-3 rounded-xl text-xs font-semibold border bg-slate-900 border-slate-700 text-slate-200 flex items-center justify-center gap-2"
        >
          <RefreshCw className="w-4 h-4 text-blue-400" />
          Location Source: {gpsMode === 'simulated' ? 'Hubballi Simulated Route' : 'Real Device GPS'}
        </button>

        <button
          type="button"
          onClick={toggleDemoTimers}
          className={`px-4 py-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 ${
            config?.demoMode
              ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200'
              : 'bg-slate-900 border-slate-700 text-slate-200'
          }`}
        >
          <Clock className="w-4 h-4" />
          Escalation Timer: {config?.demoMode ? `${config.demoEscalationWindowSeconds}s (Demo)` : `${config?.escalationWindowSeconds || 60}s (Default)`}
        </button>

        <button
          type="button"
          onClick={triggerNearbyUser}
          className="px-4 py-3 rounded-xl text-xs font-semibold border bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200 flex items-center justify-center gap-2"
        >
          <UserPlus className="w-4 h-4 text-red-400" />
          Trigger Second Nearby User (Ravi)
        </button>

        <button
          type="button"
          disabled={!activeJourney}
          onClick={() => expireJourney(true)}
          className="px-4 py-3 rounded-xl text-xs font-semibold border bg-slate-900 hover:bg-slate-800 disabled:opacity-40 border-slate-700 text-slate-200 flex items-center justify-center gap-2"
        >
          <Clock className="w-4 h-4 text-amber-400" />
          Force Journey Expiry &rarr; SOS
        </button>

        {onSimulateAccident && (
          <button
            type="button"
            onClick={onSimulateAccident}
            className="sm:col-span-2 px-4 py-3 rounded-xl text-xs font-semibold border bg-red-600/20 hover:bg-red-600/35 border-red-500/50 text-red-200 flex items-center justify-center gap-2"
          >
            <AlertOctagon className="w-4 h-4 text-red-400" />
            Simulate Accident (Impact + Stillness &rarr; 15s Alarm)
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={resetAll}
        className="w-full py-3 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-200 text-xs font-semibold flex items-center justify-center gap-2"
      >
        <RotateCcw className="w-4 h-4" />
        Reset All Demo Data
      </button>
    </div>
  );
}
