'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Bus,
  CheckCircle2,
  Globe,
  Loader2,
  MapPin,
  Navigation,
  Plane,
  Sparkles,
  TrainFront,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';

const CATEGORY_LABELS = {
  campus_gate: 'Campus Gate',
  campus_building: 'Campus Building',
  hostel: 'Hostel',
  airport: 'Airport',
  railway_station: 'Railway Station',
  bus_terminal: 'Bus Terminal',
  city_hub: 'City Hub',
  other: 'Location',
};

function createSessionToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function CategoryIcon({ category, className = 'h-4 w-4' }) {
  switch (category) {
    case 'airport':
      return <Plane className={className} />;
    case 'railway_station':
      return <TrainFront className={className} />;
    case 'bus_terminal':
      return <Bus className={className} />;
    case 'campus_building':
    case 'hostel':
      return <Building2 className={className} />;
    case 'city_hub':
      return <Globe className={className} />;
    default:
      return <MapPin className={className} />;
  }
}

function normalizeSuggestion(raw) {
  const id = String(raw.landmarkId || raw._id || raw.id || '');
  const address =
    raw.address || raw.description || CATEGORY_LABELS[raw.category] || 'Location';
  const hasLat =
    raw.latitude !== null && raw.latitude !== undefined && Number.isFinite(Number(raw.latitude));
  const hasLng =
    raw.longitude !== null && raw.longitude !== undefined && Number.isFinite(Number(raw.longitude));
  return {
    id,
    landmarkId: raw.landmarkId ? String(raw.landmarkId) : null,
    placeId: raw.placeId || raw.googlePlaceId || null,
    googlePlaceId: raw.googlePlaceId || null,
    name: raw.name,
    address,
    description: raw.description || '',
    category: raw.category || 'other',
    latitude: hasLat ? Number(raw.latitude) : null,
    longitude: hasLng ? Number(raw.longitude) : null,
    isCampusPickup: Boolean(raw.isCampusPickup),
    source: raw.source || 'seeded',
    confidence: raw.confidence ?? null,
    matchType: raw.matchType || null,
    reason: raw.reason || '',
    needsDetails: Boolean(raw.needsDetails),
  };
}

function MatchBadge({ matchType, confidence, isCampusPickup, source }) {
  if (source === 'osm_nominatim') {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200">
        OpenStreetMap
      </span>
    );
  }
  if (source === 'map_pin') {
    return (
      <span className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700 border border-violet-200">
        Map Pin
      </span>
    );
  }
  if (source === 'google_places' || matchType === 'google_places') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700 border border-slate-200">
        Google Places
      </span>
    );
  }
  if (matchType === 'ai_assisted') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 border border-indigo-200">
        <Sparkles className="h-2.5 w-2.5" />
        AI {confidence ? `${Math.round(confidence * 100)}%` : ''}
      </span>
    );
  }
  if (matchType === 'exact' || matchType === 'alias') {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200 capitalize">
        {matchType} {confidence ? `${Math.round(confidence * 100)}%` : ''}
      </span>
    );
  }
  if (matchType === 'fuzzy' && confidence) {
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200">
        {Math.round(confidence * 100)}% match
      </span>
    );
  }
  if (isCampusPickup) {
    return (
      <span className="inline-flex items-center rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-medium text-sky-700 border border-sky-200">
        Campus Hub
      </span>
    );
  }
  return null;
}

/**
 * Google Maps / weather-app style location autocomplete textbox.
 * Supports real-world locations via Google Places API (New) with automatic MongoDB
 * persistence (deduplicated by googlePlaceId) and local landmark/alias fallback.
 */
