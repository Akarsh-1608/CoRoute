'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  CarFront,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  Navigation,
  PlusCircle,
  Shield,
  Sparkles,
  UserCircle,
  X,
} from 'lucide-react';
import { useAuth } from './AuthProvider.jsx';
import { ThemeToggle } from './ThemeToggle.jsx';
import { VerifiedBadge } from '@/components/ui/Badge.jsx';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, unreadNotifications, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { href: '/rides/search', label: 'Find Rides', icon: Compass },
    { href: '/analytics/matching', label: 'Matching Lab', icon: Sparkles },
    ...(user
      ? [
          { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { href: '/rides/new', label: 'Offer Ride', icon: PlusCircle },
          { href: '/my-rides', label: 'My Rides', icon: CarFront },
          { href: '/my-requests', label: 'Requests', icon: CarFront },
        ]
      : []),
    ...(user?.role === 'admin' ? [{ href: '/admin', label: 'Admin', icon: Shield }] : []),
  ];

  async function handleLogout() {
    await logout();
    setMobileOpen(false);
    router.push('/login');
  }

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 group shrink-0">
          <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs transition-transform duration-150 group-hover:scale-[1.03] group-hover:bg-primary-hover">
            <Navigation className="h-4 w-4" />
            <span
              className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-lime"
              aria-hidden="true"
            />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold tracking-tight text-foreground">CoRoute</span>
            <span className="hidden xl:inline-flex items-center gap-1 rounded-full border border-lime-border bg-lime-surface px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-foreground">
              Live Campus
            </span>
          </div>
        </Link>

        <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
          {navLinks.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`rounded-xl px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${
                  active
                    ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                    : 'text-muted hover:bg-surface-secondary hover:text-foreground'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:block">
            <ThemeToggle />
          </div>

          {user ? (
            <>
              <Link
                href="/notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-transparent text-muted transition-colors hover:border-border hover:bg-surface hover:text-foreground"
                aria-label="Notifications"
              >
                <Bell className="h-4.5 w-4.5" />
                {unreadNotifications > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground tabular-nums">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </Link>

              <Link
                href="/profile"
                className="hidden sm:flex items-center gap-2 rounded-xl border border-border bg-surface px-2.5 py-1.5 text-sm font-medium text-foreground transition-colors hover:border-border-strong hover:bg-surface-secondary"
              >
                <UserCircle className="h-4 w-4 text-muted" />
                <span className="max-w-24 truncate">{user.name}</span>
                <VerifiedBadge isVerified={user.isVerified} />
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface hover:text-foreground cursor-pointer"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex min-h-9 items-center rounded-xl px-3.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="inline-flex min-h-9 items-center rounded-xl bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
              >
                Get started
              </Link>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-foreground transition-colors hover:bg-surface-secondary lg:hidden cursor-pointer"
            aria-label="Toggle navigation"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-border bg-surface px-4 py-4 lg:hidden space-y-3">
          <div className="flex flex-col gap-1">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-primary text-primary-foreground font-semibold'
                      : 'text-muted-foreground hover:bg-surface-secondary hover:text-foreground'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-primary-foreground' : 'text-muted'}`} />
                  {item.label}
                </Link>
              );
            })}

            {user ? (
              <>
                <Link
                  href="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-medium text-foreground hover:bg-surface-secondary"
                >
                  <span className="min-w-0 break-words">Profile ({user.name})</span>
                  <VerifiedBadge isVerified={user.isVerified} />
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-destructive-foreground hover:bg-destructive-surface cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </>
            ) : (
              <div className="mt-1 grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-11 items-center justify-center rounded-xl border border-border bg-surface text-sm font-medium text-foreground"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex min-h-11 items-center justify-center rounded-xl bg-primary text-sm font-medium text-primary-foreground"
                >
                  Get started
                </Link>
              </div>
            )}
          </div>

          <div className="border-t border-border pt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-xs font-medium text-muted">Appearance</span>
            <ThemeToggle showLabels className="w-full sm:w-auto" />
          </div>
        </div>
      )}
    </header>
  );
}
