import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import apiClient from '../api/axios.js';
import getSocket from '../lib/socket.js';
import { useNavigate } from 'react-router-dom';
import CriticalZoneList from '../components/CriticalZoneList.jsx';

const STATUS_COLORS = ['#22c55e', '#f97316'];
const CATEGORY_COLORS = ['#f97316', '#38bdf8', '#a855f7', '#22d3ee', '#facc15', '#f43f5e', '#14b8a6'];

const formatNumber = (value) => {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return '0';
  }

  return value.toLocaleString();
};

const defaultCardClass = 'rounded-xl border border-slate-800 bg-slate-900/80 p-6 shadow-md shadow-slate-950/30';

function AnalyticsPage() {
  const [overview, setOverview] = useState({});
  const [categoryData, setCategoryData] = useState([]);
  const [trendData, setTrendData] = useState([]); // legacy daily from /trends
  const [weeklyTrend, setWeeklyTrend] = useState([]);
  const [timelineData, setTimelineData] = useState([]); // unified daily from /timeline
  const [topUsers, setTopUsers] = useState([]);
  const [topAreas, setTopAreas] = useState([]);
  const [criticalZones, setCriticalZones] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleViewZoneOnMap = useCallback(
    (zone) => {
      if (!zone || !zone.center) {
        return;
      }

      const safeIssueIds = Array.isArray(zone.issueIds) ? zone.issueIds.filter(Boolean) : [];
      navigate('/map', {
        state: {
          focusZone: {
            center: zone.center,
            category: zone.category,
            count: zone.count,
            issueIds: safeIssueIds
          },
          focusCoordinates: zone.center,
          focusIssueId: safeIssueIds[0] ?? null,
          focusTitle: zone.category ? `Critical zone: ${zone.category}` : 'Critical zone'
        }
      });
    },
    [navigate]
  );

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    let cancelled = false; // local flag to avoid state after early failure
    try {
      const [overviewRes, categoryRes, trendsRes, topUsersRes, areasRes, timelineRes, zonesRes] = await Promise.all([
        apiClient.get('/analytics/overview'),
        apiClient.get('/analytics/category'),
        apiClient.get('/analytics/trends'),
        apiClient.get('/analytics/top-users'),
        apiClient.get('/analytics/top-areas'),
        apiClient.get('/analytics/timeline'),
        apiClient.get('/critical-zones')
      ]);
      if (cancelled) return;
      setOverview(overviewRes.data ?? {});
      setCategoryData(Array.isArray(categoryRes.data?.categories) ? categoryRes.data.categories : []);
      setTrendData(Array.isArray(trendsRes.data?.daily) ? trendsRes.data.daily : []); // kept for weekly rollup
      setWeeklyTrend(Array.isArray(trendsRes.data?.weekly) ? trendsRes.data.weekly : []);
      setTopUsers(Array.isArray(topUsersRes.data?.users) ? topUsersRes.data.users : []);
      setTopAreas(Array.isArray(areasRes.data?.areas) ? areasRes.data.areas : []);
      setTimelineData(Array.isArray(timelineRes.data?.daily) ? timelineRes.data.daily : []);
      setCriticalZones(Array.isArray(zonesRes.data?.zones) ? zonesRes.data.zones : []);
    } catch (analyticsError) {
      if (cancelled) return;
      let message = analyticsError.response?.data?.message || analyticsError.message || 'Unable to load analytics.';
      const status = analyticsError.response?.status;
      if (status === 404) {
        message = 'Analytics data not available (404). Please verify backend analytics routes are enabled.';
      } else if (status === 401) {
        message = 'Session expired. Please sign in again to view analytics.';
      } else if (status === 403) {
        message = 'You do not have permission to view analytics. Ask an administrator to grant access.';
      }
      setError(message);
    } finally {
      if (!cancelled) setLoading(false);
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRetry = useCallback(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  // Realtime refresh (debounced) on issue related events
  useEffect(() => {
    const socket = getSocket();
    let refreshTimer = null;
    const scheduleRefresh = () => {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        fetchAnalytics();
      }, 300); // debounce
    };
    socket.on('issue:statusUpdated', scheduleRefresh);
    socket.on('issue:commentAdded', scheduleRefresh);
    // Future events can be added similarly
    return () => {
      socket.off('issue:statusUpdated', scheduleRefresh);
      socket.off('issue:commentAdded', scheduleRefresh);
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  }, [fetchAnalytics]);

  const statusDistribution = useMemo(() => {
    if (Array.isArray(overview?.issuesByStatus) && overview.issuesByStatus.length > 0) {
      return overview.issuesByStatus.map((entry) => ({ name: entry.status, value: entry.count }));
    }
    // fallback to resolved vs pending
    const resolved = overview?.resolvedIssues ?? 0;
    const pending = overview?.pendingIssues ?? 0;
    return [
      { name: 'Resolved', value: resolved },
      { name: 'Pending', value: pending }
    ];
  }, [overview]);

  const severityDistribution = useMemo(() => {
    if (Array.isArray(overview?.issuesBySeverity) && overview.issuesBySeverity.length > 0) {
      return overview.issuesBySeverity.map((entry) => ({ name: entry.severity, value: entry.count }));
    }
    return [];
  }, [overview]);

  const trendChartData = useMemo(() => {
    // Prefer unified timelineData if available, else fallback to legacy trendData
    const base = Array.isArray(timelineData) && timelineData.length ? timelineData : trendData;
    if (!Array.isArray(base) || base.length === 0) return [];
    return base.map((entry) => ({ date: entry.date, count: entry.count }));
  }, [timelineData, trendData]);

  const topUsersList = useMemo(() => {
    if (!Array.isArray(topUsers) || topUsers.length === 0) {
      return [];
    }

    return topUsers.map((user, index) => ({
      rank: index + 1,
      name: user.name ?? 'Unknown user',
      email: user.email ?? 'hidden',
      count: user.issueCount ?? 0
    }));
  }, [topUsers]);

  return (
    <section className="space-y-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-slate-100">Analytics overview</h1>
        <p className="text-sm text-slate-400">Monitor reports, uncover trends, and celebrate top community reporters.</p>
      </header>

      {error && (
        <div className="flex flex-col gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200 shadow-lg shadow-red-900/20">
          <span>{error}</span>
          <button
            type="button"
            onClick={handleRetry}
            disabled={loading}
            className="inline-flex w-max items-center gap-2 rounded-md border border-red-500/40 bg-red-500/20 px-3 py-1 text-xs font-semibold text-red-100 transition hover:border-red-300 hover:bg-red-500/30 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Retrying…' : 'Retry fetch'}
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex h-64 items-center justify-center rounded-xl border border-slate-800 bg-slate-900/70 text-sm text-slate-400">
          Loading analytics…
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <div className={`${defaultCardClass} flex flex-col gap-2`}>
              <span className="text-xs font-semibold uppercase tracking-wider text-primary/80">Total issues</span>
              <span className="text-2xl font-bold text-slate-100">{formatNumber(overview?.totalIssues ?? 0)}</span>
              <p className="text-xs text-slate-500">Overall reports logged in the last 30 days.</p>
            </div>
            <div className={`${defaultCardClass} flex flex-col gap-2`}>
              <span className="text-xs font-semibold uppercase tracking-wider text-rose-400">Open</span>
              <span className="text-2xl font-bold text-slate-100">{formatNumber(overview?.openIssues ?? 0)}</span>
              <p className="text-xs text-slate-500">New reports awaiting acknowledgement.</p>
            </div>
            <div className={`${defaultCardClass} flex flex-col gap-2`}>
              <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">Acknowledged</span>
              <span className="text-2xl font-bold text-slate-100">{formatNumber(overview?.acknowledgedIssues ?? 0)}</span>
              <p className="text-xs text-slate-500">Flags reviewed and queued for action.</p>
            </div>
            <div className={`${defaultCardClass} flex flex-col gap-2`}>
              <span className="text-xs font-semibold uppercase tracking-wider text-yellow-400">In Progress</span>
              <span className="text-2xl font-bold text-slate-100">{formatNumber(overview?.inProgressIssues ?? 0)}</span>
              <p className="text-xs text-slate-500">Assignments currently being worked on.</p>
            </div>
            <div className={`${defaultCardClass} flex flex-col gap-2`}>
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-400">Resolved</span>
              <span className="text-2xl font-bold text-slate-100">{formatNumber(overview?.resolvedIssues ?? 0)}</span>
              <p className="text-xs text-slate-500">Cases closed by field teams.</p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-3 xl:grid-cols-4">
            <div className="min-w-0 space-y-6 lg:col-span-2 xl:col-span-3">
              <div className={defaultCardClass}>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-slate-100">Issues by category</h2>
                  <span className="text-xs uppercase tracking-wide text-slate-500">Last 30 days</span>
                </div>
                <div className="h-72 min-w-0 overflow-hidden">
                  {categoryData.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-sm text-slate-400">No category data available.</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={categoryData} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" opacity={0.4} />
                        <XAxis
                          dataKey="category"
                          tick={{ fill: '#cbd5f5', fontSize: 12 }}
                          axisLine={{ stroke: '#1f2937' }}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: '#cbd5f5', fontSize: 12 }}
                          axisLine={{ stroke: '#1f2937' }}
                          tickLine={false}
                          allowDecimals={false}
                        />
                        <Tooltip
                          contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12 }}
                          labelStyle={{ color: '#e2e8f0' }}
                        />
                        <Bar dataKey="count" radius={[10, 10, 0, 0]}>
                          {categoryData.map((entry, idx) => (
                            <Cell key={entry.category} fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className={defaultCardClass}>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-slate-100">Daily trend</h2>
                  <span className="text-xs uppercase tracking-wide text-slate-500">30-day window</span>
                </div>
                <div className="h-72 min-w-0 overflow-hidden">
                  {trendChartData.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-sm text-slate-400">No trend data available.</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={trendChartData} margin={{ top: 8, right: 24, bottom: 24, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" opacity={0.4} />
                        <XAxis dataKey="date" tick={{ fill: '#cbd5f5', fontSize: 11 }} axisLine={{ stroke: '#1f2937' }} tickLine={false} minTickGap={20} />
                        <YAxis tick={{ fill: '#cbd5f5', fontSize: 12 }} axisLine={{ stroke: '#1f2937' }} tickLine={false} allowDecimals={false} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12 }} labelStyle={{ color: '#e2e8f0' }} />
                        <Line type="monotone" dataKey="count" stroke="#38bdf8" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className={defaultCardClass}>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-slate-100">Status distribution</h2>
                  <span className="text-xs uppercase tracking-wide text-slate-500">Current snapshot</span>
                </div>
                <div className="h-72 min-w-0 overflow-hidden">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusDistribution}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={60}
                        outerRadius={100}
                        paddingAngle={3}
                        stroke="#0f172a"
                        strokeWidth={2}
                      >
                        {statusDistribution.map((entry, index) => (
                          <Cell key={entry.name} fill={STATUS_COLORS[index % STATUS_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12 }} labelStyle={{ color: '#e2e8f0' }} />
                      <Legend
                        verticalAlign="bottom"
                        align="center"
                        height={48}
                        wrapperStyle={{ color: '#cbd5f5', fontSize: 12 }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className={defaultCardClass}>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-slate-100">Severity distribution</h2>
                  <span className="text-xs uppercase tracking-wide text-slate-500">All reported</span>
                </div>
                <div className="h-72 min-w-0 overflow-hidden">
                  {severityDistribution.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-sm text-slate-400">No severity data.</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={severityDistribution}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={50}
                          outerRadius={90}
                          paddingAngle={2}
                          stroke="#0f172a"
                          strokeWidth={2}
                        >
                          {severityDistribution.map((entry, index) => (
                            <Cell key={entry.name} fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#1e293b', borderRadius: 12 }} labelStyle={{ color: '#e2e8f0' }} />
                        <Legend verticalAlign="bottom" align="center" height={48} wrapperStyle={{ color: '#cbd5f5', fontSize: 12 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </div>

            <aside className="min-w-0 space-y-6">
              <div className={defaultCardClass}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="truncate text-lg font-semibold text-slate-100">Critical zones</h2>
                  <span className="shrink-0 text-xs uppercase tracking-wide text-slate-500">Live detection</span>
                </div>
                {loading && criticalZones.length === 0 ? (
                  <p className="text-sm text-slate-400">Loading critical zone metrics…</p>
                ) : (
                  <div className="max-h-[600px] overflow-y-auto pr-1">
                    <CriticalZoneList zones={criticalZones} onViewZone={handleViewZoneOnMap} />
                  </div>
                )}
              </div>

              <div className={defaultCardClass}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="truncate text-lg font-semibold text-slate-100">Top reporters</h2>
                  <span className="shrink-0 text-xs uppercase tracking-wide text-slate-500">Last 30 days</span>
                </div>
                <div className="max-h-[400px] space-y-3 overflow-y-auto pr-1">
                  {topUsersList.length === 0 ? (
                    <p className="text-sm text-slate-400">No reporter leaderboard available yet.</p>
                  ) : (
                    topUsersList.map((user) => (
                      <div
                        key={`${user.rank}-${user.name}`}
                        className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2"
                      >
                        <div className="flex min-w-0 flex-col">
                          <p className="truncate text-sm font-semibold text-slate-100">
                            #{user.rank} {user.name}
                          </p>
                          <p className="truncate text-xs text-slate-500">{user.email}</p>
                        </div>
                        <span className="shrink-0 rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">
                          {user.count} reports
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className={defaultCardClass}>
                <h2 className="mb-3 text-lg font-semibold text-slate-100">Weekly summary</h2>
                <ul className="space-y-2 text-sm text-slate-300">
                  {weeklyTrend.length === 0 ? (
                    <li className="text-slate-500">No weekly rollup available.</li>
                  ) : (
                    weeklyTrend.map((entry) => (
                      <li key={entry.weekStart} className="flex items-center justify-between">
                        <span className="font-medium">Week of {entry.weekStart}</span>
                        <span className="text-primary">{entry.count}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div className={defaultCardClass}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="truncate text-lg font-semibold text-slate-100">Top areas</h2>
                  <span className="shrink-0 text-xs uppercase tracking-wide text-slate-500">Clusters</span>
                </div>
                <div className="max-h-[400px] space-y-3 overflow-y-auto pr-1">
                  {topAreas.length === 0 ? (
                    <p className="text-sm text-slate-400">No area clustering available.</p>
                  ) : (
                    topAreas.map((area) => (
                      <div key={area.label} className="flex flex-col gap-1 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-xs">
                        <p className="truncate text-slate-100 font-semibold">{area.label}</p>
                        <div className="flex flex-wrap gap-2">
                          <span className="rounded-full bg-slate-800 px-2 py-1 font-medium text-slate-200">{area.count} reports</span>
                          <span className="rounded-full bg-primary/15 px-2 py-1 font-medium text-primary">{area.dominantCategory}</span>
                        </div>
                        <p className="text-[11px] text-slate-500">~{area.approximateRadiusMeters}m radius</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </aside>
          </div>
        </>
      )}
    </section>
  );
}

export default AnalyticsPage;
