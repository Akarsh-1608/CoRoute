'use client';

import { useEffect, useRef } from 'react';
import { calculateDistanceKm, estimateTravelDuration } from '@/lib/geo.js';

/**
 * Interactive OpenStreetMap/Leaflet map rendering real MongoDB landmark coordinates.
 * Never fabricates coordinates or routes; draws straight-line great-circle legs when endpoints exist.
 */
export function LeafletMap({
  landmarks = [],
  pickup = null,
  destination = null,
  heightClass = 'h-72',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);

  useEffect(() => {
    let active = true;

    async function initMap() {
      if (!containerRef.current) return;

      if (!document.getElementById('leaflet-css-cdn')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css-cdn';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }

      const L = (await import('leaflet')).default;
      if (!active || !containerRef.current) return;

      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }

      const points = [];
      if (Number.isFinite(Number(pickup?.latitude)) && Number.isFinite(Number(pickup?.longitude))) {
        points.push([Number(pickup.latitude), Number(pickup.longitude)]);
      }
      if (
        Number.isFinite(Number(destination?.latitude)) &&
        Number.isFinite(Number(destination?.longitude))
      ) {
        points.push([Number(destination.latitude), Number(destination.longitude)]);
      }
      for (const lm of landmarks) {
        if (Number.isFinite(Number(lm?.latitude)) && Number.isFinite(Number(lm?.longitude))) {
          points.push([Number(lm.latitude), Number(lm.longitude)]);
        }
      }

      const defaultCenter = points[0] || [22.5726, 88.3639];
      const map = L.map(containerRef.current, { scrollWheelZoom: false }).setView(defaultCenter, 12);
      mapRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 18,
      }).addTo(map);

      for (const lm of landmarks) {
        if (!Number.isFinite(Number(lm?.latitude)) || !Number.isFinite(Number(lm?.longitude))) continue;
        const color = lm.isCampusPickup ? '#2563eb' : '#0f172a';
        L.circleMarker([Number(lm.latitude), Number(lm.longitude)], {
          radius: 6,
          fillColor: color,
          color: '#ffffff',
          weight: 2,
          fillOpacity: 0.85,
        })
          .bindPopup(
            `<div style="font-family:inherit"><strong>${lm.name}</strong><br/><span style="font-size:11px;color:#475569">${
              lm.address || lm.description || (lm.isCampusPickup ? 'Campus Hub' : 'Destination')
            }</span></div>`
          )
          .addTo(map);
      }

      const hasPickup =
        Number.isFinite(Number(pickup?.latitude)) && Number.isFinite(Number(pickup?.longitude));
      const hasDest =
        Number.isFinite(Number(destination?.latitude)) &&
        Number.isFinite(Number(destination?.longitude));

      if (hasPickup) {
        L.circleMarker([Number(pickup.latitude), Number(pickup.longitude)], {
          radius: 9,
          fillColor: '#2563eb',
          color: '#ffffff',
          weight: 3,
          fillOpacity: 1,
        })
          .bindPopup(`<strong>Departure:</strong> ${pickup.name}`)
          .addTo(map);
      }

      if (hasDest) {
        L.circleMarker([Number(destination.latitude), Number(destination.longitude)], {
          radius: 9,
          fillColor: '#059669',
          color: '#ffffff',
          weight: 3,
          fillOpacity: 1,
        })
          .bindPopup(`<strong>Destination:</strong> ${destination.name}`)
          .addTo(map);
      }

      if (hasPickup && hasDest) {
        const distKm = calculateDistanceKm(
          pickup.latitude,
          pickup.longitude,
          destination.latitude,
          destination.longitude
        );
        const dur = estimateTravelDuration(distKm);
        const line = L.polyline(
          [
            [Number(pickup.latitude), Number(pickup.longitude)],
            [Number(destination.latitude), Number(destination.longitude)],
          ],
          { color: '#2563eb', weight: 3.5, dashArray: '7, 7', opacity: 0.9 }
        ).addTo(map);

        if (distKm !== null) {
          line.bindTooltip(`${distKm} km${dur ? ` (${dur.label})` : ''}`, {
            permanent: false,
            direction: 'center',
          });
        }
      }

      if (points.length > 1) {
        map.fitBounds(points, { padding: [40, 40] });
      }
    }

    initMap();

    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [landmarks, pickup, destination]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-2xl border border-slate-200/80 bg-slate-100 shadow-xs ${heightClass}`}
    />
  );
}
