import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Rocket,
  TrendingUp,
  XCircle
} from 'lucide-react';
import { analyticsApi, projectsApi } from '../api/endpoints.js';
import {
  DeploymentTrendChart,
  EnvironmentBreakdownChart
} from '../components/charts/AnalyticsCharts.jsx';
import { EnvironmentTag, StatusBadge } from '../components/common/Badges.jsx';
import { EmptyState, ErrorBanner, LoadingState } from '../components/common/FeedbackStates.jsx';
import { useDeploymentPolling } from '../hooks/useDeploymentPolling.js';
import {
  extractErrorMessage,
  formatDateTime,
  formatDuration,
  isCanceledError,
  shortSha
} from '../utils/formatters.js';

function KpiCard({ title, value, subtitle, icon: Icon, tone = 'slate' }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    rose: 'bg-rose-50 text-rose-700',
    indigo: 'bg-indigo-50 text-indigo-700',
    amber: 'bg-amber-50 text-amber-700'
  };
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

export function DashboardPage() {
  const [days, setDays] = useState(14);
  const [projectId, setProjectId] = useState('');
  const [projects, setProjects] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    projectsApi
      .list(controller.signal)
      .then((list) => setProjects(list))
      .catch((err) => {
        if (!isCanceledError(err)) {
          setProjects([]);
        }
      });
    return () => controller.abort();
  }, []);

  const fetchSummary = useCallback(
    async ({ signal, silent = false } = {}) => {
      if (!silent) setLoading(true);
      setError('');
      try {
        const data = await analyticsApi.summary({ days, projectId }, signal);
        setSummary(data);
      } catch (err) {
        if (!isCanceledError(err)) {
          setError(extractErrorMessage(err, 'Failed to load analytics dashboard.'));
        }
      } finally {
        if (!silent && !signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [days, projectId]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchSummary({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchSummary]);

  const hasActiveDeployments = Boolean(
    summary?.totals && (summary.totals.queued > 0 || summary.totals.running > 0)
  );
  useDeploymentPolling(hasActiveDeployments, () => fetchSummary({ silent: true }), 2500);

  const totals = summary?.totals;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Analytics Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">
            Live deployment metrics computed directly from your release history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by project"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="input-field w-auto min-w-[160px]"
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Time window"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="input-field w-auto"
          >
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>

          <Link to="/deployments" className="btn-primary">
            <Rocket className="h-4 w-4" />
            New Deployment
          </Link>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={() => fetchSummary()} />

      {loading ? (
        <div className="card">
          <LoadingState label="Computing deployment analytics..." />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              title="Total Deployments"
              value={totals?.total ?? 0}
              subtitle={
                hasActiveDeployments
                  ? `${totals.queued} queued · ${totals.running} running`
                  : 'All releases completed'
              }
              icon={Rocket}
              tone="slate"
            />
            <KpiCard
              title="Success Rate"
              value={`${totals?.successRate ?? 0}%`}
              subtitle="Excludes queued & running"
              icon={TrendingUp}
              tone="indigo"
            />
            <KpiCard
              title="Successful / Failed"
              value={`${totals?.successful ?? 0} / ${totals?.failed ?? 0}`}
              subtitle={
                totals?.avgDurationMs !== null
                  ? `Avg duration ${formatDuration(totals?.avgDurationMs)}`
                  : 'No completed durations yet'
              }
              icon={totals?.failed > 0 ? XCircle : CheckCircle2}
              tone={totals?.failed > 0 ? 'rose' : 'emerald'}
            />
            <KpiCard
              title="Open Incidents"
              value={totals?.openIncidents ?? 0}
              subtitle="Open or investigating"
              icon={AlertTriangle}
              tone={totals?.openIncidents > 0 ? 'amber' : 'emerald'}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="card p-5 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Deployment Trends</h2>
                  <p className="text-xs text-slate-500">
                    Daily successful vs. failed releases over the past {days} days
                  </p>
                </div>
              </div>
              <DeploymentTrendChart data={summary?.trends || []} />
            </div>

            <div className="card p-5">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-slate-900">By Environment</h2>
                <p className="text-xs text-slate-500">
                  Release outcomes across Dev, Staging &amp; Prod
                </p>
              </div>
              <EnvironmentBreakdownChart data={summary?.byEnvironment || []} />
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Recent Activity</h2>
                <p className="text-xs text-slate-500">Latest 8 deployments across your workspace</p>
              </div>
              <Link
                to="/deployments"
                className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:text-emerald-600"
              >
                View all
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {!summary?.recentActivity?.length ? (
              <div className="p-6">
                <EmptyState
                  icon={Clock}
                  title="No deployments yet"
                  description="Create a project and trigger your first deployment to populate live analytics."
                  action={
                    <Link to="/projects" className="btn-primary">
                      Go to Projects
                    </Link>
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-100 text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Project</th>
                      <th className="px-5 py-3">Environment</th>
                      <th className="px-5 py-3">Commit</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3">Duration</th>
                      <th className="px-5 py-3">Triggered</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {summary.recentActivity.map((dep) => (
                      <tr key={dep.id} className="transition hover:bg-slate-50">
                        <td className="px-5 py-3 font-medium text-slate-900">
                          <Link
                            to={`/deployments/${dep.id}`}
                            className="hover:text-emerald-700 hover:underline"
                          >
                            {dep.project?.name || 'Unknown project'}
                          </Link>
                        </td>
                        <td className="px-5 py-3">
                          <EnvironmentTag environment={dep.environment} />
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-slate-600">
                          {dep.branch}@{shortSha(dep.commitHash)}
                        </td>
                        <td className="px-5 py-3">
                          <StatusBadge status={dep.status} />
                        </td>
                        <td className="px-5 py-3 text-slate-600">
                          {formatDuration(dep.durationMs)}
                        </td>
                        <td className="px-5 py-3 text-slate-500">
                          {formatDateTime(dep.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
