'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Navigation } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Input } from '@/components/ui/Input.jsx';
import { PasswordInput } from '@/components/ui/PasswordInput.jsx';
import { Button } from '@/components/ui/Button.jsx';

export default function RegisterPage() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      await refreshUser();
      toast({
        title: 'Account created',
        message: 'Verify your email to publish rides and send seat requests.',
        type: 'success',
      });
      if (data?.devVerificationToken) {
        router.push(`/verify-email?token=${data.devVerificationToken}`);
      } else {
        router.push('/verify-email');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-md flex-col justify-center px-4 py-12">
      <div className="mb-5 flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Navigation className="h-4 w-4" />
        </div>
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">
          CoRoute Onboarding
        </span>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">Create your account</CardTitle>
          <p className="mt-1 text-sm text-muted">
            Register with your email to verify your profile and coordinate rides.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-destructive/30 bg-destructive-surface px-3.5 py-2.5 text-sm text-destructive-foreground">
                {error}
              </div>
            )}

            <Input
              label="Full name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav Sharma"
            />

            <Input
              label="Email address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />

            <PasswordInput
              label="Password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />

            <Button type="submit" loading={loading} className="w-full">
              Create account
            </Button>

            <p className="text-center text-xs text-muted">
              Already registered?{' '}
              <Link href="/login" className="font-semibold text-primary hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
