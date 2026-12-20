import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { ProtectedRoute } from '../src/routes/ProtectedRoute.jsx';
import { LoginPage } from '../src/pages/LoginPage.jsx';
import { RegisterPage } from '../src/pages/RegisterPage.jsx';
import { authApi } from '../src/api/endpoints.js';

vi.mock('../src/api/endpoints.js', () => ({
  authApi: {
    login: vi.fn(),
    register: vi.fn(),
    me: vi.fn()
  },
  projectsApi: { list: vi.fn() },
  deploymentsApi: { list: vi.fn(), getById: vi.fn(), create: vi.fn(), remove: vi.fn() },
  logsApi: { list: vi.fn() },
  incidentsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn() },
  analyticsApi: { summary: vi.fn() }
}));

function renderWithRoutes(initialPath) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<div>Protected Dashboard View</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Authentication and protected routes', () => {
  it('redirects unauthenticated users from /dashboard to /login', async () => {
    renderWithRoutes('/dashboard');
    expect(await screen.findByText('Sign in to DeployPulse')).toBeInTheDocument();
  });

  it('logs in user and navigates to protected dashboard', async () => {
    const user = userEvent.setup();
    authApi.login.mockResolvedValueOnce({
      token: 'jwt-token-123',
      user: { id: '1', name: 'Alice', email: 'alice@example.com' }
    });

    renderWithRoutes('/login');
    await user.type(screen.getByLabelText(/email address/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Password123!');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByText('Protected Dashboard View')).toBeInTheDocument();
    expect(localStorage.getItem('deploypulse_token')).toBe('jwt-token-123');
    expect(authApi.login).toHaveBeenCalledWith({
      email: 'alice@example.com',
      password: 'Password123!'
    });
  });

  it('displays server error banner on failed login', async () => {
    const user = userEvent.setup();
    authApi.login.mockRejectedValueOnce({
      response: { data: { error: { message: 'Invalid email or password' } } }
    });

    renderWithRoutes('/login');
    await user.type(screen.getByLabelText(/email address/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'wrong');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('validates password confirmation before calling register API', async () => {
    const user = userEvent.setup();
    renderWithRoutes('/register');

    await user.type(screen.getByLabelText(/full name/i), 'Bob');
    await user.type(screen.getByLabelText(/work email/i), 'bob@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'Password123!');
    await user.type(screen.getByLabelText(/confirm password/i), 'Mismatch123!');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Passwords do not match.');
    await waitFor(() => expect(authApi.register).not.toHaveBeenCalled());
  });
});
