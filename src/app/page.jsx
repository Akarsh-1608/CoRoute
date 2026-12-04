import { Suspense } from 'react';
import Link from 'next/link';
import { ArrowRight, Lock, Navigation, ShieldCheck, Sparkles } from 'lucide-react';
import { RoutePlanner } from '@/components/rides/RoutePlanner.jsx';

export default function LandingPage() {
  const pillars = [
    {
      icon: Sparkles,
      title: 'Two-Stage Explainable Matching',
      desc: 'Google Places and alias disambiguation resolve destinations cleanly, then deterministic scoring ranks routes by destination (50%), time overlap (30%), and pickup proximity (20%).',
    },
    {
      icon: Lock,
      title: 'Transactional Seat Locking',
      desc: 'MongoDB multi-document transactions prevent last-seat race conditions, keep confirmed ride groups in sync, and recalculate per-person fare splits automatically.',
    },
    {
      icon: ShieldCheck,
      title: 'Verified Campus Trust',
      desc: 'Academic email verification, private confirmed-member group chat, post-trip ratings, and administrator moderation keep shared travel safe and accountable.',
    },
  ];

  return (
    <div className="bg-slate-50">
      <section className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200/80 bg-blue-50/70 px-3 py-1 text-xs font-medium text-blue-700">
                <Navigation className="h-3 w-3" />
                Intelligent Campus &amp; Transit Route Planner
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
                Plan your route. Split the ride.
              </h1>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Search real-world locations, compare travel distances and departure windows, and
                ride with verified students.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/rides/new"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50"
              >
                Publish a Ride
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          <Suspense
            fallback={
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
                Loading route planner...
              </div>
            }
          >
            <RoutePlanner variant="hero" />
          </Suspense>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-5 md:grid-cols-3">
          {pillars.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="mb-3.5 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <h2 className="text-base font-semibold tracking-tight text-slate-950">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
