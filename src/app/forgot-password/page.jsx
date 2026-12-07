'use client';

import { Suspense, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiFetch } from '@/lib/apiClient.js';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Input } from '@/components/ui/Input.jsx';
import { PasswordInput } from '@/components/ui/PasswordInput.jsx';
import { Button } from '@/components/ui/Button.jsx';

function ForgotPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { toast } = useToast();
  const tokenFromUrl = searchParams.get('token') || '';

  const [email, setEmail] = useState('');
  const [token, setToken] = useState(tokenFromUrl);
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState(tokenFromUrl ? 'reset' : 'request');
  const [loading, setLoading] = useState(false);
  const [devToken, setDevToken] = useState('');

  async function requestReset(e) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      if (data?.devResetToken) {
        setDevToken(data.devResetToken);
        setToken(data.devResetToken);
      }
      toast({ title: 'Reset instructions sent', message: data.message, type: 'success' });
      setStep('reset');
    } catch (err) {
      toast({ title: 'Request failed', message: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }

  async function submitReset(e) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password: newPassword }),
      });
      toast({ title: 'Password updated', message: 'You can now sign in.', type: 'success' });
      router.push('/login');
    } catch (err) {
      toast({ title: 'Reset failed', message: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">
          {step === 'request' ? 'Reset your password' : 'Set a new password'}
        </CardTitle>
        <p className="mt-1 text-sm text-muted">
          {step === 'request'
            ? 'Enter your registered email address to receive a password reset token.'
            : 'Enter your reset token and choose a new password.'}
        </p>
      </CardHeader>
      <CardContent>
        {step === 'request' ? (
          <form onSubmit={requestReset} className="space-y-4">
            <Input
              label="Email address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
            <Button type="submit" loading={loading} className="w-full">
              Send reset token
            </Button>
            <p className="text-center text-xs text-muted">
              <Link href="/login" className="font-medium text-primary hover:underline">
                Back to sign in
              </Link>
            </p>
          </form>
        ) : (
          <form onSubmit={submitReset} className="space-y-4">
            {devToken && (
              <div className="rounded-xl border border-info/30 bg-info-surface p-3 text-xs text-info-foreground">
                Development reset token prefilled because outbound SMTP is not configured.
              </div>
            )}
            <Input
              label="Reset token"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            <PasswordInput
              label="New password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Button type="submit" loading={loading} className="w-full">
              Update password
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md flex-col justify-center px-4 py-12">
      <Suspense fallback={<p className="text-sm text-muted">Loading...</p>}>
        <ForgotPasswordForm />
      </Suspense>
    </div>
  );
}
