import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Lock, MapPinned, ShieldCheck } from 'lucide-react';
import { RoutePlanner } from '@/components/rides/RoutePlanner.jsx';

export default function LandingPage() {
  const pillars = [
    {
      icon: MapPinned,
      title: 'Verified Campus Pickups, Any Destination',
      desc: 'Depart safely from admin-approved campus gates and hostels, while searching or pinning any airport, railway station, or city destination.',
    },
    {
      icon: Lock,
      title: 'Atomic Seat & Fare Synchronization',
      desc: 'Transactional seat reservation prevents double booking and automatically updates estimated per-person fare splits as co-riders join.',
    },
    {
      icon: ShieldCheck,
      title: 'Trusted Campus Ride Groups',
      desc: 'Verified accounts, confirmed member chat, host pickup instructions, and mutual post-trip ratings built for dependable travel.',
    },
  ];

  return (
    <div className="bg-background text-foreground">
      <section className="border-b border-border bg-background">
        <div className="mx-auto max-w-7xl px-4 pt-8 pb-12 sm:px-6 sm:pt-12 sm:pb-16 lg:px-8">
          <div className="mb-8 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary-border bg-primary-subtle px-3 py-1 text-xs font-semibold text-primary">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Trusted Campus &amp; Transit Carpooling
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl sm:leading-[1.08]">
                Go together from campus to anywhere.
              </h1>
              <p className="max-w-xl text-base text-muted-foreground leading-relaxed sm:text-lg">
                Pick an approved campus gate, search or pin your real destination on the map, and share rides with verified students.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href="/rides/new"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
              >
                Offer a ride
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/rides/search"
                className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface-elevated px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-secondary"
              >
                Browse routes
              </Link>
            </div>
          </div>

          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-surface p-8 text-sm text-muted">
                Loading route planner...
              </div>
            }
          >
            <RoutePlanner variant="hero" />
          </Suspense>
        </div>
      </section>

      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Built for Campus Mobility
            </p>
            <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Reliable ride coordination from gate to terminal.
            </h2>
          </div>

          <div className="grid gap-8 md:grid-cols-3 md:gap-10">
            {pillars.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="space-y-3 border-t border-border pt-6 md:border-t-0 md:pt-0">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-elevated text-primary shadow-xs">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-semibold tracking-tight text-foreground">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="bg-background">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 py-12 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div className="space-y-1.5 max-w-xl">
            <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Heading to the airport, station, or home for break?
            </h2>
            <p className="text-sm text-muted">
              Create an account to offer seats on your trip or join an upcoming campus ride group.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/register"
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              Create free account
            </Link>
            <Link
              href="/analytics/matching"
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-border bg-surface px-5 py-2 text-sm font-medium text-foreground hover:bg-surface-secondary"
            >
              View matching lab
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
