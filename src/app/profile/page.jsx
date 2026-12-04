'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Star } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { VerifiedBadge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Input, Select, Textarea } from '@/components/ui/Input.jsx';
import { ConfirmDialog } from '@/components/ui/Modal.jsx';

export default function ProfilePage() {
  const router = useRouter();
  const { user, refreshUser, logout } = useAuth();
  const { toast } = useToast();

  const [profile, setProfile] = useState(null);
  const [landmarks, setLandmarks] = useState([]);
  const [name, setName] = useState('');
  const [preferredPickups, setPreferredPickups] = useState([]);
  const [preferredDestinations, setPreferredDestinations] = useState([]);
  const [quietRide, setQuietRide] = useState(false);
  const [luggageFlexible, setLuggageFlexible] = useState(true);
  const [genderPreference, setGenderPreference] = useState('any');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    Promise.all([apiFetch('/api/users/profile'), apiFetch('/api/landmarks')])
      .then(([profData, lmData]) => {
        const p = profData.profile;
        setProfile(p);
        setLandmarks(lmData.landmarks || []);
        setName(p.name || '');
        setPreferredPickups((p.preferredPickups || []).map((x) => x._id || x));
        setPreferredDestinations((p.preferredDestinations || []).map((x) => x._id || x));
        setQuietRide(Boolean(p.travelPreferences?.quietRide));
        setLuggageFlexible(p.travelPreferences?.luggageFlexible !== false);
        setGenderPreference(p.travelPreferences?.genderPreference || 'any');
        setNotes(p.travelPreferences?.notes || '');
      })
      .catch(() => {});
  }, [user]);

  if (!user) return <div className="p-8 text-sm text-slate-500">Sign in to manage your profile.</div>;
  if (!profile) return <div className="p-8 text-sm text-slate-500">Loading profile...</div>;

  function toggleSelection(list, setList, id) {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/users/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          preferredPickups,
          preferredDestinations,
          travelPreferences: { quietRide, luggageFlexible, genderPreference, notes },
        }),
      });
      await refreshUser();
      toast({ title: 'Profile updated', type: 'success' });
    } catch (err) {
      toast({ title: 'Could not update profile', message: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate() {
    try {
      await apiFetch('/api/users/deactivate', { method: 'POST' });
      await logout();
      toast({ title: 'Account deactivated', type: 'info' });
      router.push('/');
    } catch (err) {
      toast({ title: 'Deactivation failed', message: err.message, type: 'error' });
    }
  }

  const campusPickups = landmarks.filter((l) => l.isCampusPickup);
  const destinations = landmarks.filter((l) => l.isDestination);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">{profile.name}</h1>
            <VerifiedBadge isVerified={profile.isVerified} />
          </div>
          <p className="mt-1 text-sm text-slate-600">{profile.email}</p>
        </div>
        {!profile.isVerified && (
          <Link
            href="/verify-email"
            className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Verify College Email
          </Link>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Average Rating</p>
            <p className="mt-1 flex items-center gap-1 text-xl font-bold text-slate-900">
              <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
              {profile.ratingCount > 0 ? Number(profile.ratingAverage).toFixed(1) : 'New'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Completed Rides</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{profile.completedRidesCount || 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Hosted Cancellations</p>
            <p className="mt-1 text-xl font-bold text-slate-900">{profile.cancelledRidesCount || 0}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-xs text-slate-500">Request Cancellations</p>
            <p className="mt-1 text-xl font-bold text-slate-900">
              {profile.cancelledRequestsCount || 0}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile &amp; Travel Preferences</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            <Input label="Display Name" value={name} onChange={(e) => setName(e.target.value)} required />

            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Preferred Campus Pickup Points</p>
              <div className="flex flex-wrap gap-2">
                {campusPickups.map((p) => {
                  const active = preferredPickups.includes(p._id);
                  return (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => toggleSelection(preferredPickups, setPreferredPickups, p._id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
                        active
                          ? 'border-sky-600 bg-sky-50 text-sky-800'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Preferred Destinations</p>
              <div className="flex flex-wrap gap-2">
                {destinations.map((d) => {
                  const active = preferredDestinations.includes(d._id);
                  return (
                    <button
                      key={d._id}
                      type="button"
                      onClick={() =>
                        toggleSelection(preferredDestinations, setPreferredDestinations, d._id)
                      }
                      className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {d.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={quietRide}
                  onChange={(e) => setQuietRide(e.target.checked)}
                />
                Prefer quiet ride
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={luggageFlexible}
                  onChange={(e) => setLuggageFlexible(e.target.checked)}
                />
                Luggage-friendly
              </label>
              <Select
                label="Co-Rider Preference"
                value={genderPreference}
                onChange={(e) => setGenderPreference(e.target.value)}
              >
                <option value="any">Any verified student</option>
                <option value="same_gender">Same gender preferred</option>
              </Select>
            </div>

            <Textarea
              label="Travel Bio / Notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            <div className="flex items-center justify-between pt-2">
              <Button type="button" variant="danger" size="sm" onClick={() => setDeactivateOpen(true)}>
                Deactivate Account
              </Button>
              <Button type="submit" loading={saving}>
                Save Preferences
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={deactivateOpen}
        onClose={() => setDeactivateOpen(false)}
        onConfirm={handleDeactivate}
        title="Deactivate your account?"
        description="You will be signed out and unable to log in until an administrator reactivates your account."
        confirmLabel="Deactivate Account"
      />
    </div>
  );
}
