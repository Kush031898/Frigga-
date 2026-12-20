import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsPage } from '../src/pages/ProjectsPage.jsx';
import { DeploymentsPage } from '../src/pages/DeploymentsPage.jsx';
import { deploymentsApi, projectsApi } from '../src/api/endpoints.js';

vi.mock('../src/api/endpoints.js', () => ({
  projectsApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn()
  },
  deploymentsApi: {
    list: vi.fn(),
    create: vi.fn(),
    remove: vi.fn()
  }
}));

describe('Projects and Deployments journeys', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows empty state and creates a new project via modal', async () => {
    const user = userEvent.setup();
    projectsApi.list.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        id: 'proj-1',
        name: 'payments-api',
        description: 'Handles checkouts',
        repoUrl: 'https://github.com/acme/payments-api',
        stats: {
          deploymentCount: 0,
          successRate: 0,
          openIncidents: 0,
          lastStatus: null,
          lastDeploymentAt: null
        }
      }
    ]);
    projectsApi.create.mockResolvedValueOnce({ id: 'proj-1', name: 'payments-api' });

    render(
      <MemoryRouter>
        <ProjectsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('No projects yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /create first project/i }));

    await user.type(screen.getByLabelText(/project name/i), 'payments-api');
    await user.type(screen.getByLabelText(/repository url/i), 'https://github.com/acme/payments-api');
    await user.type(screen.getByLabelText(/description/i), 'Handles checkouts');
    await user.click(screen.getByRole('button', { name: /^create project$/i }));

    expect(await screen.findByText('payments-api')).toBeInTheDocument();
    expect(projectsApi.create).toHaveBeenCalledWith({
      name: 'payments-api',
      repoUrl: 'https://github.com/acme/payments-api',
      description: 'Handles checkouts'
    });
  });

  it('shows error banner on projects failure and supports retry', async () => {
    const user = userEvent.setup();
    projectsApi.list
      .mockRejectedValueOnce({ response: { data: { error: { message: 'Network unavailable' } } } })
      .mockResolvedValueOnce([]);

    render(
      <MemoryRouter>
        <ProjectsPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Network unavailable');
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('No projects yet')).toBeInTheDocument();
  });

  it('triggers a deployment and navigates to its detail route', async () => {
    const user = userEvent.setup();
    projectsApi.list.mockResolvedValue([{ id: 'proj-1', name: 'payments-api' }]);
    deploymentsApi.list.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 }
    });
    deploymentsApi.create.mockResolvedValueOnce({ id: 'dep-99' });

    render(
      <MemoryRouter initialEntries={['/deployments']}>
        <Routes>
          <Route path="/deployments" element={<DeploymentsPage />} />
          <Route path="/deployments/:id" element={<div>Deployment Detail dep-99</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('No deployments found')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /new deployment/i }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/commit hash/i), 'ABCDEF1234');
    await user.selectOptions(within(dialog).getByLabelText(/simulation outcome/i), 'fail');
    await user.click(within(dialog).getByRole('button', { name: /trigger deployment/i }));

    expect(await screen.findByText('Deployment Detail dep-99')).toBeInTheDocument();
    await waitFor(() =>
      expect(deploymentsApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 'proj-1',
          commitHash: 'abcdef1234',
          simulationOutcome: 'fail'
        })
      )
    );
  });
});
