'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Input } from '@/components/ui/Input.jsx';
import { Button } from '@/components/ui/Button.jsx';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();

  const [token, setToken] = useState(searchParams.get('token') || '');
  const [loading, setLoading] = useState(false);

  async function handleVerify(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      await refreshUser();
      toast({
        title: 'Email verified',
        message: 'Verified badge unlocked.',
        type: 'success',
      });
      router.push('/dashboard');
    } catch (err) {
      toast({ title: 'Verification failed', message: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/resend-verification', { method: 'POST' });
      if (data?.devVerificationToken) {
        setToken(data.devVerificationToken);
        toast({
          title: 'Verification token generated',
          message: 'Prefilled token for local verification.',
          type: 'info',
        });
      } else {
        toast({ title: 'Verification email sent', type: 'success' });
      }
    } catch (err) {
      toast({ title: 'Could not resend', message: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-success/30 bg-success-surface text-success">
            <ShieldCheck className="h-4.5 w-4.5" />
          </div>
          <CardTitle className="text-xl">Verify your email</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted">
          Email verification is required to publish campus rides or request seats in groups.
        </p>

        <form onSubmit={handleVerify} className="space-y-4">
          <Input
            label="Verification token"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Paste verification token"
          />
          <Button type="submit" loading={loading} className="w-full">
            Confirm verification
          </Button>
        </form>

        {user && !user.isVerified && (
          <Button variant="secondary" onClick={handleResend} loading={loading} className="w-full">
            Resend verification token
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md flex-col justify-center px-4 py-12">
      <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
        <VerifyEmailContent />
      </Suspense>
    </div>
  );
}
