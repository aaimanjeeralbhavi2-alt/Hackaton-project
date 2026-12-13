import { useState } from 'react';
import {
  AlertOctagon,
  Battery,
  CheckCircle2,
  Clock,
  CloudSun,
  ExternalLink,
  Navigation,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Users,
  Volume2,
} from 'lucide-react';
import LiveMap from './LiveMap';
import { ActionButton } from './ActionButton';
import { AlertStatusProgression, AlertTimeline, EscalationCountdown } from './StatusAnimations';
import { formatEta, formatTimeAgo } from '../lib/telemetry';
import { useResponderAlarm } from '../hooks/useResponderAlarm';

export default function ResponderView({
  account,
  alerts = [],
  incidents = [],
  journeys = [],
  isOffline,
  onAction,
}) {
  const [selectedAlertId, setSelectedAlertId] = useState(null);
  const {
    alarmAlert,
    soundEnabled,
    notifPermission,
    enableAlertSound,
    stopAlarm,
  } = useResponderAlarm(alerts);

  const handleResponderAction = async (alertId, action) => {
    if (action === 'acknowledge' || action === 'resolve') {
      if (alarmAlert?.id === alertId) {
        stopAlarm();
      }
    }
    await onAction(alertId, action);
  };

  const openAlerts = alerts.filter((a) => a.status !== 'resolved' && a.status !== 'cancelled');
  const selectedAlert =
    alerts.find((a) => a.id === selectedAlertId) || openAlerts[0] || alerts[0] || null;

  const selectedIncident = selectedAlert?.incidentId
    ? incidents.find((i) => i.id === selectedAlert.incidentId)
    : null;

  const mapMarkers = openAlerts
    .filter((a) => a.location)
    .map((a) => ({
      id: a.id,
      label: `${a.userName} (${a.status.toUpperCase()})`,
      location: a.location,
      color: a.underDuress ? '#F59E0B' : '#EF4444',
    }));

  const responderMarkers = account?.responderLocation
    ? [{ id: account.id, label: `You (${account.name})`, location: account.responderLocation }]
    : [];

  const isAmbulance = account?.role === 'ambulance';

  return (
    <div className="space-y-5">
      {/* Full-Screen Emergency Warning Overlay */}
      {alarmAlert && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="responder-alarm-title"
          className="fixed inset-0 z-50 bg-red-950/95 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-slate-950/90 border-2 border-red-500 p-6 text-center space-y-5 shadow-[0_0_60px_rgba(239,68,68,0.55)]">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-red-600/30 border border-red-400/60 flex items-center justify-center animate-pulse">
              <AlertOctagon className="w-9 h-9 text-red-400" />
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <span className="px-3 py-1 rounded-full bg-red-600 text-white text-xs font-extrabold uppercase tracking-wider">
                  {alarmAlert.escalatedAt ? 'Escalated Emergency' : 'Emergency Alert'}
                </span>
                {alarmAlert.underDuress && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 text-xs font-extrabold uppercase">
                    Under Duress
                  </span>
                )}
              </div>

              <h2 id="responder-alarm-title" className="text-3xl font-extrabold text-white break-words">
                {alarmAlert.userName}
              </h2>

              <p className="text-sm text-red-100">
                {alarmAlert.possibleAccident
                  ? 'Possible accident detected — immediate response needed.'
                  : 'Triggered an SOS emergency alert.'}
              </p>

              {alarmAlert.location?.lat && alarmAlert.location?.lng && (
                <p className="text-xs text-slate-300 font-mono">
                  {alarmAlert.location.lat.toFixed(4)}, {alarmAlert.location.lng.toFixed(4)}
                </p>
              )}
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setSelectedAlertId(alarmAlert.id);
                  handleResponderAction(alarmAlert.id, 'acknowledge');
                }}
                className="w-full min-h-[56px] px-5 py-3.5 rounded-2xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white text-base font-extrabold shadow-lg shadow-red-600/40 flex items-center justify-center gap-2 transition active:scale-[0.98]"
              >
                <ShieldAlert className="w-5 h-5" />
                Acknowledge
              </button>

              {!soundEnabled && (
                <button
                  type="button"
                  onClick={enableAlertSound}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-bold flex items-center justify-center gap-2"
                >
                  <Volume2 className="w-4 h-4" />
                  Enable alert sound
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Alert Sound & Notification Bar */}
      <div className="glass-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="text-xs text-slate-300">
          <div className="font-semibold text-white">Responder Alarm &amp; Notifications</div>
          <div className="text-slate-400 mt-0.5">
            {soundEnabled
              ? 'Alert sound active for new & escalated alerts.'
              : 'Tap to allow loud alarm audio on this device.'}
            {notifPermission === 'granted' && ' • Background alerts enabled'}
          </div>
        </div>
        <button
          type="button"
          onClick={enableAlertSound}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold border flex items-center gap-2 transition ${
            soundEnabled
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/60 text-amber-200 animate-pulse'
          }`}
        >
          <Volume2 className="w-4 h-4" />
          {soundEnabled ? 'Alert sound enabled' : 'Enable alert sound'}
        </button>
      </div>
      {isAmbulance && (
        <div className="p-4 rounded-2xl bg-red-600/20 border border-red-500/50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-red-300">
              Simulated Ambulance (108) Dispatcher View
            </div>
            <div className="text-xs text-slate-300 mt-0.5">
              Scoped strictly to active accident incidents. Access revokes automatically on resolution.
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40 text-[11px] font-semibold">
            SIMULATED DISPATCH
          </span>
        </div>
      )}

      {/* Header summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="glass-card rounded-2xl p-3.5">
          <div className="text-xs text-slate-400">Active Alerts</div>
          <div className="text-2xl font-bold text-red-400 mt-0.5">{openAlerts.length}</div>
        </div>
        <div className="glass-card rounded-2xl p-3.5">
          <div className="text-xs text-slate-400">Open Incidents</div>
          <div className="text-2xl font-bold text-amber-400 mt-0.5">
            {incidents.filter((i) => i.status === 'open').length}
          </div>
        </div>
        <div className="glass-card rounded-2xl p-3.5 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-400">Monitored Journeys</div>
          <div className="text-2xl font-bold text-blue-400 mt-0.5">{journeys.length}</div>
        </div>
      </div>

      {/* Monitored Journeys (including Lost Contact state) */}
      {journeys.length > 0 && (
        <div className="glass-card rounded-2xl p-4 space-y-2.5">
          <h3 className="text-sm font-semibold text-slate-200">Active Safe Journeys &amp; Follow Me</h3>
          <div className="space-y-2">
            {journeys.map((j) => (
              <div
                key={j.id}
                className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  j.lostContact
                    ? 'bg-amber-950/50 border-amber-500/50 text-amber-100'
                    : 'bg-slate-900/70 border-slate-700/60 text-slate-200'
                }`}
              >
                <div>
                  <div className="font-semibold">
                    {j.userName} &rarr; {j.destination}
                  </div>
                  <div className="text-slate-400 mt-0.5">
                    {j.lastLocation?.lat
                      ? `Last location: ${j.lastLocation.lat.toFixed(4)}, ${j.lastLocation.lng.toFixed(4)}`
                      : 'Location unavailable'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {j.lostContact && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-500/25 text-amber-300 border border-amber-400/50 font-bold">
                      Lost contact
                    </span>
                  )}
                  <span className="uppercase font-semibold text-blue-300">{j.status}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Incident Map */}
      <div className="glass-card rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Radio className="w-4 h-4 text-red-400" />
            Authorized Incident Map
          </h2>
          {selectedIncident && selectedIncident.memberCount > 1 && (
            <span className="px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-semibold flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              Grouped Incident ({selectedIncident.memberCount} authorized)
            </span>
          )}
        </div>

        <LiveMap
          markers={mapMarkers}
          trail={selectedAlert?.trail || []}
          incidentPoint={selectedIncident?.representativePoint || null}
          responderMarkers={responderMarkers}
          isOffline={isOffline}
        />
      </div>

      {/* Alert List & Detail */}
      {alerts.length === 0 ? (
        <div className="glass-card rounded-2xl p-8 text-center space-y-2">
          <ShieldCheck className="w-10 h-10 text-emerald-400 mx-auto" />
          <div className="font-semibold text-slate-200">No Authorized Alerts</div>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            You will only see alerts from users who listed you as a trusted contact (and secondary alerts only after escalation).
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Alert List */}
          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-slate-300">Incoming Alerts</h3>
            {alerts.map((a) => {
              const myResp = a.responderStatuses?.find((r) => r.responderId === account?.id);
              const isSelected = selectedAlert?.id === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setSelectedAlertId(a.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition ${
                    isSelected
                      ? 'bg-slate-800/90 border-blue-500'
                      : 'bg-slate-900/70 border-slate-700/60 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-white">{a.userName}</span>
                      {a.isTest && (
                        <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[10px] font-bold">
                          TEST
                        </span>
                      )}
                      {a.underDuress && (
                        <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold animate-pulse">
                          UNDER DURESS
                        </span>
                      )}
                      {a.escalatedAt && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-semibold">
                          ESCALATED
                        </span>
                      )}
                    </div>
                    <span className="text-xs uppercase font-bold text-slate-300">{a.status}</span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span>Triggered {formatTimeAgo(a.activatedAt || a.createdAt)}</span>
                    {myResp?.distanceMeters !== null && myResp?.distanceMeters !== undefined && (
                      <span className="text-blue-300">
                        {myResp.distanceMeters}m • {formatEta(myResp.etaSeconds)}
                      </span>
                    )}
                    {a.battery?.level !== null && a.battery?.level !== undefined && (
                      <span className="inline-flex items-center gap-1">
                        <Battery className="w-3.5 h-3.5" /> {a.battery.level}% ({a.battery.source})
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Alert Detail */}
          {selectedAlert && (
            <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4 h-fit">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-400">Alert Detail</div>
                  <h3 className="text-lg font-bold">{selectedAlert.userName}</h3>
                </div>
                <span className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-semibold uppercase">
                  {selectedAlert.status}
                </span>
              </div>

              {selectedAlert.possibleAccident && (
                <div className="p-3.5 rounded-xl bg-red-600/25 border border-red-500 text-xs text-red-100 space-y-1.5">
                  <div className="font-bold text-sm">
                    {selectedAlert.userName} — Possible accident
                  </div>
                  <div>{selectedAlert.reason || 'Possible accident, user not responding'}</div>
                  <div className="text-red-200/90">
                    Time: {new Date(selectedAlert.activatedAt || selectedAlert.createdAt).toLocaleTimeString()}
                    {selectedAlert.location?.lat
                      ? ` • ${selectedAlert.location.lat.toFixed(5)}, ${selectedAlert.location.lng.toFixed(5)} (±${selectedAlert.location.accuracy ?? '?'}m)`
                      : ''}
                  </div>
                  <div className="text-[11px] text-amber-200">
                    SMS Notification Delivery: SIMULATED
                  </div>
                </div>
              )}

              {selectedAlert.medicalInfo && (
                <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs space-y-1">
                  <div className="font-semibold text-rose-200">Patient Medical Info (Active Incident Only)</div>
                  <div className="text-slate-200">
                    <strong>Blood Group:</strong> {selectedAlert.medicalInfo.bloodGroup || 'Not specified'}
                  </div>
                  <div className="text-slate-200">
                    <strong>Medical Notes:</strong> {selectedAlert.medicalInfo.medicalNotes || 'None provided'}
                  </div>
                </div>
              )}

              {selectedAlert.simulatedDispatch?.length > 0 && (
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700/70 space-y-1.5 text-xs">
                  <div className="font-semibold text-amber-300">Simulated Emergency Dispatch</div>
                  {selectedAlert.simulatedDispatch.map((d, i) => (
                    <div key={i} className="flex items-center justify-between text-slate-300">
                      <span>{d.service}</span>
                      <span className="text-[11px] text-amber-200">
                        {d.status} • {new Date(d.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {selectedAlert.underDuress && (
                <div className="p-3 rounded-xl bg-red-600/25 border border-red-500 text-xs text-red-100 flex items-center gap-2 font-semibold">
                  <AlertOctagon className="w-5 h-5 text-red-400 shrink-0" />
                  User entered their Duress PIN! Their screen appears stopped, but live tracking remains active.
                </div>
              )}

              {!selectedAlert.sharingActive && (
                <div className="p-3 rounded-xl bg-slate-800 border border-slate-700 text-xs text-slate-300">
                  Live location sharing has stopped for this alert.
                </div>
              )}

              {/* 5D Easy Tracking: Weather + Battery + Open in Maps (only while authorized & active) */}
              {selectedAlert.sharingActive &&
                selectedAlert.status !== 'resolved' &&
                selectedAlert.status !== 'cancelled' && (
                  <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3 text-slate-300">
                      <span className="inline-flex items-center gap-1">
                        <CloudSun className="w-4 h-4 text-amber-300" />
                        {selectedAlert.weather
                          ? `${selectedAlert.weather.temperatureC}°C • ${selectedAlert.weather.condition}`
                          : 'Weather: Unavailable'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Battery className="w-4 h-4 text-emerald-400" />
                        {selectedAlert.battery?.level !== null && selectedAlert.battery?.level !== undefined
                          ? `${selectedAlert.battery.level}%`
                          : 'Unavailable'}
                      </span>
                    </div>

                    {selectedAlert.location?.lat && selectedAlert.location?.lng && (
                      <a
                        href={`https://maps.google.com/?q=${selectedAlert.location.lat},${selectedAlert.location.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold min-h-[36px]"
                      >
                        Open in Maps <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}

              {/* Status progression */}
              <AlertStatusProgression status={selectedAlert.status} />

              <EscalationCountdown
                deadlineAt={selectedAlert.escalationDeadlineAt}
                escalatedAt={selectedAlert.escalatedAt}
                isTest={selectedAlert.isTest}
                status={selectedAlert.status}
              />

              {/* Actions */}
              {selectedAlert.status !== 'resolved' && selectedAlert.status !== 'cancelled' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <ActionButton
                    variant="journey"
                    icon={ShieldAlert}
                    label="Acknowledge"
                    disabled={selectedAlert.status !== 'active'}
                    onClick={() => handleResponderAction(selectedAlert.id, 'acknowledge')}
                  />
                  <ActionButton
                    variant="amber"
                    icon={Navigation}
                    label="En Route"
                    disabled={selectedAlert.status === 'en_route'}
                    onClick={() => handleResponderAction(selectedAlert.id, 'en_route')}
                  />
                  <ActionButton
                    variant="call"
                    icon={CheckCircle2}
                    label="Resolve"
                    onClick={() => handleResponderAction(selectedAlert.id, 'resolve')}
                  />
                </div>
              )}

              {/* Responder Statuses & ETA */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300">Responder Coordination</div>
                {selectedAlert.responderStatuses?.map((r) => (
                  <div
                    key={r.responderId}
                    className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-900/80 border border-slate-800"
                  >
                    <div>
                      <span className="font-medium text-slate-200">{r.name}</span>{' '}
                      <span className="text-slate-500">({r.tier})</span>
                    </div>
                    <div className="text-right">
                      <span className="uppercase font-semibold text-blue-300">{r.status}</span>
                      {r.distanceMeters !== null && (
                        <div className="text-[11px] text-slate-400">
                          {r.distanceMeters}m • {formatEta(r.etaSeconds)}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {selectedAlert.escalatedAt && (
                <div className="text-xs text-amber-300 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  Escalated at {new Date(selectedAlert.escalatedAt).toLocaleTimeString()}
                </div>
              )}

              <AlertTimeline events={selectedAlert.events} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
