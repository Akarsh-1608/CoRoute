'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Link2 } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Button } from '@/components/ui/Button.jsx';

export default function AcceptInvitePage() {
  const { token } = useParams();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [joining, setJoining] = useState(false);

  async function handleJoin() {
    setJoining(true);
    try {
      const data = await apiFetch(`/api/invites/${token}/join`, { method: 'POST' });
      if (data.joined && data.groupId) {
        toast({ title: 'Joined ride group', type: 'success' });
        router.push(`/groups/${data.groupId}`);
      } else {
        toast({
          title: 'Request submitted via invite',
          message: 'Host approval required before accessing private group details.',
          type: 'success',
        });
        router.push('/my-requests');
      }
    } catch (err) {
      toast({ title: 'Invite error', message: err.message, type: 'error' });
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md flex-col justify-center px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2 className="h-4.5 w-4.5 text-primary" />
            Ride group invitation
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted">
            Group details remain private until your verified account joins or receives host approval.
          </p>
          {authLoading ? (
            <p className="text-sm text-muted">Checking session...</p>
          ) : !user ? (
            <Link
              href="/login"
              className="flex min-h-10 w-full items-center justify-center rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
            >
              Sign in to accept invite
            </Link>
          ) : (
            <Button onClick={handleJoin} loading={joining} className="w-full">
              Validate &amp; request seat
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
