import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ExternalLink, Plus, RefreshCw, Rocket, Trash2 } from 'lucide-react';
import { deploymentsApi, projectsApi } from '../api/endpoints.js';
import { EnvironmentTag, StatusBadge } from '../components/common/Badges.jsx';
import { EmptyState, ErrorBanner, LoadingState } from '../components/common/FeedbackStates.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { Pagination } from '../components/common/Pagination.jsx';
import { useDeploymentPolling } from '../hooks/useDeploymentPolling.js';
import {
  extractErrorMessage,
  formatDateTime,
  formatDuration,
  isCanceledError,
  shortSha
} from '../utils/formatters.js';

const ENVIRONMENTS = ['Development', 'Staging', 'Production'];
const STATUSES = ['Queued', 'Running', 'Successful', 'Failed'];

const INITIAL_FORM = {
  projectId: '',
  environment: 'Development',
  branch: 'main',
  commitHash: '',
  commitMessage: '',
  details: '',
  simulationOutcome: 'auto'
};

export function DeploymentsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [projects, setProjects] = useState([]);
  const [deployments, setDeployments] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    projectId: searchParams.get('projectId') || '',
    status: searchParams.get('status') || '',
    environment: searchParams.get('environment') || '',
    page: 1,
    limit: 10
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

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

  const fetchDeployments = useCallback(
    async ({ signal, silent = false } = {}) => {
      if (!silent) setLoading(true);
      setError('');
      try {
        const res = await deploymentsApi.list(filters, signal);
        setDeployments(res.data || []);
        setMeta(res.meta || null);
      } catch (err) {
        if (!isCanceledError(err)) {
          setError(extractErrorMessage(err, 'Failed to load deployments.'));
        }
      } finally {
        if (!silent && !signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [filters]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchDeployments({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchDeployments]);

  const hasActive = deployments.some((d) => d.status === 'Queued' || d.status === 'Running');
  useDeploymentPolling(hasActive, () => fetchDeployments({ silent: true }), 2000);

  const updateFilter = (key, value) => {
    const next = { ...filters, [key]: value, page: 1 };
    setFilters(next);

    const params = new URLSearchParams();
    if (next.projectId) params.set('projectId', next.projectId);
    if (next.status) params.set('status', next.status);
    if (next.environment) params.set('environment', next.environment);
    setSearchParams(params, { replace: true });
  };

  const openCreateModal = () => {
    setForm({
      ...INITIAL_FORM,
      projectId: filters.projectId || projects[0]?.id || ''
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError('');
    setCreating(true);
    try {
      const created = await deploymentsApi.create({
        ...form,
        branch: form.branch.trim(),
        commitHash: form.commitHash.trim().toLowerCase(),
        commitMessage: form.commitMessage.trim(),
        details: form.details.trim()
      });
      setModalOpen(false);
      navigate(`/deployments/${created.id}`);
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Unable to trigger deployment.'));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await deploymentsApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      await fetchDeployments();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to delete deployment.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Deployments</h1>
          <p className="mt-1 text-sm text-slate-500">
            Trigger simulated releases and monitor live status transitions.
            {hasActive && (
              <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                <RefreshCw className="h-3 w-3 animate-spin" />
                Live polling
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          disabled={projects.length === 0}
          className="btn-primary"
          title={projects.length === 0 ? 'Create a project first' : undefined}
        >
          <Plus className="h-4 w-4" />
          New Deployment
        </button>
      </div>

      {/* Filters */}
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <select
          aria-label="Filter by project"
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
          aria-label="Filter by environment"
          value={filters.environment}
          onChange={(e) => updateFilter('environment', e.target.value)}
          className="input-field w-auto"
        >
          <option value="">All environments</option>
          {ENVIRONMENTS.map((env) => (
            <option key={env} value={env}>
              {env}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={filters.status}
          onChange={(e) => updateFilter('status', e.target.value)}
          className="input-field w-auto"
        >
          <option value="">All statuses</option>
          {STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        {(filters.projectId || filters.environment || filters.status) && (
          <button
            type="button"
            onClick={() => {
              setFilters({ projectId: '', status: '', environment: '', page: 1, limit: 10 });
              setSearchParams({}, { replace: true });
            }}
            className="text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            Clear filters
          </button>
        )}
      </div>

      <ErrorBanner message={error} onRetry={() => fetchDeployments()} />

      {loading ? (
        <div className="card">
          <LoadingState label="Loading deployments..." />
        </div>
      ) : deployments.length === 0 ? (
        <EmptyState
          icon={Rocket}
          title={projects.length === 0 ? 'Create a project first' : 'No deployments found'}
          description={
            projects.length === 0
              ? 'You need at least one project before triggering a deployment.'
              : 'No deployment records match the current filters.'
          }
          action={
            projects.length === 0 ? (
              <Link to="/projects" className="btn-primary">
                Go to Projects
              </Link>
            ) : (
              <button type="button" onClick={openCreateModal} className="btn-primary">
                <Plus className="h-4 w-4" />
                Trigger deployment
              </button>
            )
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Project</th>
                  <th className="px-5 py-3">Environment</th>
                  <th className="px-5 py-3">Branch / Commit</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Duration</th>
                  <th className="px-5 py-3">Created</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {deployments.map((dep) => (
                  <tr key={dep.id} className="transition hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      <Link
                        to={`/deployments/${dep.id}`}
                        className="hover:text-emerald-700 hover:underline"
                      >
                        {dep.project?.name || 'Unknown project'}
                      </Link>
                      {dep.commitMessage && (
                        <p className="max-w-xs truncate text-xs font-normal text-slate-500">
                          {dep.commitMessage}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <EnvironmentTag environment={dep.environment} />
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-600">
                      <span className="font-semibold text-slate-800">{dep.branch}</span>@
                      {shortSha(dep.commitHash)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={dep.status} />
                    </td>
                    <td className="px-5 py-3 text-slate-600">{formatDuration(dep.durationMs)}</td>
                    <td className="px-5 py-3 text-slate-500">{formatDateTime(dep.createdAt)}</td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/deployments/${dep.id}`}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                          title="View details & logs"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(dep)}
                          aria-label="Delete deployment"
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            meta={meta}
            onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))}
          />
        </div>
      )}

      {/* Trigger Deployment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Trigger Deployment"
        description="Queues a deployment record and immediately starts the staged status simulation."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <ErrorBanner message={formError} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="dep-project" className="mb-1.5 block text-sm font-medium text-slate-700">
                Project
              </label>
              <select
                id="dep-project"
                required
                value={form.projectId}
                onChange={(e) => setForm((prev) => ({ ...prev, projectId: e.target.value }))}
                className="input-field"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dep-env" className="mb-1.5 block text-sm font-medium text-slate-700">
                Environment
              </label>
              <select
                id="dep-env"
                value={form.environment}
                onChange={(e) => setForm((prev) => ({ ...prev, environment: e.target.value }))}
                className="input-field"
              >
                {ENVIRONMENTS.map((env) => (
                  <option key={env} value={env}>
                    {env}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="dep-branch" className="mb-1.5 block text-sm font-medium text-slate-700">
                Branch
              </label>
              <input
                id="dep-branch"
                type="text"
                required
                maxLength={100}
                value={form.branch}
                onChange={(e) => setForm((prev) => ({ ...prev, branch: e.target.value }))}
                placeholder="main"
                className="input-field font-mono"
              />
            </div>

            <div>
              <label htmlFor="dep-sha" className="mb-1.5 block text-sm font-medium text-slate-700">
                Commit hash (7–40 hex)
              </label>
              <input
                id="dep-sha"
                type="text"
                required
                pattern="[a-fA-F0-9]{7,40}"
                value={form.commitHash}
                onChange={(e) => setForm((prev) => ({ ...prev, commitHash: e.target.value }))}
                placeholder="a1b2c3d"
                className="input-field font-mono"
              />
            </div>
          </div>

          <div>
            <label htmlFor="dep-msg" className="mb-1.5 block text-sm font-medium text-slate-700">
              Commit message (optional)
            </label>
            <input
              id="dep-msg"
              type="text"
              maxLength={200}
              value={form.commitMessage}
              onChange={(e) => setForm((prev) => ({ ...prev, commitMessage: e.target.value }))}
              placeholder="feat: add webhook signature verification"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="dep-details" className="mb-1.5 block text-sm font-medium text-slate-700">
              Deployment notes (optional)
            </label>
            <textarea
              id="dep-details"
              rows={2}
              maxLength={1000}
              value={form.details}
              onChange={(e) => setForm((prev) => ({ ...prev, details: e.target.value }))}
              placeholder="Rolling deploy with zero downtime"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="dep-sim" className="mb-1.5 block text-sm font-medium text-slate-700">
              Simulation outcome
            </label>
            <select
              id="dep-sim"
              value={form.simulationOutcome}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, simulationOutcome: e.target.value }))
              }
              className="input-field"
            >
              <option value="auto">Auto (realistic ~75% success / ~25% failure)</option>
              <option value="success">Force Success (demo happy path)</option>
              <option value="fail">Force Failure (demo incident workflow)</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={creating} className="btn-primary">
              <Rocket className="h-4 w-4" />
              {creating ? 'Queueing...' : 'Trigger deployment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Deployment"
        description="Removes the deployment record, cancels any active simulation timer, and deletes linked logs and incidents."
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-600">
          Delete deployment{' '}
          <span className="font-mono font-semibold text-slate-900">
            {deleteTarget?.branch}@{shortSha(deleteTarget?.commitHash)}
          </span>
          ?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteTarget(null)} className="btn-secondary">
            Cancel
          </button>
          <button type="button" disabled={deleting} onClick={handleDelete} className="btn-danger">
            {deleting ? 'Deleting...' : 'Delete deployment'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