export function LocationAutocomplete({
  mode = 'destination',
  label,
  placeholder,
  value = null,
  query = '',
  onQueryChange,
  onSelect,
  onClear,
  onResolveResult,
  required = false,
  disabled = false,
  error = '',
  helperText = '',
  className = '',
}) {
  const inputId = useId();
  const listboxId = `${inputId}-listbox`;
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const reqSeqRef = useRef(0);
  const abortRef = useRef(null);
  const sessionTokenRef = useRef(createSessionToken());

  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectingPlace, setSelectingPlace] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [meta, setMeta] = useState({ needsConfirmation: false, isAmbiguous: false, usedAi: false });

  const fetchSuggestions = useCallback(
    async (searchText) => {
      const seq = ++reqSeqRef.current;
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setFetchError('');

      try {
        const trimmed = String(searchText || '').trim();
        const params = new URLSearchParams({
          mode,
          sessionToken: sessionTokenRef.current,
        });
        if (trimmed) params.set('q', trimmed);

        const data = await apiFetch(`/api/places/autocomplete?${params.toString()}`, {
          signal: controller.signal,
        });
        if (seq !== reqSeqRef.current) return null;

        const normalized = (data.suggestions || []).map(normalizeSuggestion);
        setSuggestions(normalized);
        setMeta({
          needsConfirmation: Boolean(data.needsConfirmation),
          isAmbiguous: Boolean(data.isAmbiguous),
          usedAi: Boolean(data.usedAi),
        });
        setActiveIndex(normalized.length > 0 ? 0 : -1);
        return data;
      } catch (err) {
        if (err?.name === 'AbortError') return null;
        if (seq !== reqSeqRef.current) return null;
        setFetchError(err?.message || 'Could not load location suggestions.');
        setSuggestions([]);
        return null;
      } finally {
        if (seq === reqSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [mode]
  );

  // Debounced live search as user types
  useEffect(() => {
    if (!open) return;
    if (value && query === value.name) return;

    const delay = query.trim().length >= 2 ? 220 : 120;
    const timer = setTimeout(() => {
      fetchSuggestions(query);
    }, delay);

    return () => clearTimeout(timer);
  }, [query, open, value, fetchSuggestions]);

  // Close popover on outside click
  useEffect(() => {
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  async function handleSelect(item) {
    setFetchError('');

    // If this suggestion is a live Google Place prediction not yet persisted in MongoDB,
    // validate & save/reuse it via POST /api/places/select first.
    if (item.needsDetails || (!item.landmarkId && item.googlePlaceId)) {
      setSelectingPlace(true);
      try {
        const res = await apiFetch('/api/places/select', {
          method: 'POST',
          body: JSON.stringify({
            googlePlaceId: item.googlePlaceId,
            sessionToken: sessionTokenRef.current,
          }),
        });
        sessionTokenRef.current = createSessionToken();
        const saved = normalizeSuggestion(res.place);
        onSelect?.(saved);
        onQueryChange?.(saved.name);
        setOpen(false);
        setActiveIndex(-1);
      } catch (err) {
        setFetchError(err?.message || 'Failed to save selected Google Place.');
      } finally {
        setSelectingPlace(false);
      }
      return;
    }

    onSelect?.({
      ...item,
      id: item.landmarkId || item.id,
      placeId: item.placeId || item.googlePlaceId || null,
    });
    onQueryChange?.(item.name);
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleClear() {
    onClear?.();
    onQueryChange?.('');
    setSuggestions([]);
    setFetchError('');
    setMeta({ needsConfirmation: false, isAmbiguous: false, usedAi: false });
    sessionTokenRef.current = createSessionToken();
    setOpen(true);
    inputRef.current?.focus();
    fetchSuggestions('');
  }

  async function handleKeyDown(e) {
    if (disabled || selectingPlace) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        fetchSuggestions(query);
        return;
      }
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return;
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      if (open && activeIndex >= 0 && suggestions[activeIndex]) {
        e.preventDefault();
        await handleSelect(suggestions[activeIndex]);
      } else if (mode === 'destination' && query.trim()) {
        e.preventDefault();
        setOpen(true);
        const data = await fetchSuggestions(query);
        const list = (data?.suggestions || []).map(normalizeSuggestion);
        if (!data?.isAmbiguous && list.length === 1) {
          await handleSelect(list[0]);
        } else {
          try {
            const res = await apiFetch('/api/landmarks/resolve', {
              method: 'POST',
              body: JSON.stringify({ query: query.trim(), useAi: true }),
            });
            onResolveResult?.(res);
          } catch {
            // Keep geocoded dropdown suggestions visible for user selection
          }
        }
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  }

  const isConfirmed = Boolean(
    value?.id ||
      (mode === 'destination' &&
        value?.name &&
        Number.isFinite(Number(value?.latitude)) &&
        Number.isFinite(Number(value?.longitude)))
  );
  const showClear = Boolean(query || value?.id || value?.name);

  return (
    <div ref={containerRef} className={`relative space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-slate-600">
          {label}
          {required && <span className="ml-0.5 text-rose-500">*</span>}
        </label>
      )}

      <div
        className={`flex items-center gap-2.5 rounded-xl border bg-white px-3.5 py-2 shadow-2xs transition-all focus-within:ring-2 ${
          error
            ? 'border-rose-400 focus-within:border-rose-500 focus-within:ring-rose-500/15'
            : isConfirmed
            ? 'border-emerald-400/90 focus-within:border-blue-600 focus-within:ring-blue-600/15'
            : 'border-slate-200 hover:border-slate-300 focus-within:border-blue-600 focus-within:ring-blue-600/15'
        } ${disabled ? 'bg-slate-50 opacity-70' : ''}`}
      >
        {mode === 'pickup' ? (
          <Navigation className="h-4 w-4 shrink-0 text-blue-600" />
        ) : (
          <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
        )}

        <input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={
            open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
          }
          autoComplete="off"
          disabled={disabled || selectingPlace}
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            setOpen(true);
            if (suggestions.length === 0) {
              fetchSuggestions(value && query === value.name ? '' : query);
            }
          }}
          onChange={(e) => {
            const nextVal = e.target.value;
            onQueryChange?.(nextVal);
            if (value) {
              onClear?.();
            }
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="w-full min-w-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />

        {(loading || selectingPlace) && (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-600" />
        )}

        {!loading && !selectingPlace && isConfirmed && (
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-emerald-600"
            title="Verified location selected"
          />
        )}

        {showClear && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear location"
            className="rounded-full p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {helperText && !error && <p className="text-xs text-slate-500">{helperText}</p>}
      {error && <p className="text-xs text-rose-600">{error}</p>}

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          {mode === 'destination' && (meta.isAmbiguous || meta.needsConfirmation) && suggestions.length > 0 && (
            <div className="flex items-center justify-between border-b border-sky-100 bg-sky-50/80 px-3 py-2 text-[11px] font-medium text-sky-900">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                {meta.isAmbiguous
                  ? 'Multiple matching places found — select one to confirm:'
                  : 'Select a matching place to confirm:'}
              </span>
              {meta.usedAi && <span className="text-indigo-700">AI-assisted</span>}
            </div>
          )}

          {(loading || selectingPlace) && suggestions.length === 0 ? (
            <div className="flex items-center gap-2 px-4 py-4 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              <span>
                {selectingPlace
                  ? 'Saving selected location details...'
                  : mode === 'pickup'
                  ? 'Loading approved campus pickup points...'
                  : 'Searching destinations, Google Places, and landmarks...'}
              </span>
            </div>
          ) : fetchError ? (
            <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs text-rose-600">
              <span className="flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {fetchError}
              </span>
              <button
                type="button"
                onClick={() => fetchSuggestions(query)}
                className="font-semibold text-sky-700 hover:underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-4 py-4 text-xs text-slate-500">
              {mode === 'pickup'
                ? 'No approved campus pickup points match your search. Select an approved pickup from the list.'
                : 'No geocoded locations found. Try a fuller city, station, airport, or address name, or click on the map to pick coordinates.'}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 py-1">
              {suggestions.map((item, index) => {
                const isActive = index === activeIndex;
                const isSelected = value?.id && item.id && String(value.id) === String(item.id);
                return (
                  <li
                    key={item.googlePlaceId || item.placeId || item.id || `${item.name}-${index}`}
                    id={`${listboxId}-opt-${index}`}
                    role="option"
                    aria-selected={Boolean(isSelected || isActive)}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelect(item);
                    }}
                    className={`flex cursor-pointer items-start gap-3 px-3.5 py-2.5 transition-colors ${
                      isActive ? 'bg-sky-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        mode === 'pickup'
                          ? 'bg-sky-100 text-sky-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      <CategoryIcon category={item.category} className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {item.name}
                        </span>
                        <MatchBadge
                          matchType={item.matchType}
                          confidence={item.confidence}
                          isCampusPickup={item.isCampusPickup}
                          source={item.source}
                        />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">{item.address}</p>
                      {item.reason && (
                        <p className="mt-0.5 truncate text-[11px] text-sky-700">{item.reason}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
