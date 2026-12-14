'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Clock,
  Flame,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  apiGetAnalyticsSummary,
  apiGetAnalyticsTimeline,
  apiGetAnalyticsTrends,
  apiGetMedicineAnalytics,
  apiGetSmartReport,
} from '@/lib/api';
import type { AnalyticsSummary, AnalyticsTimelineEvent, AnalyticsTrendPoint } from '@/types';
import { RequireRole } from '@/components/layout/RequireRole';
import { AppShell } from '@/components/layout/AppShell';
import { GlassCard } from '@/components/ui/GlassCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { AdherenceRing } from '@/components/ui/AdherenceRing';
import { AdherenceBarChart, ProgressRow } from '@/components/ui/Charts';
import { DashboardSkeleton } from '@/components/ui/Skeleton';

export default function PatientAnalyticsPage() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [trends, setTrends] = useState<AnalyticsTrendPoint[]>([]);
  const [trendDays, setTrendDays] = useState<7 | 30>(7);
  const [events, setEvents] = useState<AnalyticsTimelineEvent[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [medAnalytics, setMedAnalytics] = useState<{
    timing_consistency: Record<string, number>;
    delay_stats: Record<string, number>;
    missed_medicines: string[];
  } | null>(null);
  const [smartReport, setSmartReport] = useState<{
    report_text: string;
    critical_alerts: string[];
    confidence_score: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const fetchAnalytics = useCallback(async () => {
    try {
      const [sumRes, trRes, tlRes, advRes, repRes] = await Promise.allSettled([
        apiGetAnalyticsSummary(),
        apiGetAnalyticsTrends(trendDays),
        apiGetAnalyticsTimeline(20),
        apiGetMedicineAnalytics(30),
        apiGetSmartReport(30),
      ]);
      if (sumRes.status === 'fulfilled') setSummary(sumRes.value);
      if (trRes.status === 'fulfilled') setTrends(Array.isArray(trRes.value) ? trRes.value : []);
      if (tlRes.status === 'fulfilled') {
        setEvents(tlRes.value.events || []);
        setNextCursor(tlRes.value.next_cursor || null);
        setHasMore(Boolean(tlRes.value.has_more));
      }
      if (advRes.status === 'fulfilled') setMedAnalytics(advRes.value);
      if (repRes.status === 'fulfilled') setSmartReport(repRes.value);
    } finally {
      setLoading(false);
    }
  }, [trendDays]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    await fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics]);

  const loadMoreTimeline = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await apiGetAnalyticsTimeline(20, nextCursor);
      setEvents((prev) => [...prev, ...(res.events || [])]);
      setNextCursor(res.next_cursor || null);
      setHasMore(Boolean(res.has_more));
    } finally {
      setLoadingMore(false);
    }
  };

  const adh = summary?.adherence;
  const risk = summary?.risk;

  return (
    <RequireRole allowedRoles={['patient']}>
      <AppShell
        title="Health Insights & Analytics"
        subtitle="Pre-computed adherence intelligence, slot consistency, and event history"
        actions={
          <Button variant="secondary" size="sm" onClick={loadAll} icon={<RefreshCw className="h-3.5 w-3.5" />}>
            Refresh
          </Button>
        }
      >
        {loading ? (
          <DashboardSkeleton />
        ) : (
          <div className="space-y-6">
            {/* Top KPI Row */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard variant="mint" className="lg:col-span-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-teal-800">
                    7-Day Score
                  </p>
                  <Badge
                    tone={
                      risk?.level === 'CRITICAL' || risk?.level === 'HIGH'
                        ? 'rose'
                        : risk?.level === 'MODERATE'
                          ? 'amber'
                          : 'emerald'
                    }
                  >
                    {risk?.level || 'LOW'} RISK
                  </Badge>
                </div>
                <div className="mt-4 flex items-center gap-6">
                  <AdherenceRing percentage={adh?.score_7d ?? 0} label="7-Day Avg" />
                  <div className="space-y-2 text-sm">
                    <div>
                      <span className="text-slate-500">30-Day Average: </span>
                      <span className="font-bold text-slate-800">{Math.round(adh?.score_30d ?? 0)}%</span>
                    </div>
                    <div>
                      <span className="text-slate-500">Consistency: </span>
                      <span className="font-bold text-slate-800">
                        {Math.round(adh?.consistency_score ?? 0)}%
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Confidence: </span>
                      <span className="font-bold capitalize text-slate-800">
                        {adh?.confidence || 'Moderate'}
                      </span>
                    </div>
                  </div>
                </div>
              </GlassCard>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-7">
                <GlassCard variant="peach" className="flex flex-col justify-between">
                  <Flame className="h-6 w-6 text-amber-600" />
                  <div className="mt-4">
                    <p className="text-3xl font-bold text-slate-800">
                      {adh?.streak_current ?? 0}
                    </p>
                    <p className="text-xs font-medium text-slate-500">Current Day Streak</p>
                  </div>
                </GlassCard>
                <GlassCard variant="lavender" className="flex flex-col justify-between">
                  <Award className="h-6 w-6 text-violet-600" />
                  <div className="mt-4">
                    <p className="text-3xl font-bold text-slate-800">
                      {adh?.streak_longest ?? 0}
                    </p>
                    <p className="text-xs font-medium text-slate-500">Best Streak</p>
                  </div>
                </GlassCard>
                <GlassCard variant="blue" className="flex flex-col justify-between">
                  <TrendingUp className="h-6 w-6 text-sky-600" />
                  <div className="mt-4">
                    <p className="text-3xl font-bold text-slate-800">{adh?.taken_7d ?? 0}</p>
                    <p className="text-xs font-medium text-slate-500">Doses Taken (7d)</p>
                  </div>
                </GlassCard>
              </div>
            </div>

            {/* Risk Factors */}
            {risk?.factors && risk.factors.length > 0 && (
              <GlassCard variant="rose">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                  <div>
                    <h3 className="text-sm font-bold text-rose-900">Identified Risk Factors</h3>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-rose-800">
                      {risk.factors.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </GlassCard>
            )}

            {/* Trend Chart + Timing Consistency */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <GlassCard className="lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">Daily Adherence Trend</h2>
                    <p className="text-xs text-slate-500">Day-by-day compliance score</p>
                  </div>
                  <div className="flex rounded-2xl bg-slate-100/80 p-1">
                    {([7, 30] as const).map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setTrendDays(days)}
                        className={`rounded-xl px-3 py-1 text-xs font-bold transition ${
                          trendDays === days ? 'bg-teal-600 text-white' : 'text-slate-600'
                        }`}
                      >
                        {days}D
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-4">
                  <AdherenceBarChart
                    data={trends.map((t) => ({
                      label: t.date.slice(5),
                      percentage: t.score_pct,
                      status: t.status,
                    }))}
                  />
                </div>
              </GlassCard>

              <GlassCard variant="blue" className="space-y-4 lg:col-span-5">
                <div>
                  <h2 className="text-base font-bold text-slate-800">Time-Slot Consistency</h2>
                  <p className="text-xs text-slate-500">Adherence &amp; average delay by window (30d)</p>
                </div>
                <div className="space-y-3.5">
                  <ProgressRow
                    label="Morning"
                    percentage={medAnalytics?.timing_consistency?.morning ?? 0}
                    subtitle={`Avg delay ${medAnalytics?.delay_stats?.morning ?? 0}m`}
                    tone="teal"
                  />
                  <ProgressRow
                    label="Afternoon"
                    percentage={medAnalytics?.timing_consistency?.afternoon ?? 0}
                    subtitle={`Avg delay ${medAnalytics?.delay_stats?.afternoon ?? 0}m`}
                    tone="amber"
                  />
                  <ProgressRow
                    label="Night"
                    percentage={medAnalytics?.timing_consistency?.night ?? 0}
                    subtitle={`Avg delay ${medAnalytics?.delay_stats?.night ?? 0}m`}
                    tone="lavender"
                  />
                </div>
                {medAnalytics?.missed_medicines && medAnalytics.missed_medicines.length > 0 && (
                  <div className="rounded-2xl border border-amber-200/80 bg-amber-50/75 p-3 text-xs text-amber-900">
                    <span className="font-bold">Most Missed: </span>
                    {medAnalytics.missed_medicines.join(', ')}
                  </div>
                )}
              </GlassCard>
            </div>

            {/* Smart AI Report */}
            {smartReport && (
              <GlassCard variant="lavender">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-violet-700" />
                    <h2 className="text-base font-bold text-slate-800">AI Smart Adherence Report</h2>
                  </div>
                  <Badge tone="lavender">
                    {Math.round((smartReport.confidence_score || 0) * 100)}% confidence
                  </Badge>
                </div>
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {smartReport.report_text}
                </p>
                {smartReport.critical_alerts?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {smartReport.critical_alerts.map((a, i) => (
                      <Badge key={i} tone="rose">
                        {a}
                      </Badge>
                    ))}
                  </div>
                )}
              </GlassCard>
            )}

            {/* Activity Timeline */}
            <GlassCard>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-800">Adherence Activity Timeline</h2>
                <span className="text-xs text-slate-500">{events.length} events shown</span>
              </div>

              {events.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  No timeline events recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {events.map((ev, i) => (
                    <div
                      key={`${ev.timestamp}-${i}`}
                      className="glass-surface-subtle flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-3 text-sm"
                    >
                      <div className="flex items-center gap-3">
                        <Clock className="h-4 w-4 text-teal-600" />
                        <div>
                          <p className="font-semibold text-slate-800">
                            {ev.event_type.replace(/_/g, ' ')}
                            {ev.medicine_name ? ` — ${ev.medicine_name}` : ''}
                          </p>
                          {ev.detail && <p className="text-xs text-slate-500">{ev.detail}</p>}
                        </div>
                      </div>
                      <span className="text-xs text-slate-500">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {hasMore && (
                <div className="mt-4 flex justify-center">
                  <Button variant="secondary" size="sm" loading={loadingMore} onClick={loadMoreTimeline}>
                    Load More Events
                  </Button>
                </div>
              )}
            </GlassCard>
          </div>
        )}
      </AppShell>
    </RequireRole>
  );
}
