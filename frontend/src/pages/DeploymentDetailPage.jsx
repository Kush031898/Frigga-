import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  GitBranch,
  GitCommit,
  RefreshCw,
  Terminal,
  Trash2
} from 'lucide-react';
import { deploymentsApi, incidentsApi } from '../api/endpoints.js';
import {
  EnvironmentTag,
  IncidentStatusBadge,
  LogLevelBadge,
  SeverityBadge,
  StatusBadge
} from '../components/common/Badges.jsx';
import { ErrorBanner, LoadingState } from '../components/common/FeedbackStates.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { useDeploymentPolling } from '../hooks/useDeploymentPolling.js';
import {
  extractErrorMessage,
  formatDateTime,
  formatDuration,
  formatTimeOnly,
  isCanceledError,
  shortSha
} from '../utils/formatters.js';

const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];

export function DeploymentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [deployment, setDeployment] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [incidentOpen, setIncidentOpen] = useState(false);
  const [incidentForm, setIncidentForm] = useState({
    title: '',
    description: '',
    severity: 'High'
  });
  const [incidentError, setIncidentError] = useState('');
  const [creatingIncident, setCreatingIncident] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchDetail = useCallback(
    async ({ signal, silent = false } = {}) => {
      if (!silent) setLoading(true);
      setError('');
      try {
        const data = await deploymentsApi.getById(id, signal);
        setDeployment(data);
      } catch (err) {
        if (!isCanceledError(err)) {
          setError(extractErrorMessage(err, 'Failed to load deployment details.'));
        }
      } finally {
        if (!silent && !signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [id]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchDetail({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchDetail]);

  const isActive = deployment?.status === 'Queued' || deployment?.status === 'Running';
  useDeploymentPolling(Boolean(isActive), () => fetchDetail({ silent: true }), 1500);

  const openIncidentModal = () => {
    setIncidentForm({
      title: `Failed ${deployment?.environment} deploy (${shortSha(deployment?.commitHash)})`,
      description: deployment?.errorMessage || '',
      severity: deployment?.environment === 'Production' ? 'Critical' : 'High'
    });
    setIncidentError('');
    setIncidentOpen(true);
  };

  const handleCreateIncident = async (e) => {
    e.preventDefault();
    setIncidentError('');
    setCreatingIncident(true);
    try {
      await incidentsApi.create({
        deploymentId: deployment.id,
        title: incidentForm.title.trim(),
        description: incidentForm.description.trim(),
        severity: incidentForm.severity
      });
      setIncidentOpen(false);
      await fetchDetail({ silent: true });
    } catch (err) {
      setIncidentError(extractErrorMessage(err, 'Could not create incident.'));
    } finally {
      setCreatingIncident(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deploymentsApi.remove(deployment.id);
      navigate('/deployments', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not delete deployment.'));
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="card">
        <LoadingState label="Loading deployment details..." />
      </div>
    );
  }

  if (error && !deployment) {
    return (
      <div className="space-y-4">
        <Link
          to="/deployments"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to deployments
        </Link>
        <ErrorBanner message={error} onRetry={() => fetchDetail()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            to="/deployments"
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to deployments
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {deployment.project?.name || 'Deployment'}
            </h1>
            <EnvironmentTag environment={deployment.environment} />
            <StatusBadge status={deployment.status} />
            {isActive && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Updating live...
              </span>
            )}
          </div>
          {deployment.commitMessage && (
            <p className="mt-1.5 text-sm text-slate-600">{deployment.commitMessage}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {deployment.status === 'Failed' && (
            <button type="button" onClick={openIncidentModal} className="btn-danger">
              <AlertTriangle className="h-4 w-4" />
              Create Incident
            </button>
          )}
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            className="btn-secondary text-rose-600 hover:bg-rose-50 hover:text-rose-700"
          >
            <Trash2 className="h-4 w-4" />
            {deleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>

      <ErrorBanner message={error} onRetry={() => fetchDetail({ silent: true })} />

      {deployment.status === 'Failed' && deployment.errorMessage && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          <p className="font-semibold text-rose-900">Failure reason</p>
          <p className="mt-0.5 font-mono text-xs">{deployment.errorMessage}</p>
        </div>
      )}

      {/* Metadata grid */}
      <div className="card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Branch</p>
          <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-sm font-medium text-slate-900">
            <GitBranch className="h-4 w-4 text-slate-400" />
            {deployment.branch}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Commit</p>
          <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-sm font-medium text-slate-900">
            <GitCommit className="h-4 w-4 text-slate-400" />
            {shortSha(deployment.commitHash)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Duration</p>
          <p className="mt-1 text-sm font-medium text-slate-900">
            {formatDuration(deployment.durationMs)}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Started</p>
          <p className="mt-1 text-sm font-medium text-slate-900">
            {formatDateTime(deployment.startedAt || deployment.createdAt)}
          </p>
        </div>
        {deployment.details && (
          <div className="border-t border-slate-100 pt-3 sm:col-span-2 lg:col-span-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Notes</p>
            <p className="mt-1 text-sm text-slate-700">{deployment.details}</p>
          </div>
        )}
      </div>

      {/* Live Terminal Log Stream */}
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2 text-slate-200">
            <Terminal className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold">Deployment Log Stream</h2>
          </div>
          <span className="font-mono text-xs text-slate-400">
            {deployment.logs?.length || 0} event{deployment.logs?.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="max-h-[420px] overflow-y-auto p-4 font-mono text-xs leading-relaxed">
          {!deployment.logs?.length ? (
            <p className="text-slate-500">Waiting for deployment log events...</p>
          ) : (
            <div className="space-y-2">
              {deployment.logs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-1 rounded px-2 py-1 hover:bg-slate-900/80 sm:flex-row sm:items-start sm:gap-3"
                >
                  <span className="shrink-0 text-slate-500">{formatTimeOnly(log.timestamp)}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <LogLevelBadge level={log.level} />
                    <span className="w-14 text-slate-400">[{log.stage}]</span>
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
                    {log.message}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Linked Incidents */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Linked Incidents</h2>
          <Link
            to="/incidents"
            className="text-xs font-medium text-emerald-700 hover:text-emerald-600"
          >
            Manage all incidents
          </Link>
        </div>

        {!deployment.incidents?.length ? (
          <p className="px-5 py-6 text-sm text-slate-500">
            No incidents reported for this deployment.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {deployment.incidents.map((inc) => (
              <li
                key={inc.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900">{inc.title}</p>
                  {inc.description && (
                    <p className="text-xs text-slate-500">{inc.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <SeverityBadge severity={inc.severity} />
                  <IncidentStatusBadge status={inc.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Create Incident Modal */}
      <Modal
        open={incidentOpen}
        onClose={() => setIncidentOpen(false)}
        title="Report Incident"
        description="Track root cause and resolution status for this failed deployment."
      >
        <form onSubmit={handleCreateIncident} className="space-y-4">
          <ErrorBanner message={incidentError} />

          <div>
            <label htmlFor="inc-title" className="mb-1.5 block text-sm font-medium text-slate-700">
              Title
            </label>
            <input
              id="inc-title"
              type="text"
              required
              minLength={3}
              maxLength={150}
              value={incidentForm.title}
              onChange={(e) => setIncidentForm((prev) => ({ ...prev, title: e.target.value }))}
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="inc-sev" className="mb-1.5 block text-sm font-medium text-slate-700">
              Severity
            </label>
            <select
              id="inc-sev"
              value={incidentForm.severity}
              onChange={(e) => setIncidentForm((prev) => ({ ...prev, severity: e.target.value }))}
              className="input-field"
            >
              {SEVERITIES.map((sev) => (
                <option key={sev} value={sev}>
                  {sev}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="inc-desc" className="mb-1.5 block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="inc-desc"
              rows={3}
              maxLength={1000}
              value={incidentForm.description}
              onChange={(e) =>
                setIncidentForm((prev) => ({ ...prev, description: e.target.value }))
              }
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setIncidentOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={creatingIncident} className="btn-danger">
              {creatingIncident ? 'Creating...' : 'Create incident'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
