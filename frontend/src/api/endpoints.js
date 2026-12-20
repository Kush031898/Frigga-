import { apiClient } from './client.js';

function cleanParams(params = {}) {
  const out = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      out[key] = value;
    }
  }
  return out;
}

export const authApi = {
  register: (payload) => apiClient.post('/auth/register', payload).then((r) => r.data.data),
  login: (payload) => apiClient.post('/auth/login', payload).then((r) => r.data.data),
  me: (signal) => apiClient.get('/auth/me', { signal }).then((r) => r.data.data.user)
};

export const projectsApi = {
  list: (signal) => apiClient.get('/projects', { signal }).then((r) => r.data.data),
  getById: (id, signal) => apiClient.get(`/projects/${id}`, { signal }).then((r) => r.data.data),
  create: (payload) => apiClient.post('/projects', payload).then((r) => r.data.data),
  update: (id, payload) => apiClient.patch(`/projects/${id}`, payload).then((r) => r.data.data),
  remove: (id) => apiClient.delete(`/projects/${id}`)
};

export const deploymentsApi = {
  list: (params, signal) =>
    apiClient.get('/deployments', { params: cleanParams(params), signal }).then((r) => r.data),
  getById: (id, signal) =>
    apiClient.get(`/deployments/${id}`, { signal }).then((r) => r.data.data),
  create: (payload) => apiClient.post('/deployments', payload).then((r) => r.data.data),
  remove: (id) => apiClient.delete(`/deployments/${id}`),
  getLogs: (id, signal) =>
    apiClient.get(`/deployments/${id}/logs`, { signal }).then((r) => r.data.data)
};

export const logsApi = {
  list: (params, signal) =>
    apiClient.get('/logs', { params: cleanParams(params), signal }).then((r) => r.data)
};

export const incidentsApi = {
  list: (params, signal) =>
    apiClient.get('/incidents', { params: cleanParams(params), signal }).then((r) => r.data),
  getById: (id, signal) => apiClient.get(`/incidents/${id}`, { signal }).then((r) => r.data.data),
  create: (payload) => apiClient.post('/incidents', payload).then((r) => r.data.data),
  update: (id, payload) => apiClient.patch(`/incidents/${id}`, payload).then((r) => r.data.data)
};

export const analyticsApi = {
  summary: (params, signal) =>
    apiClient
      .get('/analytics/summary', { params: cleanParams(params), signal })
      .then((r) => r.data.data)
};
