import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardPage } from '../src/pages/DashboardPage.jsx';
import { analyticsApi, projectsApi } from '../src/api/endpoints.js';

vi.mock('../src/api/endpoints.js', () => ({
  projectsApi: { list: vi.fn() },
  analyticsApi: { summary: vi.fn() }
}));

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders live analytics KPIs, empty recent activity state, and updates on timeframe filter', async () => {
    const user = userEvent.setup();
    projectsApi.list.mockResolvedValue([{ id: 'p1', name: 'payments-api' }]);
    analyticsApi.summary.mockResolvedValue({
      totals: {
        total: 12,
        queued: 0,
        running: 0,
        successful: 9,
        failed: 3,
        successRate: 75,
        avgDurationMs: 4200,
        openIncidents: 2
      },
      trends: [
        { date: '2026-12-18', total: 6, successful: 4, failed: 2 },
        { date: '2026-12-19', total: 6, successful: 5, failed: 1 }
      ],
      byEnvironment: [
        { environment: 'Development', total: 4, successful: 4, failed: 0 },
        { environment: 'Staging', total: 4, successful: 3, failed: 1 },
        { environment: 'Production', total: 4, successful: 2, failed: 2 }
      ],
      recentActivity: []
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('12')).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getByText('9 / 3')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('No deployments yet')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/time window/i), '30');
    expect(analyticsApi.summary).toHaveBeenLastCalledWith(
      { days: 30, projectId: '' },
      expect.any(AbortSignal)
    );
  });

  it('renders error banner when analytics API fails', async () => {
    projectsApi.list.mockResolvedValue([]);
    analyticsApi.summary.mockRejectedValueOnce({
      response: { data: { error: { message: 'Analytics unavailable' } } }
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Analytics unavailable');
  });
});
