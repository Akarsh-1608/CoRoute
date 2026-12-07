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
      <span className="inline-flex items-center rounded-full border border-success/30 bg-success-surface px-2 py-0.5 text-[10px] font-medium text-success-foreground">
        OpenStreetMap
      </span>
    );
  }
  if (source === 'map_pin') {
    return (
      <span className="inline-flex items-center rounded-full border border-info/30 bg-info-surface px-2 py-0.5 text-[10px] font-medium text-info-foreground">
        Map Pin
      </span>
    );
  }
  if (source === 'google_places' || matchType === 'google_places') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
        Google Places
      </span>
    );
  }
  if (matchType === 'ai_assisted') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-primary-border bg-primary-subtle px-2 py-0.5 text-[10px] font-medium text-primary">
        <Sparkles className="h-2.5 w-2.5" />
        AI {confidence ? `${Math.round(confidence * 100)}%` : ''}
      </span>
    );
  }
  if (matchType === 'exact' || matchType === 'alias') {
    return (
      <span className="inline-flex items-center rounded-full border border-success/30 bg-success-surface px-2 py-0.5 text-[10px] font-medium text-success-foreground capitalize">
        {matchType} {confidence ? `${Math.round(confidence * 100)}%` : ''}
      </span>
    );
  }
  if (matchType === 'fuzzy' && confidence) {
    return (
      <span className="inline-flex items-center rounded-full border border-warning/30 bg-warning-surface px-2 py-0.5 text-[10px] font-medium text-warning-foreground">
        {Math.round(confidence * 100)}% match
      </span>
    );
  }
  if (isCampusPickup) {
    return (
      <span className="inline-flex items-center rounded-full border border-lime-border bg-lime-surface px-2 py-0.5 text-[10px] font-semibold text-foreground">
        Approved Pickup
      </span>
    );
  }
  return null;
}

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

  useEffect(() => {
    if (!open) return;
    if (value && query === value.name) return;

    const delay = query.trim().length >= 2 ? 220 : 120;
    const timer = setTimeout(() => {
      fetchSuggestions(query);
    }, delay);

    return () => clearTimeout(timer);
  }, [query, open, value, fetchSuggestions]);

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
            // Keep geocoded dropdown visible for selection
          }
        }
      }
    } else if (e.key === 'Escape' || e.key === 'Tab') {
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
    <div ref={containerRef} className={`relative w-full max-w-full min-w-0 space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-muted-foreground break-words">
          {label}
          {required && <span className="ml-0.5 text-destructive">*</span>}
        </label>
      )}

      <div
        className={`flex min-h-[42px] items-center gap-2.5 rounded-xl border bg-surface-elevated px-3.5 py-2 transition-colors focus-within:ring-2 ${
          error
            ? 'border-destructive focus-within:border-destructive focus-within:ring-destructive/25'
            : isConfirmed
            ? 'border-success/60 focus-within:border-primary focus-within:ring-primary/25'
            : 'border-border hover:border-border-strong focus-within:border-primary focus-within:ring-primary/25'
        } ${disabled ? 'opacity-55' : ''}`}
      >
        {mode === 'pickup' ? (
          <Navigation className="h-4 w-4 shrink-0 text-primary" />
        ) : (
          <MapPin className="h-4 w-4 shrink-0 text-primary" />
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
          className="w-full min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted focus:outline-none"
        />

        {(loading || selectingPlace) && (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
        )}

        {!loading && !selectingPlace && isConfirmed && (
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-success"
            title="Verified location selected"
          />
        )}

        {showClear && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear location"
            className="rounded-full p-1 text-muted transition-colors hover:bg-surface-secondary hover:text-foreground cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {helperText && !error && <p className="text-xs text-muted">{helperText}</p>}
      {error && <p className="text-xs text-destructive-foreground">{error}</p>}

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border border-border bg-surface-elevated shadow-[var(--shadow-md)]"
        >
          {mode === 'destination' && (meta.isAmbiguous || meta.needsConfirmation) && suggestions.length > 0 && (
            <div className="flex items-center justify-between border-b border-border bg-primary-subtle px-3.5 py-2 text-[11px] font-medium text-primary">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                {meta.isAmbiguous
                  ? 'Multiple matching places found — select one to confirm:'
                  : 'Select a matching place to confirm:'}
              </span>
              {meta.usedAi && <span>AI-assisted</span>}
            </div>
          )}

          {(loading || selectingPlace) && suggestions.length === 0 ? (
            <div className="flex items-center gap-2 px-4 py-4 text-xs text-muted">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>
                {selectingPlace
                  ? 'Saving selected location details...'
                  : mode === 'pickup'
                  ? 'Loading approved campus pickup points...'
                  : 'Searching destinations and geocoded locations...'}
              </span>
            </div>
          ) : fetchError ? (
            <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs text-destructive-foreground">
              <span className="flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {fetchError}
              </span>
              <button
                type="button"
                onClick={() => fetchSuggestions(query)}
                className="font-semibold text-primary hover:underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-4 py-4 text-xs text-muted">
              {mode === 'pickup'
                ? 'No approved campus pickup points match your search. Select an approved pickup from the list.'
                : 'No geocoded locations found. Try a fuller city, station, airport, or address name, or click on the map to pick coordinates.'}
            </div>
          ) : (
            <ul className="divide-y divide-border py-1">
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
                      isActive ? 'bg-surface-secondary' : 'hover:bg-surface'
                    }`}
                  >
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border ${
                        mode === 'pickup'
                          ? 'bg-primary-subtle text-primary'
                          : 'bg-surface text-muted-foreground'
                      }`}
                    >
                      <CategoryIcon category={item.category} className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-sm font-semibold text-foreground break-words">
                          {item.name}
                        </span>
                        <MatchBadge
                          matchType={item.matchType}
                          confidence={item.confidence}
                          isCampusPickup={item.isCampusPickup}
                          source={item.source}
                        />
                      </div>
                      {item.address && (
                        <p className="mt-0.5 text-xs text-muted break-words">{item.address}</p>
                      )}
                      {item.reason && (
                        <p className="mt-0.5 text-[11px] text-primary break-words">{item.reason}</p>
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
