import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeploymentDetailPage } from '../src/pages/DeploymentDetailPage.jsx';
import { LogsPage } from '../src/pages/LogsPage.jsx';
import { IncidentsPage } from '../src/pages/IncidentsPage.jsx';
import {
  deploymentsApi,
  incidentsApi,
  logsApi,
  projectsApi
} from '../src/api/endpoints.js';

vi.mock('../src/api/endpoints.js', () => ({
  projectsApi: { list: vi.fn() },
  deploymentsApi: { getById: vi.fn(), list: vi.fn(), remove: vi.fn() },
  logsApi: { list: vi.fn() },
  incidentsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn() }
}));

describe('Deployment details, logs, and incidents journeys', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders failed deployment logs and creates an incident from detail view', async () => {
    const user = userEvent.setup();
    deploymentsApi.getById.mockResolvedValue({
      id: 'dep-fail',
      project: { id: 'p1', name: 'orders-api' },
      environment: 'Production',
      status: 'Failed',
      branch: 'main',
      commitHash: 'a1b2c3d4e5',
      errorMessage: 'Health check returned HTTP 503',
      durationMs: 4200,
      createdAt: '2026-12-19T08:00:00Z',
      logs: [
        {
          id: 'l1',
          level: 'error',
          stage: 'deploy',
          message: 'Health check returned HTTP 503',
          timestamp: '2026-12-19T08:00:04Z'
        }
      ],
      incidents: []
    });
    incidentsApi.create.mockResolvedValueOnce({ id: 'inc-1' });

    render(
      <MemoryRouter initialEntries={['/deployments/dep-fail']}>
        <Routes>
          <Route path="/deployments/:id" element={<DeploymentDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('orders-api')).toBeInTheDocument();
    expect(screen.getAllByText('Health check returned HTTP 503')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: /create incident/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^create incident$/i }));

    expect(incidentsApi.create).toHaveBeenCalledWith(
      expect.objectContaining({
        deploymentId: 'dep-fail',
        severity: 'Critical'
      })
    );
  });

  it('filters deployment logs by level', async () => {
    const user = userEvent.setup();
    projectsApi.list.mockResolvedValue([{ id: 'p1', name: 'orders-api' }]);
    logsApi.list.mockResolvedValue({
      data: [
        {
          id: 'l1',
          level: 'error',
          stage: 'deploy',
          message: 'Migration lock timeout',
          timestamp: '2026-12-19T08:00:04Z',
          project: { id: 'p1', name: 'orders-api' },
          deployment: { id: 'd1', status: 'Failed', commitHash: '1234567' }
        }
      ],
      meta: { page: 1, limit: 25, total: 1, totalPages: 1 }
    });

    render(
      <MemoryRouter>
        <LogsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Migration lock timeout')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/filter logs by log level/i), 'error');

    expect(logsApi.list).toHaveBeenLastCalledWith(
      expect.objectContaining({ level: 'error', page: 1 }),
      expect.any(AbortSignal)
    );
  });

  it('updates incident status and resolution notes', async () => {
    const user = userEvent.setup();
    projectsApi.list.mockResolvedValue([{ id: 'p1', name: 'orders-api' }]);
    deploymentsApi.list.mockResolvedValue({ data: [] });
    incidentsApi.list.mockResolvedValue({
      data: [
        {
          id: 'inc-1',
          title: 'Prod outage',
          severity: 'High',
          status: 'Open',
          resolvedAt: null,
          project: { id: 'p1', name: 'orders-api' },
          deployment: { id: 'd1', environment: 'Production', commitHash: 'abcdef1' }
        }
      ],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 }
    });
    incidentsApi.update.mockResolvedValueOnce({ id: 'inc-1', status: 'Resolved' });

    render(
      <MemoryRouter>
        <IncidentsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Prod outage')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /update/i }));
    const dialog = screen.getByRole('dialog');
    await user.selectOptions(within(dialog).getByLabelText(/status/i), 'Resolved');
    await user.type(within(dialog).getByLabelText(/resolution notes/i), 'Rolled back release');
    await user.click(within(dialog).getByRole('button', { name: /save changes/i }));

    expect(incidentsApi.update).toHaveBeenCalledWith('inc-1', {
      status: 'Resolved',
      severity: 'High',
      resolutionNotes: 'Rolled back release'
    });
  });
});
