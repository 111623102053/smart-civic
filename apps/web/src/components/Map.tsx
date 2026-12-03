import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents, Circle } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Link } from 'react-router-dom';
import { navigationUrl } from '@/lib/geo';
import { statusDot } from '@/lib/utils';

const CHENNAI: [number, number] = [13.0827, 80.2707];

function statusIcon(status: string, priority?: string) {
  const color =
    status === 'RESOLVED'
      ? '#059669'
      : status === 'REJECTED' || status === 'DUPLICATE'
        ? '#78716c'
        : priority === 'CRITICAL'
          ? '#dc2626'
          : priority === 'HIGH'
            ? '#f97316'
            : '#1e7f69';
  return L.divIcon({
    className: 'civic-marker',
    html: `<span class="civic-marker-pin" style="background:${color}"></span>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -12],
  });
}

export interface MapComplaint {
  id?: string;
  trackingId: string;
  title: string;
  status: string;
  priority?: string;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  category?: { name: string; nameTa?: string } | null;
  detailPath?: string;
}

function FitBounds({ points }: { points: Array<[number, number]> }) {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    if (points.length === 1) {
      map.setView(points[0], 14);
      return;
    }
    map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 });
  }, [map, points]);
  return null;
}

export function ComplaintsMap({
  complaints,
  height = 360,
  center = CHENNAI,
  zoom = 12,
  showHotspots,
  className,
  fit = true,
}: {
  complaints: MapComplaint[];
  height?: number | string;
  center?: [number, number];
  zoom?: number;
  showHotspots?: boolean;
  className?: string;
  fit?: boolean;
}) {
  const points = useMemo(
    () =>
      complaints
        .filter((c) => typeof c.latitude === 'number' && typeof c.longitude === 'number')
        .map((c) => [c.latitude as number, c.longitude as number] as [number, number]),
    [complaints],
  );

  return (
    <div className={className} style={{ height, borderRadius: 16, overflow: 'hidden' }}>
      <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {fit && <FitBounds points={points} />}
        {showHotspots &&
          complaints
            .filter((c) => typeof c.latitude === 'number' && typeof c.longitude === 'number')
            .slice(0, 12)
            .map((c, index) => (
              <Circle
                key={`hot-${c.trackingId}-${index}`}
                center={[c.latitude as number, c.longitude as number]}
                radius={450}
                pathOptions={{ color: '#f97316', fillColor: '#fb923c', fillOpacity: 0.14, weight: 1 }}
              />
            ))}
        {complaints.map((complaint, index) => {
          if (typeof complaint.latitude !== 'number' || typeof complaint.longitude !== 'number') return null;
          return (
            <Marker
              key={complaint.id || `${complaint.trackingId}-${index}`}
              position={[complaint.latitude, complaint.longitude]}
              icon={statusIcon(complaint.status, complaint.priority)}
            >
              <Popup>
                <div className="min-w-[170px]">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{complaint.trackingId}</p>
                  <p className="mt-0.5 font-semibold text-slate-900">{complaint.title}</p>
                  <p className="mt-1 text-slate-500">
                    <span className={`mr-1 inline-block h-1.5 w-1.5 rounded-full ${statusDot(complaint.status)}`} />
                    {complaint.status.replaceAll('_', ' ').toLowerCase()}
                    {complaint.category ? ` · ${complaint.category.name}` : ''}
                  </p>
                  {complaint.address && <p className="mt-1 line-clamp-2 text-slate-500">{complaint.address}</p>}
                  <div className="mt-2 flex gap-3">
                    {complaint.detailPath && (
                      <Link to={complaint.detailPath} className="font-semibold text-civic-700">
                        View details
                      </Link>
                    )}
                    <a
                      href={navigationUrl(complaint.latitude, complaint.longitude)}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-civic-700"
                    >
                      Directions
                    </a>
                  </div>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(event) {
      onPick(Number(event.latlng.lat.toFixed(6)), Number(event.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

function Recenter({ position }: { position: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (position) map.setView(position, Math.max(map.getZoom(), 15));
  }, [map, position]);
  return null;
}

export function MapPicker({
  value,
  onChange,
  height = 260,
  center = CHENNAI,
}: {
  value: { lat: number; lng: number } | null;
  onChange: (lat: number, lng: number) => void;
  height?: number;
  center?: [number, number];
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const position: [number, number] | null = value ? [value.lat, value.lng] : null;

  return (
    <div className="overflow-hidden rounded-xl border border-border" style={{ height }}>
      {ready && (
        <MapContainer center={position || center} zoom={position ? 15 : 12} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickHandler onPick={onChange} />
          <Recenter position={position} />
          {position && <Marker position={position} icon={statusIcon('IN_PROGRESS', 'HIGH')} />}
        </MapContainer>
      )}
    </div>
  );
}
