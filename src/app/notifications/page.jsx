'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent } from '@/components/ui/Card.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { EmptyState } from '@/components/ui/EmptyState.jsx';

export default function NotificationsPage() {
  const { user, refreshNotifications } = useAuth();
  const { toast } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await apiFetch(`/api/notifications?unreadOnly=${unreadOnly}&limit=40`);
      setNotifications(data.notifications || []);
      await refreshNotifications();
    } catch (err) {
      toast({ title: 'Could not load notifications', message: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [unreadOnly, refreshNotifications, toast]);

  useEffect(() => {
    if (user) loadNotifications();
    else setLoading(false);
  }, [user, loadNotifications]);

  async function markRead(notificationId = null) {
    try {
      await apiFetch('/api/notifications', {
        method: 'PATCH',
        body: JSON.stringify(notificationId ? { notificationId } : {}),
      });
      await loadNotifications();
    } catch (err) {
      toast({ title: 'Update failed', message: err.message, type: 'error' });
    }
  }

  if (!user) return <div className="p-8 text-sm text-slate-500">Sign in to view notifications.</div>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Notification Center</h1>
          <p className="mt-1 text-sm text-slate-600">
            Seat approvals, waitlist updates, ride changes, group messages, and departure reminders.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={unreadOnly ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setUnreadOnly((u) => !u)}
          >
            {unreadOnly ? 'Showing Unread' : 'Filter Unread'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => markRead(null)}>
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading notifications...</p>
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You're all caught up"
          description="New ride requests, approvals, reminders, and group updates will appear here."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <Card
              key={n.id}
              className={n.isRead ? 'bg-white' : 'border-sky-200 bg-sky-50/40'}
            >
              <CardContent className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900">{n.title}</span>
                    {!n.isRead && <Badge tone="sky">Unread</Badge>}
                  </div>
                  <p className="text-sm text-slate-600">{n.body}</p>
                  <p className="text-[11px] text-slate-400">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {n.relatedGroupId ? (
                    <Link
                      href={`/groups/${n.relatedGroupId}`}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Open Group
                    </Link>
                  ) : n.relatedRideId ? (
                    <Link
                      href={`/rides/${n.relatedRideId}`}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                      View Ride
                    </Link>
                  ) : null}
                  {!n.isRead && (
                    <Button variant="ghost" size="sm" onClick={() => markRead(n.id)}>
                      Mark Read
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
