import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, FolderGit2, Pencil, Plus, Rocket, Trash2 } from 'lucide-react';
import { projectsApi } from '../api/endpoints.js';
import { StatusBadge } from '../components/common/Badges.jsx';
import { EmptyState, ErrorBanner, LoadingState } from '../components/common/FeedbackStates.jsx';
import { Modal } from '../components/common/Modal.jsx';
import { extractErrorMessage, formatDateTime, isCanceledError } from '../utils/formatters.js';

const EMPTY_FORM = { name: '', description: '', repoUrl: '' };

export function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchProjects = useCallback(async ({ signal } = {}) => {
    setLoading(true);
    setError('');
    try {
      const data = await projectsApi.list(signal);
      setProjects(data);
    } catch (err) {
      if (!isCanceledError(err)) {
        setError(extractErrorMessage(err, 'Failed to load projects.'));
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchProjects({ signal: controller.signal });
    return () => controller.abort();
  }, [fetchProjects]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (project) => {
    setEditing(project);
    setForm({
      name: project.name,
      description: project.description || '',
      repoUrl: project.repoUrl
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        repoUrl: form.repoUrl.trim()
      };
      if (editing) {
        await projectsApi.update(editing.id, payload);
      } else {
        await projectsApi.create(payload);
      }
      setModalOpen(false);
      await fetchProjects();
    } catch (err) {
      setFormError(extractErrorMessage(err, 'Unable to save project.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await projectsApi.remove(deleteTarget.id);
      setDeleteTarget(null);
      await fetchProjects();
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to delete project.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Projects</h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage services and repositories connected to your deployment pipeline.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          New Project
        </button>
      </div>

      <ErrorBanner message={error} onRetry={() => fetchProjects()} />

      {loading ? (
        <div className="card">
          <LoadingState label="Loading projects..." />
        </div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title="No projects yet"
          description="Register your first repository to start triggering deployments and tracking release health."
          action={
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus className="h-4 w-4" />
              Create first project
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <div key={project.id} className="card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-slate-900">
                      {project.name}
                    </h2>
                    <a
                      href={project.repoUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex max-w-full items-center gap-1 truncate text-xs text-slate-500 hover:text-emerald-700"
                    >
                      <span className="truncate">{project.repoUrl.replace(/^https?:\/\//, '')}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(project)}
                      aria-label={`Edit ${project.name}`}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(project)}
                      aria-label={`Delete ${project.name}`}
                      className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <p className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm text-slate-600">
                  {project.description || 'No description provided.'}
                </p>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                  <div>
                    <p className="text-lg font-semibold text-slate-900">
                      {project.stats?.deploymentCount ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-500">Deploys</p>
                  </div>
                  <div>
                    <p className="text-lg font-semibold text-slate-900">
                      {project.stats?.successRate ?? 0}%
                    </p>
                    <p className="text-[11px] text-slate-500">Success</p>
                  </div>
                  <div>
                    <p
                      className={`text-lg font-semibold ${
                        (project.stats?.openIncidents ?? 0) > 0 ? 'text-rose-600' : 'text-slate-900'
                      }`}
                    >
                      {project.stats?.openIncidents ?? 0}
                    </p>
                    <p className="text-[11px] text-slate-500">Open Inc.</p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  {project.stats?.lastStatus ? (
                    <>
                      <StatusBadge status={project.stats.lastStatus} />
                      <span>{formatDateTime(project.stats.lastDeploymentAt)}</span>
                    </>
                  ) : (
                    <span>No deployments yet</span>
                  )}
                </div>
                <Link
                  to={`/deployments?projectId=${project.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-600"
                >
                  <Rocket className="h-3.5 w-3.5" />
                  Deploys
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Project' : 'Create Project'}
        description="Provide a unique project name and repository URL."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <ErrorBanner message={formError} />

          <div>
            <label htmlFor="proj-name" className="mb-1.5 block text-sm font-medium text-slate-700">
              Project name
            </label>
            <input
              id="proj-name"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="payments-api"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="proj-repo" className="mb-1.5 block text-sm font-medium text-slate-700">
              Repository URL
            </label>
            <input
              id="proj-repo"
              type="url"
              required
              value={form.repoUrl}
              onChange={(e) => setForm((prev) => ({ ...prev, repoUrl: e.target.value }))}
              placeholder="https://github.com/org/payments-api"
              className="input-field"
            />
          </div>

          <div>
            <label htmlFor="proj-desc" className="mb-1.5 block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="proj-desc"
              rows={3}
              maxLength={500}
              value={form.description}
              onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Core payment processing API and webhook worker"
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Create project'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Project"
        description="This action permanently removes the project and cascades to all linked deployments, logs, and incidents."
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-600">
          Are you sure you want to delete{' '}
          <span className="font-semibold text-slate-900">{deleteTarget?.name}</span>?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteTarget(null)} className="btn-secondary">
            Cancel
          </button>
          <button type="button" disabled={deleting} onClick={handleDelete} className="btn-danger">
            {deleting ? 'Deleting...' : 'Delete project'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
