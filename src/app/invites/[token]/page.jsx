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
        toast({ title: 'Joined ride group!', type: 'success' });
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
    <div className="mx-auto max-w-md px-4 py-16">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-sky-600" />
            Ride Group Invitation
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600">
            Group details remain private until your verified student account joins or receives host approval.
          </p>
          {authLoading ? (
            <p className="text-sm text-slate-500">Checking session...</p>
          ) : !user ? (
            <Link
              href="/login"
              className="block w-full rounded-lg bg-sky-600 py-2.5 text-center text-sm font-medium text-white"
            >
              Sign in to Accept Invite
            </Link>
          ) : (
            <Button onClick={handleJoin} loading={joining} className="w-full">
              Validate &amp; Request Seat
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
