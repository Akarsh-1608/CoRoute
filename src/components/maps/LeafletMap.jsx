'use client';

import { useEffect, useRef } from 'react';
import { calculateDistanceKm, estimateTravelDuration } from '@/lib/geo.js';
import { useTheme } from '@/components/layout/ThemeProvider.jsx';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

const TILE_THEMES = {
  light: {
    url: OSM_TILE_URL,
    attribution: OSM_ATTRIBUTION,
    pickupColor: '#171717',
    pickupHaloColor: '#D7FF45',
    destColor: '#FF5A36',
    routeColor: '#FF5A36',
    hubColor: '#8A8A8A',
    haloColor: '#FFFFFF',
  },
  dark: {
    url: OSM_TILE_URL,
    attribution: OSM_ATTRIBUTION,
    pickupColor: '#D7FF45',
    pickupHaloColor: '#171717',
    destColor: '#FF5A36',
    routeColor: '#FF5A36',
    hubColor: '#8A8A8A',
    haloColor: '#171717',
  },
};

/**
 * Interactive Leaflet map adapting automatically to Light and Dark Mode.
 * Renders approved campus pickup markers, geocoded destination pins,
 * auto-fitted bounds, OSRM road routing (with straight-line fallback),
 * and click-to-pick destination coordinates.
 */
