import { useState } from 'react';
import { Check, Copy, ExternalLink, MessageSquare, WifiOff } from 'lucide-react';
import { buildSmsPayload } from '../lib/telemetry';

export default function OfflineBanner({
  isOffline,
  userName,
  lastValidLocation,
  contacts = [],
  offlineQueue = [],
  onUpdateSmsStatus,
}) {
  const [copiedId, setCopiedId] = useState(null);

  if (!isOffline && offlineQueue.length === 0) return null;

  const latestItem = offlineQueue[0];
  const loc = latestItem?.location || lastValidLocation;
  const ts = latestItem?.createdAt || loc?.timestamp || Date.now();
  const sms = buildSmsPayload(userName, loc, ts);
  const primaryPhone = contacts.find((c) => c.tier === 'PRIMARY')?.phone || contacts[0]?.phone || '';
  const smsHref = `sms:${encodeURIComponent(primaryPhone)}?body=${encodeURIComponent(sms.body)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sms.body);
      setCopiedId(latestItem?.clientAlertId || 'preview');
      if (latestItem) onUpdateSmsStatus(latestItem.clientAlertId, 'Prepared');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {}
  };

  return (
    <div
      role="region"
      aria-label="Offline Safety Mode"
      className="rounded-2xl border border-amber-500/50 bg-amber-950/50 p-4 space-y-3 shadow-lg"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
          <WifiOff className="w-5 h-5 shrink-0" />
          <span>INTERNET CONNECTION LOST / OFFLINE SAFETY MODE</span>
        </div>
        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40 text-[11px] font-semibold">
          SIMULATED SMS FALLBACK
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-200">
        <div>
          <span className="text-slate-400">Last-known coordinates:</span>{' '}
          <span className="font-mono">{sms.lat}, {sms.lng}</span>
        </div>
        <div>
          <span className="text-slate-400">Time:</span> {sms.timeStr}
        </div>
        <div className="sm:col-span-2 truncate">
          <span className="text-slate-400">Map link:</span>{' '}
          <a href={sms.mapLink} target="_blank" rel="noreferrer" className="text-blue-300 underline min-h-0">
            {sms.mapLink}
          </a>
        </div>
      </div>

      <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-700/70 text-xs text-slate-200 font-mono break-words">
        {sms.body}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          {copiedId ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          {copiedId ? 'Copied' : 'Copy SOS Text'}
        </button>

        <a
          href={smsHref}
          onClick={() => {
            if (latestItem) onUpdateSmsStatus(latestItem.clientAlertId, 'Composer opened');
          }}
          className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <MessageSquare className="w-4 h-4" />
          Open SMS App (SIMULATED)
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {offlineQueue.length > 0 && (
        <div className="pt-2 border-t border-amber-500/30 space-y-1">
          <div className="text-xs font-semibold text-amber-200">
            Queued Offline Alerts ({offlineQueue.length}) — will auto-sync on reconnect:
          </div>
          {offlineQueue.map((q) => (
            <div key={q.clientAlertId} className="flex items-center justify-between text-xs text-slate-300">
              <span className="font-mono truncate">{q.clientAlertId}</span>
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-amber-300">
                SIMULATED: {q.smsStatus || 'Queued'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
