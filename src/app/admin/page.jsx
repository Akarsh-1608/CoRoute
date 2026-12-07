'use client';

import { useCallback, useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Input, Select } from '@/components/ui/Input.jsx';
import { ConfirmDialog } from '@/components/ui/Modal.jsx';

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const [days, setDays] = useState(30);
  const [overview, setOverview] = useState(null);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [pickupPoints, setPickupPoints] = useState([]);
  const [pickupCounts, setPickupCounts] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [pickupFilter, setPickupFilter] = useState('all');
  const [editingPickup, setEditingPickup] = useState(null);
  const [unverifyTarget, setUnverifyTarget] = useState(null);
  const [userActionBusyId, setUserActionBusyId] = useState('');
  const [auditLogs, setAuditLogs] = useState([]);
  const [activity, setActivity] = useState({ recentRides: [], recentRequests: [] });

  const [newPickup, setNewPickup] = useState({
    name: '',
    category: 'campus_gate',
    latitude: '22.3149',
    longitude: '87.3105',
    aliases: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const [ov, rep, usr, pk, aud, act] = await Promise.all([
        apiFetch(`/api/admin/overview?days=${days}`),
        apiFetch('/api/admin/reports'),
        apiFetch('/api/admin/users'),
        apiFetch('/api/admin/pickup-points'),
        apiFetch('/api/admin/audit-logs?limit=25'),
        apiFetch('/api/admin/activity'),
      ]);
      setOverview(ov);
      setReports(rep.reports || []);
      setUsers(usr.users || []);
      setPickupPoints(pk.pickupPoints || []);
      setPickupCounts(pk.counts || { total: 0, pending: 0, approved: 0, rejected: 0 });
      setAuditLogs(aud.logs || []);
      setActivity(act);
    } catch (err) {
      toast({ title: 'Admin load failed', message: err.message, type: 'error' });
    }
  }, [days, toast]);

  useEffect(() => {
    if (user?.role === 'admin') loadAll();
  }, [user, loadAll]);

  async function handleReportAction(reportId, status) {
    try {
      await apiFetch(`/api/admin/reports/${reportId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, resolutionNotes: `Marked ${status} by administrator.` }),
      });
      toast({ title: `Report ${status}`, type: 'success' });
      await loadAll();
    } catch (err) {
      toast({ title: 'Action failed', message: err.message, type: 'error' });
    }
  }

  async function handleUserAction(userId, action) {
    setUserActionBusyId(userId);
    try {
      const data = await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });

      if (data?.user) {
        setUsers((prev) =>
          prev.map((item) => (item.id === userId ? { ...item, ...data.user } : item))
        );
      }

      const labelMap = {
        verify: 'Email verified',
        unverify: 'Email verification revoked',
        suspend: 'User suspended',
        activate: 'User activated',
      };
      toast({ title: labelMap[action] || 'User updated', type: 'success' });
      setUnverifyTarget(null);
      await loadAll();
    } catch (err) {
      toast({ title: 'Action failed', message: err.message, type: 'error' });
    } finally {
      setUserActionBusyId('');
    }
  }

  async function handleAddPickupPoint(e) {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/pickup-points', {
        method: 'POST',
        body: JSON.stringify({
          name: newPickup.name,
          category: newPickup.category,
          isCampusPickup: true,
          approvalStatus: 'approved',
          isDestination: false,
          latitude: Number(newPickup.latitude),
          longitude: Number(newPickup.longitude),
          aliases: newPickup.aliases
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      toast({ title: 'Campus pickup point added', type: 'success' });
      setNewPickup({ ...newPickup, name: '', aliases: '' });
      await loadAll();
    } catch (err) {
      toast({ title: 'Could not add campus pickup point', message: err.message, type: 'error' });
    }
  }

  async function handlePickupAction(id, payload) {
    try {
      await apiFetch(`/api/admin/pickup-points/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      toast({ title: 'Campus pickup point updated', type: 'success' });
      setEditingPickup(null);
      await loadAll();
    } catch (err) {
      toast({ title: 'Update failed', message: err.message, type: 'error' });
    }
  }

  if (authLoading) return <div className="mx-auto max-w-[1280px] px-4 py-12 text-[14px] text-muted-foreground">Loading...</div>;
  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-3">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-destructive/30 bg-destructive-surface text-destructive">
          <Shield className="h-5 w-5" />
        </div>
        <h1 className="text-[22px] font-medium text-foreground">Administrator access required</h1>
        <p className="text-[14px] text-muted-foreground">
          Sign in with an administrator account to view platform analytics, approve pickup points, and moderate accounts.
        </p>
      </div>
    );
  }

  const m = overview?.metrics || {};
  const maxStatusCount = Math.max(
    1,
    ...(overview?.charts?.ridesByStatus || []).map((item) => item.count)
  );

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[12px] font-medium uppercase tracking-[0.4px] text-muted-foreground">
            Governance &amp; Operations
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.5px] text-foreground sm:text-[28px] break-words">
            Admin dashboard &amp; moderation
          </h1>
          <p className="mt-1 text-[14px] text-muted-foreground">
            Campus pickup approval queue, ride telemetry, moderation reports, and account controls.
          </p>
        </div>

        <div className="w-full sm:w-auto">
          <Select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Total Students', val: m.totalStudents },
          { label: 'Verified Students', val: m.verifiedStudents },
          { label: 'Total Rides', val: m.totalRides },
          { label: 'Active / Completed', val: `${m.activeRides || 0} / ${m.completedRides || 0}` },
          { label: 'Successful Matches', val: `${m.successfulMatches || 0} / ${m.totalRequests || 0}` },
          { label: 'Avg Riders / Ride', val: m.avgPassengersPerRide },
          { label: 'Total Shared Fare', val: `₹${m.estimatedTotalSharedFare || 0}` },
          { label: 'Cancellation Rate', val: `${m.cancellationRate || 0}%` },
          { label: 'Open Reports', val: m.openReportsCount },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="p-4">
              <p className="text-[12px] text-muted-foreground">{kpi.label}</p>
              <p className="mt-1 text-[20px] font-semibold text-foreground tabular-nums">{kpi.val ?? 0}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Rides by Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {(overview?.charts?.ridesByStatus || []).map((row) => (
              <div key={row.status} className="space-y-1.5">
                <div className="flex justify-between text-[12px] font-medium">
                  <span className="capitalize text-foreground/85">{row.status}</span>
                  <span className="text-foreground tabular-nums">{row.count}</span>
                </div>
                <div className="h-2 rounded-full bg-surface-secondary overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.round((row.count / maxStatusCount) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Moderation Reports Queue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 max-h-80 overflow-y-auto">
            {reports.length === 0 ? (
              <p className="text-[14px] text-muted-foreground">No reports submitted.</p>
            ) : (
              reports.map((rep) => (
                <div key={rep.id} className="rounded-xl border border-border bg-surface-secondary p-3 text-[12px] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">
                      {rep.targetType.toUpperCase()} • {rep.reasonCategory}
                    </span>
                    <Badge tone={rep.status === 'open' ? 'rose' : 'slate'}>{rep.status}</Badge>
                  </div>
                  <p className="text-foreground/85">{rep.description}</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="emerald" onClick={() => handleReportAction(rep.id, 'resolved')}>
                      Resolve
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => handleReportAction(rep.id, 'dismissed')}>
                      Dismiss
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="space-y-1">
            <CardTitle>Campus Pickup Points Approval Queue</CardTitle>
            <p className="text-[12px] text-muted-foreground">
              Only campus pickup points require admin approval. Student destinations never enter this queue.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddPickupPoint} className="grid gap-2.5 sm:grid-cols-2 border-b border-border pb-4">
              <Input
                placeholder="Campus pickup name (e.g. Gate 2 Bus Stop)"
                required
                value={newPickup.name}
                onChange={(e) => setNewPickup({ ...newPickup, name: e.target.value })}
              />
              <Select
                value={newPickup.category}
                onChange={(e) => setNewPickup({ ...newPickup, category: e.target.value })}
              >
                <option value="campus_gate">Campus Gate</option>
                <option value="campus_building">Campus Building</option>
                <option value="hostel">Hostel</option>
                <option value="other">Other Campus Hub</option>
              </Select>
              <Input
                placeholder="Latitude"
                value={newPickup.latitude}
                onChange={(e) => setNewPickup({ ...newPickup, latitude: e.target.value })}
              />
              <Input
                placeholder="Longitude"
                value={newPickup.longitude}
                onChange={(e) => setNewPickup({ ...newPickup, longitude: e.target.value })}
              />
              <Input
                placeholder="Aliases (comma separated)"
                value={newPickup.aliases}
                onChange={(e) => setNewPickup({ ...newPickup, aliases: e.target.value })}
              />
              <div className="flex items-center justify-end">
                <Button type="submit" size="sm">
                  Add approved pickup
                </Button>
              </div>
            </form>

            <div className="flex flex-wrap gap-1.5 text-[12px]">
              {[
                { key: 'all', label: `All (${pickupCounts.total || pickupPoints.length})` },
                { key: 'pending', label: `Pending (${pickupCounts.pending || 0})` },
                { key: 'approved', label: `Approved (${pickupCounts.approved || 0})` },
                { key: 'rejected', label: `Rejected (${pickupCounts.rejected || 0})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setPickupFilter(tab.key)}
                  className={`rounded-full border px-3 py-1 font-medium transition-colors cursor-pointer ${
                    pickupFilter === tab.key
                      ? 'border-border-strong bg-surface-elevated text-foreground'
                      : 'border-transparent bg-surface-secondary text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {pickupPoints
                .filter((p) => pickupFilter === 'all' || p.approvalStatus === pickupFilter)
                .map((lm) => (
                  <div
                    key={lm._id}
                    className="rounded-xl border border-border bg-surface-secondary px-3 py-2.5 text-[12px] space-y-2"
                  >
                    {editingPickup?.id === String(lm._id) ? (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input
                          value={editingPickup.name}
                          onChange={(e) => setEditingPickup({ ...editingPickup, name: e.target.value })}
                        />
                        <Select
                          value={editingPickup.category}
                          onChange={(e) =>
                            setEditingPickup({ ...editingPickup, category: e.target.value })
                          }
                        >
                          <option value="campus_gate">Campus Gate</option>
                          <option value="campus_building">Campus Building</option>
                          <option value="hostel">Hostel</option>
                          <option value="other">Other Campus Hub</option>
                        </Select>
                        <Input
                          placeholder="Latitude"
                          value={editingPickup.latitude}
                          onChange={(e) =>
                            setEditingPickup({ ...editingPickup, latitude: e.target.value })
                          }
                        />
                        <Input
                          placeholder="Longitude"
                          value={editingPickup.longitude}
                          onChange={(e) =>
                            setEditingPickup({ ...editingPickup, longitude: e.target.value })
                          }
                        />
                        <Input
                          placeholder="Aliases (comma separated)"
                          value={editingPickup.aliases}
                          onChange={(e) =>
                            setEditingPickup({ ...editingPickup, aliases: e.target.value })
                          }
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setEditingPickup(null)}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            onClick={() =>
                              handlePickupAction(lm._id, {
                                name: editingPickup.name,
                                category: editingPickup.category,
                                latitude: Number(editingPickup.latitude),
                                longitude: Number(editingPickup.longitude),
                                aliases: editingPickup.aliases
                                  .split(',')
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              })
                            }
                          >
                            Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-medium text-foreground">{lm.name}</span>
                          <span className="ml-2 text-muted-foreground">({lm.category})</span>
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            <Badge
                              tone={
                                lm.approvalStatus === 'approved'
                                  ? 'emerald'
                                  : lm.approvalStatus === 'rejected'
                                  ? 'rose'
                                  : 'amber'
                              }
                            >
                              {lm.approvalStatus || 'approved'}
                            </Badge>
                            {!lm.isActive && <Badge tone="slate">inactive</Badge>}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {lm.approvalStatus !== 'approved' && (
                            <Button
                              size="sm"
                              variant="emerald"
                              onClick={() => handlePickupAction(lm._id, { action: 'approve' })}
                            >
                              Approve
                            </Button>
                          )}
                          {lm.approvalStatus !== 'rejected' && (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => handlePickupAction(lm._id, { action: 'reject' })}
                            >
                              Reject
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              setEditingPickup({
                                id: String(lm._id),
                                name: lm.name,
                                category: lm.category,
                                latitude: String(lm.latitude),
                                longitude: String(lm.longitude),
                                aliases: (lm.aliases || []).join(', '),
                              })
                            }
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              handlePickupAction(lm._id, {
                                action: lm.isActive ? 'deactivate' : 'activate',
                              })
                            }
                          >
                            {lm.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Student Account Controls</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-96 overflow-y-auto">
            {users.map((u) => {
              const isSelf = String(u.id) === String(user.id);
              const isBusy = userActionBusyId === u.id;
              return (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-border bg-surface-secondary px-3 py-2.5 text-[12px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="font-medium text-foreground break-words">
                        {u.name} <span className="text-muted-foreground">({u.role})</span>
                      </p>
                      <Badge tone={u.isVerified ? 'emerald' : 'amber'}>
                        {u.isVerified ? 'Verified' : 'Unverified'}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground mt-0.5 break-all">
                      {u.email} • {u.accountStatus}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {!u.isVerified ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={isBusy}
                        onClick={() => handleUserAction(u.id, 'verify')}
                      >
                        Verify email
                      </Button>
                    ) : !isSelf ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isBusy}
                        onClick={() => setUnverifyTarget(u)}
                      >
                        Unverify email
                      </Button>
                    ) : null}
                    {u.accountStatus === 'active' && u.role !== 'admin' ? (
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={isBusy}
                        onClick={() => handleUserAction(u.id, 'suspend')}
                      >
                        Suspend
                      </Button>
                    ) : u.accountStatus === 'suspended' ? (
                      <Button
                        size="sm"
                        variant="emerald"
                        disabled={isBusy}
                        onClick={() => handleUserAction(u.id, 'activate')}
                      >
                        Activate
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Ride &amp; Booking Activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-72 overflow-y-auto text-[12px]">
            {(activity.recentRides || []).map((r) => (
              <div key={r.id} className="flex flex-col gap-1.5 rounded-xl border border-border bg-surface-secondary p-2.5 sm:flex-row sm:items-center sm:justify-between">
                <span className="min-w-0 break-words text-foreground/85">
                  {r.pickupLandmarkId?.name} → {r.destinationName || r.destinationLandmarkId?.name}{' '}
                  <span className="text-muted-foreground">(Host: {r.hostId?.name})</span>
                </span>
                <Badge tone="slate" className="self-start sm:self-auto shrink-0">{r.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Audit Logs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-72 overflow-y-auto text-[12px]">
            {auditLogs.map((log) => (
              <div key={log.id} className="rounded-xl border border-border bg-surface-secondary p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1 font-medium text-foreground">
                  <span className="font-mono text-[11px] break-all">{log.action}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-0.5 text-muted-foreground break-all">
                  Actor: {log.actorId?.name || 'System'} • Entity: {log.entityType} ({log.entityId})
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
      <ConfirmDialog
        open={Boolean(unverifyTarget)}
        onClose={() => setUnverifyTarget(null)}
        onConfirm={() => unverifyTarget && handleUserAction(unverifyTarget.id, 'unverify')}
        loading={Boolean(userActionBusyId)}
        title="Revoke email verification?"
        description={
          unverifyTarget
            ? `${unverifyTarget.name} (${unverifyTarget.email}) will immediately be marked Unverified and blocked from publishing rides or requesting seats until they verify their email again. Their account, rides, requests, and password remain intact.`
            : ''
        }
        confirmLabel="Unverify email"
        confirmVariant="danger"
      />
    </div>
  );
}
