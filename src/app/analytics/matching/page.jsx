'use client';

import { useEffect, useState } from 'react';
import { Sparkles, Play } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';

export default function MatchingAnalyticsPage() {
  const { toast } = useToast();
  const [benchmark, setBenchmark] = useState(null);
  const [logs, setLogs] = useState([]);
  const [running, setRunning] = useState(false);

  async function loadLogs() {
    try {
      const data = await apiFetch('/api/analytics/matching');
      setLogs(data.logs || []);
    } catch {
      // ignore
    }
  }

  async function runBenchmark() {
    setRunning(true);
    try {
      const data = await apiFetch('/api/analytics/matching', { method: 'POST' });
      setBenchmark(data);
    } catch (err) {
      toast({ title: 'Benchmark failed', message: err.message, type: 'error' });
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    loadLogs();
    runBenchmark();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[12px] font-medium uppercase tracking-[0.4px] text-muted-foreground">
            Engine Telemetry
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.5px] text-foreground sm:text-[28px] break-words">
            Two-stage matching analytics
          </h1>
          <p className="mt-1 text-[14px] text-muted-foreground">
            Compare exact alias lookup vs. fuzzy &amp; AI-assisted matching on seeded fixtures, plus explainable 50/30/20 deterministic scoring.
          </p>
        </div>

        <Button onClick={runBenchmark} loading={running}>
          <Play className="h-4 w-4" />
          Re-run benchmark
        </Button>
      </div>

      {benchmark?.comparisons && (
        <div className="space-y-4">
          {benchmark.comparisons.map((item) => (
            <Card key={item.label}>
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    {item.label}: &ldquo;{item.query}&rdquo;
                  </CardTitle>
                  <p className="mt-1 text-[12px] text-muted-foreground">{item.notes}</p>
                </div>
                <Badge tone={item.aiAssistedLookup.needsConfirmation ? 'amber' : 'emerald'}>
                  {item.aiAssistedLookup.needsConfirmation
                    ? 'Requires Student Confirmation'
                    : 'Auto-Resolved'}
                </Badge>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2 text-[12px]">
                <div className="rounded-xl border border-border bg-surface-secondary p-3.5 space-y-2">
                  <div className="flex justify-between font-medium text-foreground">
                    <span>Exact / Fuzzy Lookup (No AI)</span>
                    <span className="font-mono text-muted-foreground tabular-nums">{item.exactLookup.executionTimeMs}ms</span>
                  </div>
                  {item.exactLookup.candidates.length === 0 ? (
                    <p className="text-muted-foreground">No candidates matched.</p>
                  ) : (
                    item.exactLookup.candidates.map((c) => (
                      <div key={c.landmarkId} className="flex justify-between rounded-lg border border-border bg-surface p-2 text-foreground">
                        <span>{c.name} ({c.matchType})</span>
                        <strong className="tabular-nums">{Math.round(c.confidence * 100)}%</strong>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-xl border border-primary-border bg-primary-subtle p-3.5 space-y-2">
                  <div className="flex justify-between font-medium text-foreground">
                    <span>
                      Two-Stage + AI Assisted ({item.aiAssistedLookup.usedAi ? 'Gemini invoked' : 'Deterministic'})
                    </span>
                    <span className="font-mono text-primary tabular-nums">{item.aiAssistedLookup.executionTimeMs}ms</span>
                  </div>
                  {item.aiAssistedLookup.candidates.length === 0 ? (
                    <p className="text-muted-foreground">No candidates matched.</p>
                  ) : (
                    item.aiAssistedLookup.candidates.map((c) => (
                      <div key={c.landmarkId} className="flex justify-between rounded-lg border border-border bg-surface p-2 text-foreground">
                        <span>{c.name} ({c.matchType})</span>
                        <strong className="text-primary tabular-nums">{Math.round(c.confidence * 100)}%</strong>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {benchmark?.rankingDemo && (
        <Card>
          <CardHeader>
            <CardTitle>Stage 2 Deterministic Ranking Comparison</CardTitle>
            <p className="text-[12px] text-muted-foreground">Ride: {benchmark.rankingDemo.rideSummary}</p>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 text-[14px]">
            {[
              { title: 'Compatible Departure Window', res: benchmark.rankingDemo.compatibleWindowResult },
              { title: 'Incompatible Departure Window (+5 hrs)', res: benchmark.rankingDemo.incompatibleWindowResult },
            ].map((block) => (
              <div key={block.title} className="rounded-xl border border-border bg-surface-secondary p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-foreground">{block.title}</span>
                  <Badge tone={block.res.compatible ? 'emerald' : 'rose'}>
                    {block.res.compatible ? `Score: ${block.res.finalScore}` : 'Rejected (Incompatible)'}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 gap-2 text-center text-[12px] tabular-nums sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-surface p-2">
                    <div className="text-muted-foreground">Dest (50%)</div>
                    <strong className="text-foreground">{block.res.componentScores.destinationScore}</strong>
                  </div>
                  <div className="rounded-lg border border-border bg-surface p-2">
                    <div className="text-muted-foreground">Time (30%)</div>
                    <strong className="text-foreground">{block.res.componentScores.timeScore}</strong>
                  </div>
                  <div className="rounded-lg border border-border bg-surface p-2">
                    <div className="text-muted-foreground">Pickup (20%)</div>
                    <strong className="text-foreground">{block.res.componentScores.pickupScore}</strong>
                  </div>
                </div>
                <p className="text-[12px] text-muted-foreground">{block.res.explanation}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Recent Live Destination Resolution Logs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-[12px]">
          {logs.length === 0 ? (
            <p className="text-muted-foreground">Search a destination on Find Rides to record live resolution logs.</p>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-border bg-surface-secondary p-3">
                <span className="text-foreground/85">
                  Query: <strong className="text-foreground">{l.query}</strong> →{' '}
                  {l.acceptedLandmarkId?.name || (l.needsConfirmation ? 'Confirmation required' : 'Unmatched')}
                </span>
                <span className="font-mono text-muted-foreground tabular-nums">
                  AI: {l.usedAi ? 'Yes' : 'No'} • {l.executionTimeMs}ms
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
