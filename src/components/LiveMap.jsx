import { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Popup, CircleMarker, useMap } from 'react-leaflet';
import L from 'leaflet';
import { AlertTriangle, ExternalLink, MapPin, WifiOff } from 'lucide-react';
import { formatTimeAgo } from '../lib/telemetry';

// Fix default Leaflet marker icon paths in Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

function Recenter({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && Number.isFinite(center[0]) && Number.isFinite(center[1])) {
      map.setView(center, map.getZoom(), { animate: true });
    }
  }, [center?.[0], center?.[1], map]);
  return null;
}

export default function LiveMap({
  markers = [],
  trail = [],
  incidentPoint = null,
  responderMarkers = [],
  isOffline = false,
  heightClass = 'h-64 sm:h-80',
}) {
  const [tileError, setTileError] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const primary = markers.find((m) => m.location) || null;
  const center = primary?.location
    ? [primary.location.lat, primary.location.lng]
    : incidentPoint
      ? [incidentPoint.lat, incidentPoint.lng]
      : [15.3647, 75.124];

  const primaryAgeSec = primary?.location?.timestamp
    ? Math.round((now - primary.location.timestamp) / 1000)
    : null;
  const isStale = primaryAgeSec !== null && primaryAgeSec > 15;

  const polylinePositions = trail
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .map((p) => [p.lat, p.lng]);

  return (
    <div className="space-y-2">
      {/* Status bar above map */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-blue-400 shrink-0" />
          {primary?.location ? (
            <span className="font-mono text-slate-200">
              {primary.location.lat.toFixed(5)}, {primary.location.lng.toFixed(5)}
              {primary.location.accuracy ? ` (±${primary.location.accuracy}m)` : ''}
            </span>
          ) : (
            <span className="text-slate-400">Waiting for valid coordinates</span>
          )}
          {primary?.location?.source === 'simulated' && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-medium">
              SIMULATED ROUTE
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {primary?.location?.timestamp && (
            <span className={isStale ? 'text-amber-400 font-semibold' : 'text-slate-400'}>
              Updated {formatTimeAgo(primary.location.timestamp, now)}
            </span>
          )}
          {isStale && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5" />
              STALE
            </span>
          )}
        </div>
      </div>

      {/* Map container */}
      <div className={`relative w-full ${heightClass} rounded-2xl overflow-hidden border border-slate-700/60 bg-slate-900`}>
        {(isOffline || tileError) && (
          <div className="absolute top-2 left-2 right-2 z-[400] flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/90 border border-amber-500/40 text-xs text-amber-200">
            <span className="flex items-center gap-1.5">
              <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
              Map tiles unavailable offline — live coordinates remain visible below.
            </span>
            {primary?.location && (
              <a
                href={`https://maps.google.com/?q=${primary.location.lat},${primary.location.lng}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-blue-400 underline shrink-0 min-h-0"
              >
                Map Link <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        <MapContainer
          center={center}
          zoom={15}
          scrollWheelZoom={false}
          className="w-full h-full"
        >
          <Recenter center={center} />
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            eventHandlers={{
              tileerror: () => setTileError(true),
              load: () => setTileError(false),
            }}
          />

          {polylinePositions.length > 1 && (
            <Polyline positions={polylinePositions} pathOptions={{ color: '#3B82F6', weight: 4, opacity: 0.85 }} />
          )}

          {incidentPoint && (
            <CircleMarker
              center={[incidentPoint.lat, incidentPoint.lng]}
              radius={22}
              pathOptions={{ color: '#F59E0B', fillColor: '#F59E0B', fillOpacity: 0.18 }}
            >
              <Popup>Incident Center (authorized members only)</Popup>
            </CircleMarker>
          )}

          {markers.map(
            (m) =>
              m.location && (
                <CircleMarker
                  key={m.id}
                  center={[m.location.lat, m.location.lng]}
                  radius={10}
                  pathOptions={{
                    color: m.color || '#EF4444',
                    fillColor: m.color || '#EF4444',
                    fillOpacity: 0.85,
                    weight: 3,
                  }}
                >
                  <Popup>
                    <div className="text-slate-900 text-xs font-medium">
                      <div>{m.label}</div>
                      <div>
                        {m.location.lat.toFixed(5)}, {m.location.lng.toFixed(5)}
                      </div>
                    </div>
                  </Popup>
                </CircleMarker>
              )
          )}

          {responderMarkers.map(
            (r) =>
              r.location && (
                <CircleMarker
                  key={r.id}
                  center={[r.location.lat, r.location.lng]}
                  radius={8}
                  pathOptions={{
                    color: '#22C55E',
                    fillColor: '#22C55E',
                    fillOpacity: 0.85,
                    weight: 2,
                  }}
                >
                  <Popup>
                    <div className="text-slate-900 text-xs font-medium">{r.label}</div>
                  </Popup>
                </CircleMarker>
              )
          )}
        </MapContainer>
      </div>
    </div>
  );
}
