'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Copy, Link2, Star, Trash2, Users } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Badge, VerifiedBadge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Input, Textarea } from '@/components/ui/Input.jsx';
import { GroupChatPanel } from '@/components/chat/GroupChatPanel.jsx';

export default function RideGroupPage() {
  const { groupId } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();

  const [group, setGroup] = useState(null);
  const [invites, setInvites] = useState([]);
  const [latestInviteUrl, setLatestInviteUrl] = useState('');
  const [coord, setCoord] = useState({ meetingSpotNotes: '', contactNote: '', departureNotes: '' });
  const [loading, setLoading] = useState(true);
  const [savingCoord, setSavingCoord] = useState(false);

  const loadGroup = useCallback(async () => {
    try {
      const data = await apiFetch(`/api/groups/${groupId}`);
      setGroup(data.group);
      setCoord({
        meetingSpotNotes: data.group.coordinationDetails?.meetingSpotNotes || '',
        contactNote: data.group.coordinationDetails?.contactNote || '',
        departureNotes: data.group.coordinationDetails?.departureNotes || '',
      });
      if (data.group.isHost) {
        const inv = await apiFetch(`/api/groups/${groupId}/invites`).catch(() => ({ invites: [] }));
        setInvites(inv.invites || []);
      }
    } catch (err) {
      toast({ title: 'Access restricted', message: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [groupId, toast]);

  useEffect(() => {
    loadGroup();
  }, [loadGroup]);

  async function saveCoordination(e) {
    e.preventDefault();
    setSavingCoord(true);
    try {
      await apiFetch(`/api/groups/${groupId}`, {
        method: 'PATCH',
        body: JSON.stringify(coord),
      });
      toast({ title: 'Coordination details updated', type: 'success' });
    } catch (err) {
      toast({ title: 'Update failed', message: err.message, type: 'error' });
    } finally {
      setSavingCoord(false);
    }
  }

  async function createInvite() {
    try {
      const data = await apiFetch(`/api/groups/${groupId}/invites`, {
        method: 'POST',
        body: JSON.stringify({ label: 'Co-Rider Invite', expiresInHours: 24, maxUses: 4, requireApproval: true }),
      });
      setLatestInviteUrl(data.invite.inviteUrl);
      const inv = await apiFetch(`/api/groups/${groupId}/invites`);
      setInvites(inv.invites || []);
      toast({ title: 'Invite link created', type: 'success' });
    } catch (err) {
      toast({ title: 'Could not create invite', message: err.message, type: 'error' });
    }
  }

  async function revokeInvite(inviteId) {
    try {
      await apiFetch(`/api/groups/${groupId}/invites/${inviteId}`, { method: 'DELETE' });
      const inv = await apiFetch(`/api/groups/${groupId}/invites`);
      setInvites(inv.invites || []);
      toast({ title: 'Invite revoked', type: 'info' });
    } catch (err) {
      toast({ title: 'Revoke failed', message: err.message, type: 'error' });
    }
  }

  async function submitRating(rateeId, roleRated, score) {
    try {
      await apiFetch('/api/ratings', {
        method: 'POST',
        body: JSON.stringify({
          rideId: group.rideId,
          rateeId,
          roleRated,
          score,
          comment: 'Smooth campus ride experience.',
        }),
      });
      toast({ title: 'Rating submitted', type: 'success' });
      await loadGroup();
    } catch (err) {
      toast({ title: 'Rating failed', message: err.message, type: 'error' });
    }
  }

  if (loading) return <div className="mx-auto max-w-[1280px] px-4 py-12 text-[14px] text-muted-foreground">Loading ride group...</div>;
  if (!group) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-3">
        <h1 className="text-[22px] font-medium text-foreground">Confirmed ride group restricted</h1>
        <p className="text-[14px] text-muted-foreground">
          Only confirmed members and the ride host can access group coordination details and chat.
        </p>
        <Link href="/rides/search" className="text-[14px] font-medium text-primary hover:underline">
          Back to ride discovery
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-medium uppercase tracking-[0.4px] text-muted-foreground">Confirmed Ride Group</p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold tracking-[-0.4px] text-foreground sm:text-[28px] break-words">
              {group.ride?.pickupLandmarkId?.name} → {group.ride?.destinationName || group.ride?.destinationLandmarkId?.name}
            </h1>
            <Badge tone={group.status === 'active' ? 'emerald' : 'slate'}>{group.status}</Badge>
          </div>
          <p className="mt-1 text-[13px] text-muted-foreground tabular-nums">
            {group.ride?.departureDate} at {group.ride?.departureTime} • {group.confirmedRiderCount} confirmed riders
          </p>
        </div>

        <Link
          href={`/groups/${groupId}/chat`}
          className="inline-flex min-h-9 items-center rounded-xl border border-border bg-surface px-3.5 py-2 text-[13px] font-medium text-foreground hover:border-border-strong hover:bg-surface-secondary transition-colors"
        >
          Open fullscreen chat
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Estimated Fare Split</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-[14px]">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Total ride fare</span>
                <span className="font-medium text-foreground tabular-nums">{group.fareSplit?.formattedTotal}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Confirmed riders</span>
                <span className="font-medium text-foreground tabular-nums">{group.confirmedRiderCount}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2.5">
                <span className="font-medium text-foreground">Estimated split / person</span>
                <span className="text-[18px] font-semibold text-success tabular-nums">
                  {group.fareSplit?.formattedPerPerson}
                </span>
              </div>
              <p className="text-[12px] text-muted-foreground">{group.fareSplit?.fareExplanation}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                Confirmed Members ({group.members.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {group.members.map((m) => {
                const isSelf = user && String(m.user?.id) === String(user.id);
                const alreadyRated = (group.myRatedUserIds || []).includes(String(m.user?.id));
                const canRate = group.ride?.status === 'completed' && !isSelf && !alreadyRated;
                return (
                  <div
                    key={m.user?.id}
                    className="flex flex-col gap-2 rounded-xl border border-border bg-surface-secondary p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[14px] font-medium text-foreground">{m.user?.name}</span>
                        <Badge tone={m.role === 'host' ? 'indigo' : 'slate'}>{m.role}</Badge>
                      </div>
                      <VerifiedBadge isVerified={m.user?.isVerified} />
                    </div>
                    <p className="text-[12px] text-muted-foreground tabular-nums">
                      Seats: {m.seats} • Rating:{' '}
                      {m.user?.ratingCount > 0 ? Number(m.user.ratingAverage).toFixed(1) : 'New'}
                    </p>
                    {canRate && (
                      <div className="flex items-center gap-1 pt-1">
                        <span className="text-[12px] text-muted-foreground mr-1">Rate:</span>
                        {[1, 2, 3, 4, 5].map((score) => (
                          <button
                            key={score}
                            type="button"
                            onClick={() =>
                              submitRating(m.user.id, m.role === 'host' ? 'host' : 'passenger', score)
                            }
                            className="rounded p-1 text-warning hover:bg-surface-elevated cursor-pointer"
                            title={`Rate ${score} stars`}
                          >
                            <Star className="h-4 w-4 fill-warning" />
                          </button>
                        ))}
                      </div>
                    )}
                    {alreadyRated && (
                      <span className="text-[11px] font-medium text-success">Rated ✓</span>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Pickup &amp; Coordination Details</CardTitle>
            </CardHeader>
            <CardContent>
              {group.isHost ? (
                <form onSubmit={saveCoordination} className="space-y-3">
                  <Input
                    label="Exact meeting spot"
                    value={coord.meetingSpotNotes}
                    onChange={(e) => setCoord({ ...coord, meetingSpotNotes: e.target.value })}
                    placeholder="Near Main Gate security booth"
                  />
                  <Input
                    label="Contact / cab reference"
                    value={coord.contactNote}
                    onChange={(e) => setCoord({ ...coord, contactNote: e.target.value })}
                    placeholder="Shared phone ext or cab info"
                  />
                  <Textarea
                    label="Departure instructions"
                    rows={2}
                    value={coord.departureNotes}
                    onChange={(e) => setCoord({ ...coord, departureNotes: e.target.value })}
                  />
                  <Button type="submit" size="sm" loading={savingCoord}>
                    Save coordination info
                  </Button>
                </form>
              ) : (
                <div className="space-y-2 text-[14px] text-foreground/85">
                  <p>
                    <strong className="text-foreground">Meeting Spot:</strong>{' '}
                    {group.coordinationDetails?.meetingSpotNotes || 'Check group chat with host'}
                  </p>
                  <p>
                    <strong className="text-foreground">Contact Note:</strong>{' '}
                    {group.coordinationDetails?.contactNote || 'Coordinate in chat'}
                  </p>
                  <p>
                    <strong className="text-foreground">Departure Notes:</strong>{' '}
                    {group.coordinationDetails?.departureNotes || 'Arrive 10 minutes early'}
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {group.isHost && (
            <Card>
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-[15px]">
                  <Link2 className="h-4 w-4 text-primary shrink-0" />
                  Group Invite Links
                </CardTitle>
                <Button size="sm" variant="secondary" onClick={createInvite}>
                  Generate link
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {latestInviteUrl && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-primary-border bg-primary-subtle p-2.5 text-[12px]">
                    <span className="min-w-0 flex-1 break-all font-mono text-foreground">{latestInviteUrl}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(latestInviteUrl);
                        toast({ title: 'Invite URL copied', type: 'success' });
                      }}
                      className="text-primary hover:text-primary-hover shrink-0 cursor-pointer"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                  </div>
                )}
                {invites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface-secondary px-3 py-2 text-[12px]"
                  >
                    <div>
                      <p className="font-medium text-foreground">{inv.label}</p>
                      <p className="text-muted-foreground tabular-nums">
                        Uses: {inv.usesCount}/{inv.maxUses} •{' '}
                        {inv.isActive ? 'Active' : 'Inactive'}
                      </p>
                    </div>
                    {inv.isActive && (
                      <button
                        type="button"
                        onClick={() => revokeInvite(inv.id)}
                        className="text-destructive hover:opacity-80 cursor-pointer"
                        title="Revoke invite"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="lg:col-span-7">
          <GroupChatPanel groupId={groupId} />
        </div>
      </div>
    </div>
  );
}
