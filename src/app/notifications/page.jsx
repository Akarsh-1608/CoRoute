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

  if (!user) return <div className="mx-auto max-w-4xl px-4 py-12 text-[14px] text-muted-foreground">Sign in to view notifications.</div>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] font-medium uppercase tracking-[0.4px] text-muted-foreground">Activity Feed</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.5px] text-foreground sm:text-[28px] break-words">
            Notification center
          </h1>
          <p className="mt-1 text-[14px] text-muted-foreground">
            Seat approvals, waitlist updates, ride changes, group messages, and departure reminders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={unreadOnly ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setUnreadOnly((u) => !u)}
          >
            {unreadOnly ? 'Showing unread' : 'Filter unread'}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => markRead(null)}>
            <CheckCheck className="h-4 w-4" />
            Mark all read
          </Button>
        </div>
      </div>

      {loading ? (
        <p className="text-[14px] text-muted-foreground">Loading notifications...</p>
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
              featured={!n.isRead}
              className={!n.isRead ? 'border-primary-border' : ''}
            >
              <CardContent className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-[14px] text-foreground break-words">{n.title}</span>
                    {!n.isRead && <Badge tone="sky">Unread</Badge>}
                  </div>
                  <p className="text-[14px] text-foreground/85 break-words">{n.body}</p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {n.relatedGroupId ? (
                    <Link
                      href={`/groups/${n.relatedGroupId}`}
                      className="inline-flex min-h-8 items-center rounded-lg border border-border bg-surface-secondary px-3 py-1.5 text-[12px] font-medium text-foreground hover:border-border-strong hover:bg-surface-elevated transition-colors"
                    >
                      Open group
                    </Link>
                  ) : n.relatedRideId ? (
                    <Link
                      href={`/rides/${n.relatedRideId}`}
                      className="inline-flex min-h-8 items-center rounded-lg border border-border bg-surface-secondary px-3 py-1.5 text-[12px] font-medium text-foreground hover:border-border-strong hover:bg-surface-elevated transition-colors"
                    >
                      View ride
                    </Link>
                  ) : null}
                  {!n.isRead && (
                    <Button variant="ghost" size="sm" onClick={() => markRead(n.id)}>
                      Mark read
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
