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
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Two-Stage Matching Analytics &amp; Benchmark
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Compare exact alias lookup vs. fuzzy &amp; AI-assisted matching on seeded fixtures, plus explainable 50/30/20 deterministic scoring.
          </p>
        </div>

        <Button onClick={runBenchmark} loading={running}>
          <Play className="h-4 w-4" />
          Re-Run Benchmark
        </Button>
      </div>

      {benchmark?.comparisons && (
        <div className="space-y-4">
          {benchmark.comparisons.map((item) => (
            <Card key={item.label}>
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-sky-600" />
                    {item.label}: &ldquo;{item.query}&rdquo;
                  </CardTitle>
                  <p className="mt-1 text-xs text-slate-500">{item.notes}</p>
                </div>
                <Badge tone={item.aiAssistedLookup.needsConfirmation ? 'amber' : 'emerald'}>
                  {item.aiAssistedLookup.needsConfirmation
                    ? 'Requires Student Confirmation'
                    : 'Auto-Resolved'}
                </Badge>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex justify-between font-semibold text-slate-800">
                    <span>Exact / Fuzzy Lookup (No AI)</span>
                    <span>{item.exactLookup.executionTimeMs}ms</span>
                  </div>
                  {item.exactLookup.candidates.length === 0 ? (
                    <p className="text-slate-500">No candidates matched.</p>
                  ) : (
                    item.exactLookup.candidates.map((c) => (
                      <div key={c.landmarkId} className="flex justify-between rounded bg-white p-2 border border-slate-200">
                        <span>{c.name} ({c.matchType})</span>
                        <strong>{Math.round(c.confidence * 100)}%</strong>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3 space-y-2">
                  <div className="flex justify-between font-semibold text-sky-900">
                    <span>
                      Two-Stage + AI Assisted ({item.aiAssistedLookup.usedAi ? 'Gemini invoked' : 'Fallback/Deterministic'})
                    </span>
                    <span>{item.aiAssistedLookup.executionTimeMs}ms</span>
                  </div>
                  {item.aiAssistedLookup.candidates.length === 0 ? (
                    <p className="text-slate-500">No candidates matched.</p>
                  ) : (
                    item.aiAssistedLookup.candidates.map((c) => (
                      <div key={c.landmarkId} className="flex justify-between rounded bg-white p-2 border border-sky-100">
                        <span>{c.name} ({c.matchType})</span>
                        <strong>{Math.round(c.confidence * 100)}%</strong>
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
            <CardTitle>Stage 2 Deterministic Ranking Comparison (Compatible vs. Incompatible Window)</CardTitle>
            <p className="text-xs text-slate-500">Ride: {benchmark.rankingDemo.rideSummary}</p>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 text-sm">
            {[
              { title: 'Compatible Departure Window', res: benchmark.rankingDemo.compatibleWindowResult },
              { title: 'Incompatible Departure Window (+5 hrs)', res: benchmark.rankingDemo.incompatibleWindowResult },
            ].map((block) => (
              <div key={block.title} className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{block.title}</span>
                  <Badge tone={block.res.compatible ? 'emerald' : 'rose'}>
                    {block.res.compatible ? `Score: ${block.res.finalScore}` : 'Rejected (Incompatible)'}
                  </Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded bg-slate-50 p-2">
                    <div>Dest (50%)</div>
                    <strong>{block.res.componentScores.destinationScore}</strong>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    <div>Time (30%)</div>
                    <strong>{block.res.componentScores.timeScore}</strong>
                  </div>
                  <div className="rounded bg-slate-50 p-2">
                    <div>Pickup (20%)</div>
                    <strong>{block.res.componentScores.pickupScore}</strong>
                  </div>
                </div>
                <p className="text-xs text-slate-600">{block.res.explanation}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Recent Live Destination Resolution Logs</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {logs.length === 0 ? (
            <p className="text-slate-500">Search a destination on Find Rides to record live resolution logs.</p>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="flex flex-wrap justify-between rounded border border-slate-200 p-2.5">
                <span>
                  Query: <strong>{l.query}</strong> →{' '}
                  {l.acceptedLandmarkId?.name || (l.needsConfirmation ? 'Confirmation required' : 'Unmatched')}
                </span>
                <span className="text-slate-500">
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
