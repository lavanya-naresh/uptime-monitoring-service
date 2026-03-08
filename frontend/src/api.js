const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(text || 'Request failed')
  }

  if (response.status === 204) {
    return null
  }

  return response.json()
}

export const api = {
  listUsers: () => request('/users'),
  createUser: (payload) => request('/users', { method: 'POST', body: JSON.stringify(payload) }),
  listMonitors: (userId) => request(`/monitors${userId ? `?user_id=${userId}` : ''}`),
  createMonitor: (payload) => request('/monitors', { method: 'POST', body: JSON.stringify(payload) }),
  updateMonitor: (id, payload) => request(`/monitors/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteMonitor: (id) => request(`/monitors/${id}`, { method: 'DELETE' }),
  getMonitorChecks: (id, limit = 100) => request(`/monitors/${id}/checks?limit=${limit}`),
  getMonitorSummary: (id) => request(`/monitors/${id}/summary`),
  getDashboardSummary: () => request('/dashboard/summary'),
}
