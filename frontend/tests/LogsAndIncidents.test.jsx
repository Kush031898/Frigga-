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
        description: 'Health check returned HTTP 503',
        severity: 'Critical'
      })
    );
    expect(await screen.findByText('No incidents reported for this deployment.')).toBeInTheDocument();
  });

  it('keeps the incident form open and shows an API error when detail-view reporting fails', async () => {
    const user = userEvent.setup();
    deploymentsApi.getById.mockResolvedValue({
      id: 'dep-fail',
      project: { id: 'p1', name: 'orders-api' },
      environment: 'Staging',
      status: 'Failed',
      branch: 'main',
      commitHash: 'a1b2c3d4e5',
      errorMessage: 'Build verification failed',
      logs: [],
      incidents: []
    });
    incidentsApi.create.mockRejectedValueOnce({
      response: { data: { error: { message: 'Incident service unavailable' } } }
    });

    render(
      <MemoryRouter initialEntries={['/deployments/dep-fail']}>
        <Routes>
          <Route path="/deployments/:id" element={<DeploymentDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    await user.click(await screen.findByRole('button', { name: /create incident/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText(/title/i)).toHaveValue(
      'Failed Staging deploy (a1b2c3d)'
    );
    expect(within(dialog).getByLabelText(/severity/i)).toHaveValue('High');
    expect(within(dialog).getByLabelText(/description/i)).toHaveValue(
      'Build verification failed'
    );
    await user.click(within(dialog).getByRole('button', { name: /^create incident$/i }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Incident service unavailable'
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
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

  it('reports an incident from the Incidents page and refreshes the list', async () => {
    const user = userEvent.setup();
    projectsApi.list.mockResolvedValue([{ id: 'p1', name: 'orders-api' }]);
    deploymentsApi.list.mockResolvedValue({
      data: [
        {
          id: 'dep-fail',
          project: { id: 'p1', name: 'orders-api' },
          environment: 'Production',
          status: 'Failed',
          branch: 'main',
          commitHash: 'a1b2c3d4e5',
          errorMessage: 'Health check returned 503'
        }
      ]
    });
    incidentsApi.list
      .mockResolvedValueOnce({ data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 1 } })
      .mockResolvedValueOnce({
        data: [
          {
            id: 'inc-new',
            title: 'Production API outage',
            description: 'Health check returned 503',
            severity: 'Critical',
            status: 'Open',
            resolvedAt: null,
            project: { id: 'p1', name: 'orders-api' },
            deployment: {
              id: 'dep-fail',
              environment: 'Production',
              commitHash: 'a1b2c3d4e5'
            }
          }
        ],
        meta: { page: 1, limit: 10, total: 1, totalPages: 1 }
      });
    incidentsApi.create.mockResolvedValueOnce({ id: 'inc-new' });

    render(
      <MemoryRouter>
        <IncidentsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('No incidents found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Report Incident', exact: true }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByLabelText(/failed deployment/i)).toHaveValue('dep-fail');
    expect(within(dialog).getByLabelText(/description/i)).toHaveValue(
      'Health check returned 503'
    );
    await user.type(within(dialog).getByLabelText(/^title$/i), 'Production API outage');
    await user.selectOptions(within(dialog).getByLabelText(/severity/i), 'Critical');
    await user.click(within(dialog).getByRole('button', { name: /^report incident$/i }));

    expect(incidentsApi.create).toHaveBeenCalledWith({
      deploymentId: 'dep-fail',
      title: 'Production API outage',
      description: 'Health check returned 503',
      severity: 'Critical'
    });
    expect(await screen.findByText('Production API outage')).toBeInTheDocument();
    expect(incidentsApi.list).toHaveBeenCalledTimes(2);
  });
});
