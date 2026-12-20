import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ScrollText } from 'lucide-react';
import { logsApi, projectsApi } from '../api/endpoints.js';
import { LogLevelBadge, StatusBadge } from '../components/common/Badges.jsx';
import { EmptyState, ErrorBanner, LoadingState } from '../components/common/FeedbackStates.jsx';
import { Pagination } from '../components/common/Pagination.jsx';
import {
  extractErrorMessage,
  formatDateTime,
  isCanceledError,
  shortSha
} from '../utils/formatters.js';

const DEPLOYMENT_STATUSES = ['Queued', 'Running', 'Successful', 'Failed'];
const LOG_LEVELS = ['info', 'warn', 'error', 'success'];

export function LogsPage() {
  const [projects, setProjects] = useState([]);
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    projectId: '',
    status: '',
    level: '',
    page: 1,
    limit: 25
  });

  useEffect(() => {
    const controller = new AbortController();
    projectsApi
      .list(controller.signal)
      .then((list) => setProjects(list))
      .catch((err) => {
        if (!isCanceledError(err)) setProjects([]);
      });
    return () => controller.abort();
  }, []);

  const fetchLogs = useCallback(
    async ({ signal } = {}) => {
      setLoading(true);
      setError('');
      try {
        const res = await logsApi.list(filters, signal);
        setLogs(res.data || []);
        setMeta(res.meta || null);
      } catch (err) {
        if (!isCanceledError(err)) {
          setError(extractErrorMessage(err, 'Failed to load deployment logs.'));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [filters]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchLogs({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchLogs]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Deployment Logs</h1>
        <p className="mt-1 text-sm text-slate-500">
          Inspect deployment events and error traces filtered by project, status, or level.
        </p>
      </div>

      <div className="card flex flex-wrap items-center gap-3 p-4">
        <select
          aria-label="Filter logs by project"
          value={filters.projectId}
          onChange={(e) => updateFilter('projectId', e.target.value)}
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
          aria-label="Filter logs by deployment status"
          value={filters.status}
          onChange={(e) => updateFilter('status', e.target.value)}
          className="input-field w-auto"
        >
          <option value="">All deployment statuses</option>
          {DEPLOYMENT_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter logs by log level"
          value={filters.level}
          onChange={(e) => updateFilter('level', e.target.value)}
          className="input-field w-auto"
        >
          <option value="">All levels</option>
          {LOG_LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl.toUpperCase()}
            </option>
          ))}
        </select>

        {(filters.projectId || filters.status || filters.level) && (
          <button
            type="button"
            onClick={() => setFilters({ projectId: '', status: '', level: '', page: 1, limit: 25 })}
            className="text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            Clear filters
          </button>
        )}
      </div>

      <ErrorBanner message={error} onRetry={() => fetchLogs()} />

      {loading ? (
        <div className="card">
          <LoadingState label="Loading deployment logs..." />
        </div>
      ) : logs.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="No log entries found"
          description="Try broadening your filters or trigger a new deployment to generate log events."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto bg-slate-950 p-4 font-mono text-xs">
            <div className="min-w-[720px] space-y-2">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="grid grid-cols-[150px_72px_130px_110px_1fr] items-start gap-3 rounded px-2 py-1.5 hover:bg-slate-900"
                >
                  <span className="text-slate-400">{formatDateTime(log.timestamp)}</span>
                  <LogLevelBadge level={log.level} />
                  <Link
                    to={log.deployment?.id ? `/deployments/${log.deployment.id}` : '/deployments'}
                    className="truncate text-emerald-400 hover:underline"
                    title={log.project?.name}
                  >
                    {log.project?.name || 'project'}
                    {log.deployment?.commitHash ? ` @${shortSha(log.deployment.commitHash)}` : ''}
                  </Link>
                  <div>
                    {log.deployment?.status ? (
                      <StatusBadge status={log.deployment.status} />
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </div>
                  <span
                    className={
                      log.level === 'error'
                        ? 'text-rose-300'
                        : log.level === 'success'
                          ? 'text-emerald-300'
                          : log.level === 'warn'
                            ? 'text-amber-300'
                            : 'text-slate-200'
                    }
                  >
                    <span className="mr-2 text-slate-500">[{log.stage}]</span>
                    {log.message}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <Pagination
            meta={meta}
            onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))}
          />
        </div>
      )}
    </div>
  );
}
