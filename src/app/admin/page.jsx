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

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const [days, setDays] = useState(30);
  const [overview, setOverview] = useState(null);
  const [reports, setReports] = useState([]);
  const [users, setUsers] = useState([]);
  const [landmarks, setLandmarks] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [activity, setActivity] = useState({ recentRides: [], recentRequests: [] });

  const [newLandmark, setNewLandmark] = useState({
    name: '',
    category: 'campus_gate',
    isCampusPickup: true,
    isDestination: false,
    latitude: '22.3149',
    longitude: '87.3105',
    aliases: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const [ov, rep, usr, lm, aud, act] = await Promise.all([
        apiFetch(`/api/admin/overview?days=${days}`),
        apiFetch('/api/admin/reports'),
        apiFetch('/api/admin/users'),
        apiFetch('/api/landmarks?includeInactive=true'),
        apiFetch('/api/admin/audit-logs?limit=25'),
        apiFetch('/api/admin/activity'),
      ]);
      setOverview(ov);
      setReports(rep.reports || []);
      setUsers(usr.users || []);
      setLandmarks(lm.landmarks || []);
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
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      toast({ title: `User ${action}d`, type: 'success' });
      await loadAll();
    } catch (err) {
      toast({ title: 'Action failed', message: err.message, type: 'error' });
    }
  }

  async function handleAddLandmark(e) {
    e.preventDefault();
    try {
      await apiFetch('/api/landmarks', {
        method: 'POST',
        body: JSON.stringify({
          name: newLandmark.name,
          category: newLandmark.category,
          isCampusPickup: Boolean(newLandmark.isCampusPickup),
          isDestination: Boolean(newLandmark.isDestination),
          latitude: Number(newLandmark.latitude),
          longitude: Number(newLandmark.longitude),
          aliases: newLandmark.aliases
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      toast({ title: 'Landmark added', type: 'success' });
      setNewLandmark({ ...newLandmark, name: '', aliases: '' });
      await loadAll();
    } catch (err) {
      toast({ title: 'Could not add landmark', message: err.message, type: 'error' });
    }
  }

  async function toggleLandmark(id, currentActive) {
    try {
      await apiFetch(`/api/landmarks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !currentActive }),
      });
      await loadAll();
    } catch (err) {
      toast({ title: 'Update failed', message: err.message, type: 'error' });
    }
  }

  if (authLoading) return <div className="p-8 text-sm text-slate-500">Loading...</div>;
  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-2">
        <Shield className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="text-xl font-bold text-slate-900">Administrator Access Required</h1>
        <p className="text-sm text-slate-600">Sign in with an administrator account to view platform analytics and moderation controls.</p>
      </div>
    );
  }

  const m = overview?.metrics || {};
  const maxStatusCount = Math.max(
    1,
    ...(overview?.charts?.ridesByStatus || []).map((item) => item.count)
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Analytics &amp; Moderation</h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time MongoDB aggregations, landmark governance, moderation queue, and audit trail.
          </p>
        </div>

        <Select value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
        </Select>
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
            <CardContent>
              <p className="text-xs text-slate-500">{kpi.label}</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{kpi.val ?? 0}</p>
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
              <div key={row.status} className="space-y-1">
                <div className="flex justify-between text-xs font-medium">
                  <span className="capitalize text-slate-700">{row.status}</span>
                  <span>{row.count}</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-sky-600"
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
              <p className="text-sm text-slate-500">No reports submitted.</p>
            ) : (
              reports.map((rep) => (
                <div key={rep.id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      {rep.targetType.toUpperCase()} • {rep.reasonCategory}
                    </span>
                    <Badge tone={rep.status === 'open' ? 'rose' : 'slate'}>{rep.status}</Badge>
                  </div>
                  <p className="text-slate-600">{rep.description}</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="emerald" onClick={() => handleReportAction(rep.id, 'resolved')}>
                      Resolve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => handleReportAction(rep.id, 'dismissed')}>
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
          <CardHeader>
            <CardTitle>Approved Pickup &amp; Destination Landmarks</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddLandmark} className="grid gap-2 sm:grid-cols-2 border-b border-slate-100 pb-4">
              <Input
                placeholder="Landmark name"
                required
                value={newLandmark.name}
                onChange={(e) => setNewLandmark({ ...newLandmark, name: e.target.value })}
              />
              <Select
                value={newLandmark.category}
                onChange={(e) => setNewLandmark({ ...newLandmark, category: e.target.value })}
              >
                <option value="campus_gate">Campus Gate</option>
                <option value="campus_building">Campus Building</option>
                <option value="hostel">Hostel</option>
                <option value="airport">Airport</option>
                <option value="railway_station">Railway Station</option>
                <option value="bus_terminal">Bus Terminal</option>
                <option value="city_hub">City Hub</option>
              </Select>
              <Input
                placeholder="Latitude"
                value={newLandmark.latitude}
                onChange={(e) => setNewLandmark({ ...newLandmark, latitude: e.target.value })}
              />
              <Input
                placeholder="Longitude"
                value={newLandmark.longitude}
                onChange={(e) => setNewLandmark({ ...newLandmark, longitude: e.target.value })}
              />
              <Input
                placeholder="Aliases (comma separated)"
                value={newLandmark.aliases}
                onChange={(e) => setNewLandmark({ ...newLandmark, aliases: e.target.value })}
              />
              <div className="flex items-center gap-3 text-xs">
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={newLandmark.isCampusPickup}
                    onChange={(e) => setNewLandmark({ ...newLandmark, isCampusPickup: e.target.checked })}
                  />
                  Pickup
                </label>
                <label className="flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={newLandmark.isDestination}
                    onChange={(e) => setNewLandmark({ ...newLandmark, isDestination: e.target.checked })}
                  />
                  Dest
                </label>
                <Button type="submit" size="sm">
                  Add
                </Button>
              </div>
            </form>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {landmarks.map((lm) => (
                <div
                  key={lm._id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{lm.name}</span>
                    <span className="ml-2 text-slate-500">
                      ({lm.category}) {lm.isCampusPickup ? '• Campus Pickup' : ''}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => toggleLandmark(lm._id, lm.isActive)}
                  >
                    {lm.isActive ? 'Disable' : 'Enable'}
                  </Button>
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
            {users.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {u.name} ({u.role})
                  </p>
                  <p className="text-slate-500">
                    {u.email} • Status: {u.accountStatus} • {u.isVerified ? 'Verified' : 'Unverified'}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {!u.isVerified && (
                    <Button size="sm" variant="outline" onClick={() => handleUserAction(u.id, 'verify')}>
                      Verify
                    </Button>
                  )}
                  {u.accountStatus === 'active' && u.role !== 'admin' ? (
                    <Button size="sm" variant="danger" onClick={() => handleUserAction(u.id, 'suspend')}>
                      Suspend
                    </Button>
                  ) : u.accountStatus === 'suspended' ? (
                    <Button size="sm" variant="emerald" onClick={() => handleUserAction(u.id, 'activate')}>
                      Activate
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Ride &amp; Booking Activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-72 overflow-y-auto text-xs">
            {(activity.recentRides || []).map((r) => (
              <div key={r.id} className="flex justify-between rounded border border-slate-200 p-2">
                <span>
                  {r.pickupLandmarkId?.name} → {r.destinationLandmarkId?.name} (Host: {r.hostId?.name})
                </span>
                <Badge tone="slate">{r.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Audit Logs (Sanitized)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-72 overflow-y-auto text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="rounded border border-slate-200 p-2">
                <div className="flex justify-between font-semibold text-slate-800">
                  <span>{log.action}</span>
                  <span className="text-slate-400">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="text-slate-500">
                  Actor: {log.actorId?.name || 'System'} • Entity: {log.entityType} ({log.entityId})
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
