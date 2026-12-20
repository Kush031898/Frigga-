import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Plus } from 'lucide-react';
import { deploymentsApi, incidentsApi, projectsApi } from '../api/endpoints.js';
import { IncidentStatusBadge, SeverityBadge } from '../components/common/Badges.jsx';
import { EmptyState, ErrorBanner, LoadingState } from '../components/common/FeedbackStates.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { Pagination } from '../components/common/Pagination.jsx';
import {
  extractErrorMessage,
  formatDateTime,
  isCanceledError,
  shortSha
} from '../utils/formatters.js';

const INCIDENT_STATUSES = ['Open', 'Investigating', 'Resolved'];
const SEVERITIES = ['Low', 'Medium', 'High', 'Critical'];

export function IncidentsPage() {
  const [projects, setProjects] = useState([]);
  const [failedDeployments, setFailedDeployments] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [filters, setFilters] = useState({
    projectId: '',
    status: '',
    severity: '',
    page: 1,
    limit: 10
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    deploymentId: '',
    title: '',
    description: '',
    severity: 'High'
  });
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    status: 'Open',
    severity: 'High',
    resolutionNotes: ''
  });
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadMetadata = useCallback(async (signal) => {
    try {
      const [projList, failedRes] = await Promise.all([
        projectsApi.list(signal),
        deploymentsApi.list({ status: 'Failed', page: 1, limit: 50 }, signal)
      ]);
      setProjects(projList);
      setFailedDeployments(failedRes.data || []);
    } catch (err) {
      if (!isCanceledError(err)) {
        setProjects([]);
        setFailedDeployments([]);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadMetadata(controller.signal);
    return () => controller.abort();
  }, [loadMetadata]);

  const fetchIncidents = useCallback(
    async ({ signal } = {}) => {
      setLoading(true);
      setError('');
      try {
        const res = await incidentsApi.list(filters, signal);
        setIncidents(res.data || []);
        setMeta(res.meta || null);
      } catch (err) {
        if (!isCanceledError(err)) {
          setError(extractErrorMessage(err, 'Failed to load incidents.'));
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
    fetchIncidents({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchIncidents]);

  const updateFilter = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  };

  const openCreateModal = () => {
    const first = failedDeployments[0];
    setCreateForm({
      deploymentId: first?.id || '',
      title: '',
      description: first?.errorMessage || '',
      severity: 'High'
    });
    setCreateError('');
    setCreateOpen(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreateError('');
    setCreating(true);
    try {
      await incidentsApi.create({
        ...createForm,
        title: createForm.title.trim(),
        description: createForm.description.trim()
      });
      setCreateOpen(false);
      await fetchIncidents();
    } catch (err) {
      setCreateError(extractErrorMessage(err, 'Could not create incident.'));
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (inc) => {
    setEditTarget(inc);
    setEditForm({
      status: inc.status,
      severity: inc.severity,
      resolutionNotes: inc.resolutionNotes || ''
    });
    setEditError('');
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError('');
    setSaving(true);
    try {
      await incidentsApi.update(editTarget.id, {
        status: editForm.status,
        severity: editForm.severity,
        resolutionNotes: editForm.resolutionNotes.trim()
      });
      setEditTarget(null);
      await fetchIncidents();
    } catch (err) {
      setEditError(extractErrorMessage(err, 'Could not update incident.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Incidents</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track triage severity, root cause notes, and resolution status for failed deployments.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          disabled={failedDeployments.length === 0}
          className="btn-primary"
          title={
            failedDeployments.length === 0
              ? 'Incidents require at least one Failed deployment'
              : undefined
          }
        >
          <Plus className="h-4 w-4" />
          Report Incident
        </button>
      </div>

      <div className="card flex flex-wrap items-center gap-3 p-4">
        <select
          aria-label="Filter incidents by project"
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
          aria-label="Filter incidents by status"
          value={filters.status}
          onChange={(e) => updateFilter('status', e.target.value)}
          className="input-field w-auto"
        >
          <option value="">All statuses</option>
          {INCIDENT_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter incidents by severity"
          value={filters.severity}
          onChange={(e) => updateFilter('severity', e.target.value)}
          className="input-field w-auto"
        >
          <option value="">All severities</option>
          {SEVERITIES.map((sev) => (
            <option key={sev} value={sev}>
              {sev}
            </option>
          ))}
        </select>

        {(filters.projectId || filters.status || filters.severity) && (
          <button
            type="button"
            onClick={() =>
              setFilters({ projectId: '', status: '', severity: '', page: 1, limit: 10 })
            }
            className="text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            Clear filters
          </button>
        )}
      </div>

      <ErrorBanner message={error} onRetry={() => fetchIncidents()} />

      {loading ? (
        <div className="card">
          <LoadingState label="Loading incidents..." />
        </div>
      ) : incidents.length === 0 ? (
        <EmptyState
          icon={failedDeployments.length === 0 ? CheckCircle2 : AlertTriangle}
          title="No incidents found"
          description={
            failedDeployments.length === 0
              ? 'All deployments are healthy. Incidents can be logged once a deployment fails.'
              : 'No incidents match your current filters.'
          }
          action={
            failedDeployments.length > 0 && (
              <button type="button" onClick={openCreateModal} className="btn-primary">
                <Plus className="h-4 w-4" />
                Report incident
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
                  <th className="px-5 py-3">Incident</th>
                  <th className="px-5 py-3">Deployment</th>
                  <th className="px-5 py-3">Severity</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Resolved</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {incidents.map((inc) => (
                  <tr key={inc.id} className="transition hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900">{inc.title}</p>
                      {inc.resolutionNotes ? (
                        <p className="max-w-sm truncate text-xs text-emerald-700">
                          Resolution: {inc.resolutionNotes}
                        </p>
                      ) : inc.description ? (
                        <p className="max-w-sm truncate text-xs text-slate-500">
                          {inc.description}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-5 py-3">
                      <Link
                        to={inc.deployment?.id ? `/deployments/${inc.deployment.id}` : '/deployments'}
                        className="font-medium text-slate-800 hover:text-emerald-700 hover:underline"
                      >
                        {inc.project?.name || 'Project'}
                      </Link>
                      <p className="font-mono text-xs text-slate-500">
                        {inc.deployment?.environment} · {shortSha(inc.deployment?.commitHash)}
                      </p>
                    </td>
                    <td className="px-5 py-3">
                      <SeverityBadge severity={inc.severity} />
                    </td>
                    <td className="px-5 py-3">
                      <IncidentStatusBadge status={inc.status} />
                    </td>
                    <td className="px-5 py-3 text-slate-500">
                      {inc.resolvedAt ? formatDateTime(inc.resolvedAt) : '—'}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(inc)}
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        Update
                      </button>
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

      {/* Create Incident Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Report Incident"
        description="Incidents must be linked to a Failed deployment."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <ErrorBanner message={createError} />

          <div>
            <label htmlFor="new-inc-dep" className="mb-1.5 block text-sm font-medium text-slate-700">
              Failed deployment
            </label>
            <select
              id="new-inc-dep"
              required
              value={createForm.deploymentId}
              onChange={(e) => {
                const chosen = failedDeployments.find((d) => d.id === e.target.value);
                setCreateForm((prev) => ({
                  ...prev,
                  deploymentId: e.target.value,
                  description: prev.description || chosen?.errorMessage || ''
                }));
              }}
              className="input-field"
            >
              {failedDeployments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.project?.name || 'Project'} — {d.environment} ({d.branch}@
                  {shortSha(d.commitHash)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="new-inc-title" className="mb-1.5 block text-sm font-medium text-slate-700">
              Title
            </label>
            <input
              id="new-inc-title"
              type="text"
              required
              minLength={3}
              maxLength={150}
              value={createForm.title}
              onChange={(e) => setCreateForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Production API outage after migration"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="new-inc-sev" className="mb-1.5 block text-sm font-medium text-slate-700">
              Severity
            </label>
            <select
              id="new-inc-sev"
              value={createForm.severity}
              onChange={(e) => setCreateForm((prev) => ({ ...prev, severity: e.target.value }))}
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
            <label htmlFor="new-inc-desc" className="mb-1.5 block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="new-inc-desc"
              rows={3}
              maxLength={1000}
              value={createForm.description}
              onChange={(e) =>
                setCreateForm((prev) => ({ ...prev, description: e.target.value }))
              }
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={creating} className="btn-danger">
              {creating ? 'Reporting...' : 'Report incident'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Incident Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Update Incident"
        description={editTarget?.title}
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <ErrorBanner message={editError} />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-inc-status" className="mb-1.5 block text-sm font-medium text-slate-700">
                Status
              </label>
              <select
                id="edit-inc-status"
                value={editForm.status}
                onChange={(e) => setEditForm((prev) => ({ ...prev, status: e.target.value }))}
                className="input-field"
              >
                {INCIDENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="edit-inc-sev" className="mb-1.5 block text-sm font-medium text-slate-700">
                Severity
              </label>
              <select
                id="edit-inc-sev"
                value={editForm.severity}
                onChange={(e) => setEditForm((prev) => ({ ...prev, severity: e.target.value }))}
                className="input-field"
              >
                {SEVERITIES.map((sev) => (
                  <option key={sev} value={sev}>
                    {sev}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="edit-inc-notes" className="mb-1.5 block text-sm font-medium text-slate-700">
              Resolution notes
            </label>
            <textarea
              id="edit-inc-notes"
              rows={3}
              maxLength={1000}
              value={editForm.resolutionNotes}
              onChange={(e) =>
                setEditForm((prev) => ({ ...prev, resolutionNotes: e.target.value }))
              }
              placeholder="Describe the root cause and fix applied..."
              className="input-field"
            />
          </div>

          {editTarget?.resolvedAt && (
            <p className="text-xs text-slate-500">
              Originally resolved at {formatDateTime(editTarget.resolvedAt)}. Keeping status as
              Resolved preserves this timestamp.
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditTarget(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
