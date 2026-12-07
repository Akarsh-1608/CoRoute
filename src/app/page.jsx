import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, Lock, MapPinned, ShieldCheck, Zap } from 'lucide-react';
import { RoutePlanner } from '@/components/rides/RoutePlanner.jsx';

export default function LandingPage() {
  const pillars = [
    {
      icon: MapPinned,
      tag: 'Approved Pickups',
      title: 'Gate-to-Anywhere Routing',
      desc: 'Board safely at admin-approved campus gates and hostels, while searching or pinning any airport, rail station, or city landmark.',
    },
    {
      icon: Lock,
      tag: 'Zero Double-Booking',
      title: 'Atomic Seat & Fare Sync',
      desc: 'Transactional seat holds prevent race conditions and recalculate the per-rider split automatically as verified co-riders join.',
    },
    {
      icon: ShieldCheck,
      tag: 'Verified Community',
      title: 'Trusted Ride Groups & Chat',
      desc: 'Verified student accounts, private confirmed group chat, host pickup instructions, and mutual post-ride ratings.',
    },
  ];

  return (
    <div className="bg-background text-foreground">
      <section className="border-b border-border bg-background">
        <div className="mx-auto max-w-7xl px-4 pt-6 pb-10 sm:px-6 sm:pt-10 sm:pb-14 lg:px-8">
          <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-lime-border bg-lime px-3 py-1 text-xs font-semibold text-lime-foreground shadow-xs">
                <Zap className="h-3.5 w-3.5" />
                Live Campus Carpooling • Instant Seat Splits
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl sm:leading-[1.06]">
                Leave campus together, split every mile.
              </h1>
              <p className="max-w-xl text-sm text-muted-foreground leading-relaxed sm:text-base">
                Choose an approved campus pickup, pin any real destination on the map, and book verified co-rider seats in seconds.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/rides/new"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                Offer a ride
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/rides/search"
                className="inline-flex min-h-11 items-center rounded-xl border border-border bg-surface-elevated px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:border-border-strong hover:bg-surface-secondary"
              >
                All routes
              </Link>
            </div>
          </div>

          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-surface p-8 text-sm text-muted">
                Loading live map &amp; booking panel...
              </div>
            }
          >
            <RoutePlanner variant="hero" />
          </Suspense>
        </div>
      </section>

      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Midnight × Citrus Experience
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Built for fast campus coordination.
              </h2>
            </div>
            <span className="inline-flex items-center gap-2 self-start rounded-full border border-border bg-surface-secondary px-3 py-1 text-xs font-medium text-foreground">
              <span className="h-2 w-2 rounded-full bg-lime border border-lime-border" />
              Real-time seats &amp; geocoded routes
            </span>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {pillars.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-border bg-background p-5 space-y-3 transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[var(--shadow-sm)]"
                >
                  <div className="flex items-center justify-between">
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full border border-lime-border bg-lime-surface px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="text-base font-bold tracking-tight text-foreground">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{item.desc}</p>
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
            <p className="text-sm text-muted-foreground">
              Sign up to offer empty seats or lock in your ride group before departure.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/register"
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary-hover"
            >
              Create free account
            </Link>
            <Link
              href="/analytics/matching"
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-border bg-surface px-5 py-2 text-sm font-semibold text-foreground transition-colors hover:border-border-strong hover:bg-surface-secondary"
            >
              View matching lab
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
