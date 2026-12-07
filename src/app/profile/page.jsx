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
import { ThemeToggle } from '@/components/layout/ThemeToggle.jsx';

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

  if (!user) return <div className="mx-auto max-w-4xl px-4 py-12 text-[14px] text-muted-foreground">Sign in to manage your profile.</div>;
  if (!profile) return <div className="mx-auto max-w-4xl px-4 py-12 text-[14px] text-muted-foreground">Loading profile...</div>;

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

  const campusPickups = landmarks.filter((l) => l.isCampusPickup && l.approvalStatus !== 'rejected' && l.approvalStatus !== 'pending');
  const destinations = landmarks.filter((l) => l.isDestination);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[12px] font-medium uppercase tracking-[0.4px] text-muted-foreground">Profile &amp; Settings</p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-[-0.5px] text-foreground sm:text-[28px] break-words">{profile.name}</h1>
            <VerifiedBadge isVerified={profile.isVerified} />
          </div>
          <p className="mt-1 text-[14px] text-muted-foreground break-all">{profile.email}</p>
        </div>
        {!profile.isVerified && (
          <Link
            href="/verify-email"
            className="inline-flex min-h-9 items-center rounded-xl bg-primary px-4 py-2 text-[13px] font-medium text-primary-foreground hover:bg-primary-hover transition-colors"
          >
            Verify email
          </Link>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-[12px] text-muted-foreground">Average Rating</p>
            <p className="mt-1 flex items-center gap-1.5 text-[22px] font-semibold text-foreground tabular-nums">
              <Star className="h-4 w-4 fill-warning text-warning" />
              {profile.ratingCount > 0 ? Number(profile.ratingAverage).toFixed(1) : 'New'}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-[12px] text-muted-foreground">Completed Rides</p>
            <p className="mt-1 text-[22px] font-semibold text-foreground tabular-nums">
              {profile.completedRidesCount || 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-[12px] text-muted-foreground">Hosted Cancellations</p>
            <p className="mt-1 text-[22px] font-semibold text-foreground tabular-nums">
              {profile.cancelledRidesCount || 0}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <p className="text-[12px] text-muted-foreground">Request Cancellations</p>
            <p className="mt-1 text-[22px] font-semibold text-foreground tabular-nums">
              {profile.cancelledRequestsCount || 0}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-foreground">Appearance &amp; Theme</p>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              Choose Light, Dark, or follow your operating system theme automatically.
            </p>
          </div>
          <ThemeToggle showLabels className="w-full sm:w-auto shrink-0" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preferences &amp; Defaults</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            <Input label="Display name" value={name} onChange={(e) => setName(e.target.value)} required />

            <div>
              <p className="mb-2 text-[13px] font-medium text-foreground">Preferred campus pickup points</p>
              <div className="flex flex-wrap gap-2">
                {campusPickups.map((p) => {
                  const active = preferredPickups.includes(p._id);
                  return (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => toggleSelection(preferredPickups, setPreferredPickups, p._id)}
                      className={`rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-primary-border bg-primary-subtle text-primary'
                          : 'border-border bg-surface-secondary text-muted-foreground hover:border-border-strong hover:text-foreground'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-[13px] font-medium text-foreground">Preferred destinations</p>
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
                      className={`rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-success/50 bg-success-surface text-success'
                          : 'border-border bg-surface-secondary text-muted-foreground hover:border-border-strong hover:text-foreground'
                      }`}
                    >
                      {d.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="flex items-center gap-2 text-[13px] text-foreground">
                <input
                  type="checkbox"
                  checked={quietRide}
                  onChange={(e) => setQuietRide(e.target.checked)}
                  className="accent-primary"
                />
                Prefer quiet ride
              </label>
              <label className="flex items-center gap-2 text-[13px] text-foreground">
                <input
                  type="checkbox"
                  checked={luggageFlexible}
                  onChange={(e) => setLuggageFlexible(e.target.checked)}
                  className="accent-primary"
                />
                Luggage-friendly
              </label>
              <Select
                label="Co-rider preference"
                value={genderPreference}
                onChange={(e) => setGenderPreference(e.target.value)}
              >
                <option value="any">Any verified student</option>
                <option value="same_gender">Same gender preferred</option>
              </Select>
            </div>

            <Textarea
              label="Travel bio / notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button type="button" variant="danger" size="sm" onClick={() => setDeactivateOpen(true)}>
                Deactivate account
              </Button>
              <Button type="submit" loading={saving}>
                Save preferences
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