export function LeafletMap({
  landmarks = [],
  pickup = null,
  destination = null,
  heightClass = 'h-72',
  interactiveDestination = false,
  onMapSelectDestination = null,
}) {
  const { resolvedTheme } = useTheme();
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const onMapSelectRef = useRef(onMapSelectDestination);

  useEffect(() => {
    onMapSelectRef.current = onMapSelectDestination;
  }, [onMapSelectDestination]);

  useEffect(() => {
    let active = true;
    const abortController = new AbortController();
    const palette = resolvedTheme === 'dark' ? TILE_THEMES.dark : TILE_THEMES.light;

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

      const pLat = Number(pickup?.latitude);
      const pLng = Number(pickup?.longitude);
      const hasPickup =
        pickup?.latitude !== null &&
        pickup?.latitude !== undefined &&
        pickup?.longitude !== null &&
        pickup?.longitude !== undefined &&
        Number.isFinite(pLat) &&
        Number.isFinite(pLng);

      const dLat = Number(destination?.latitude);
      const dLng = Number(destination?.longitude);
      const hasDest =
        destination?.latitude !== null &&
        destination?.latitude !== undefined &&
        destination?.longitude !== null &&
        destination?.longitude !== undefined &&
        Number.isFinite(dLat) &&
        Number.isFinite(dLng);

      const landmarkPoints = [];
      for (const lm of landmarks) {
        if (
          lm?.latitude !== null &&
          lm?.latitude !== undefined &&
          lm?.longitude !== null &&
          lm?.longitude !== undefined &&
          Number.isFinite(Number(lm.latitude)) &&
          Number.isFinite(Number(lm.longitude))
        ) {
          landmarkPoints.push([Number(lm.latitude), Number(lm.longitude)]);
        }
      }

      const initialCenter = hasPickup
        ? [pLat, pLng]
        : hasDest
        ? [dLat, dLng]
        : landmarkPoints[0] || [22.5726, 88.3639];

      const map = L.map(containerRef.current, {
        scrollWheelZoom: false,
        zoomControl: false,
      }).setView(initialCenter, 12);
      L.control.zoom({ position: 'topright' }).addTo(map);
      mapRef.current = map;

      L.tileLayer(palette.url, {
        attribution: palette.attribution,
        subdomains: ['a', 'b', 'c'],
        maxZoom: 19,
      }).addTo(map);

      if (interactiveDestination) {
        map.on('click', (e) => {
          onMapSelectRef.current?.(e.latlng.lat, e.latlng.lng);
        });
      }

      for (const lm of landmarks) {
        const lmLat = Number(lm?.latitude);
        const lmLng = Number(lm?.longitude);
        if (
          lm?.latitude === null ||
          lm?.latitude === undefined ||
          lm?.longitude === null ||
          lm?.longitude === undefined ||
          !Number.isFinite(lmLat) ||
          !Number.isFinite(lmLng)
        ) {
          continue;
        }
        const color = lm.isCampusPickup ? palette.pickupColor : palette.hubColor;
        L.circleMarker([lmLat, lmLng], {
          radius: 5.5,
          fillColor: color,
          color: palette.haloColor,
          weight: 2,
          fillOpacity: 0.9,
        })
          .bindPopup(
            `<div style="font-family:inherit"><strong>${escapeHtml(lm.name)}</strong><br/><span style="font-size:11px;opacity:0.75">${escapeHtml(
              lm.address || lm.description || (lm.isCampusPickup ? 'Approved Campus Pickup' : 'Destination')
            )}</span></div>`
          )
          .addTo(map);
      }

      if (hasPickup) {
        L.circleMarker([pLat, pLng], {
          radius: 9,
          fillColor: palette.pickupColor,
          color: palette.pickupHaloColor,
          weight: 3.5,
          fillOpacity: 1,
        })
          .bindPopup(
            `<div style="font-family:inherit"><strong>Campus Pickup:</strong> ${escapeHtml(
              pickup.name
            )}${pickup.address ? `<br/><span style="font-size:11px;opacity:0.75">${escapeHtml(pickup.address)}</span>` : ''}</div>`
          )
          .addTo(map);
      }

      let destMarker = null;
      if (hasDest) {
        destMarker = L.circleMarker([dLat, dLng], {
          radius: 10,
          fillColor: palette.destColor,
          color: palette.haloColor,
          weight: 3,
          fillOpacity: 1,
        })
          .bindPopup(
            `<div style="font-family:inherit"><strong>Destination:</strong> ${escapeHtml(
              destination.name
            )}${destination.address ? `<br/><span style="font-size:11px;opacity:0.75">${escapeHtml(destination.address)}</span>` : ''}</div>`
          )
          .addTo(map);
      }

      if (hasPickup && hasDest) {
        const distKm = calculateDistanceKm(pLat, pLng, dLat, dLng);
        const dur = estimateTravelDuration(distKm);
        const fallbackLine = L.polyline(
          [
            [pLat, pLng],
            [dLat, dLng],
          ],
          { color: palette.routeColor, weight: 3.5, dashArray: '7, 7', opacity: 0.9 }
        ).addTo(map);

        if (distKm !== null) {
          fallbackLine.bindTooltip(`${distKm} km${dur ? ` (${dur.label})` : ''}`, {
            permanent: false,
            direction: 'center',
          });
        }

        map.fitBounds(
          [
            [pLat, pLng],
            [dLat, dLng],
          ],
          { padding: [48, 48], maxZoom: 15 }
        );

        try {
          const timeoutSignal = AbortSignal.timeout(3500);
          const routeRes = await fetch(
            `https://router.openstreetmap.org/route/v1/driving/${pLng},${pLat};${dLng},${dLat}?overview=full&geometries=geojson`,
            { signal: AbortSignal.any ? AbortSignal.any([abortController.signal, timeoutSignal]) : abortController.signal }
          );
          if (active && routeRes.ok) {
            const routeData = await routeRes.json();
            const coords = routeData?.routes?.[0]?.geometry?.coordinates;
            if (active && Array.isArray(coords) && coords.length >= 2) {
              const latLngs = coords.map(([lng, lat]) => [lat, lng]);
              fallbackLine.remove();
              const roadKm = Math.round((Number(routeData.routes[0].distance || 0) / 1000) * 10) / 10;
              const roadMin = Math.max(1, Math.round(Number(routeData.routes[0].duration || 0) / 60));
              const roadLine = L.polyline(latLngs, {
                color: palette.routeColor,
                weight: 4,
                opacity: 0.95,
              }).addTo(map);
              roadLine.bindTooltip(
                `${roadKm > 0 ? roadKm : distKm} km (~${roadMin} min)`,
                { permanent: false, direction: 'center' }
              );
              map.fitBounds(roadLine.getBounds(), { padding: [48, 48], maxZoom: 15 });
            }
          }
        } catch {
          // Keep direct great-circle line cleanly if routing service is unavailable
        }
      } else if (hasDest) {
        map.setView([dLat, dLng], 13);
        destMarker?.openPopup();
      } else if (hasPickup) {
        map.setView([pLat, pLng], 14);
      } else if (landmarkPoints.length > 1) {
        map.fitBounds(landmarkPoints, { padding: [40, 40] });
      }
    }

    initMap();

    return () => {
      active = false;
      abortController.abort();
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [landmarks, pickup, destination, interactiveDestination, resolvedTheme]);

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className={`w-full rounded-2xl border border-border bg-surface ${
          interactiveDestination ? 'cursor-crosshair' : ''
        } ${heightClass}`}
      />
      {interactiveDestination && (
        <div className="pointer-events-none absolute bottom-3 right-3 z-[400] inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-elevated/95 px-3 py-1.5 text-[11px] font-medium text-foreground shadow-[var(--shadow-sm)]">
          <span className="h-2 w-2 rounded-full bg-lime border border-lime-border" />
          Click map to pin destination
        </div>
      )}
    </div>
  );
}
