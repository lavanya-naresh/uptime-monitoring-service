import { useEffect, useMemo, useState } from 'react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts'
import { api } from './api'

const emptyMonitor = {
  user_id: '',
  name: '',
  url: 'https://example.com',
  frequency_seconds: 60,
  timeout_seconds: 10,
  slow_threshold_ms: 1500,
  action_type: 'log',
  action_target: '',
  enabled: true,
}

function StatCard({ label, value }) {
  return (
    <div className="card stat-card">
      <div className="muted">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  )
}

export default function App() {
  const [users, setUsers] = useState([])
  const [selectedUserId, setSelectedUserId] = useState('')
  const [monitors, setMonitors] = useState([])
  const [selectedMonitorId, setSelectedMonitorId] = useState(null)
  const [summary, setSummary] = useState(null)
  const [dashboard, setDashboard] = useState(null)
  const [checks, setChecks] = useState([])
  const [userForm, setUserForm] = useState({ name: '', email: '' })
  const [monitorForm, setMonitorForm] = useState(emptyMonitor)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const selectedMonitor = useMemo(
    () => monitors.find((monitor) => monitor.id === selectedMonitorId) || null,
    [monitors, selectedMonitorId],
  )

  async function loadUsers() {
    const data = await api.listUsers()
    setUsers(data)
    if (!selectedUserId && data.length > 0) {
      setSelectedUserId(String(data[0].id))
      setMonitorForm((current) => ({ ...current, user_id: data[0].id }))
    }
  }

  async function loadMonitors(userId = selectedUserId) {
    const data = await api.listMonitors(userId || undefined)
    setMonitors(data)
    if (data.length > 0 && !selectedMonitorId) {
      setSelectedMonitorId(data[0].id)
    }
    if (data.length === 0) {
      setSelectedMonitorId(null)
      setChecks([])
      setSummary(null)
    }
  }

  async function loadDashboard() {
    const data = await api.getDashboardSummary()
    setDashboard(data)
  }

  async function loadMonitorDetail(monitorId) {
    if (!monitorId) return
    const [summaryData, checksData] = await Promise.all([
      api.getMonitorSummary(monitorId),
      api.getMonitorChecks(monitorId, 100),
    ])
    setSummary(summaryData)
    setChecks(checksData.reverse())
  }

  useEffect(() => {
    const boot = async () => {
      try {
        setLoading(true)
        await loadUsers()
        await loadDashboard()
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }
    boot()
  }, [])

  useEffect(() => {
    if (!selectedUserId) return
    loadMonitors(selectedUserId).catch((err) => setError(err.message))
    setMonitorForm((current) => ({ ...current, user_id: Number(selectedUserId) }))
  }, [selectedUserId])

  useEffect(() => {
    if (!selectedMonitorId) return
    loadMonitorDetail(selectedMonitorId).catch((err) => setError(err.message))
  }, [selectedMonitorId])

  useEffect(() => {
    const id = setInterval(() => {
      loadDashboard().catch(() => undefined)
      if (selectedUserId) loadMonitors(selectedUserId).catch(() => undefined)
      if (selectedMonitorId) loadMonitorDetail(selectedMonitorId).catch(() => undefined)
    }, 10000)
    return () => clearInterval(id)
  }, [selectedUserId, selectedMonitorId])

  async function handleCreateUser(event) {
    event.preventDefault()
    try {
      setError('')
      await api.createUser(userForm)
      setUserForm({ name: '', email: '' })
      await loadUsers()
      await loadDashboard()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleCreateMonitor(event) {
    event.preventDefault()
    try {
      setError('')
      const payload = {
        ...monitorForm,
        user_id: Number(monitorForm.user_id),
        frequency_seconds: Number(monitorForm.frequency_seconds),
        timeout_seconds: Number(monitorForm.timeout_seconds),
        slow_threshold_ms: Number(monitorForm.slow_threshold_ms),
        action_target: monitorForm.action_target || null,
      }
      await api.createMonitor(payload)
      setMonitorForm((current) => ({ ...emptyMonitor, user_id: current.user_id }))
      await loadMonitors(selectedUserId)
      await loadDashboard()
    } catch (err) {
      setError(err.message)
    }
  }

  async function toggleMonitor(monitor) {
    try {
      setError('')
      await api.updateMonitor(monitor.id, { ...monitor, enabled: !monitor.enabled })
      await loadMonitors(selectedUserId)
      await loadDashboard()
    } catch (err) {
      setError(err.message)
    }
  }

  async function removeMonitor(id) {
    try {
      setError('')
      await api.deleteMonitor(id)
      if (selectedMonitorId === id) setSelectedMonitorId(null)
      await loadMonitors(selectedUserId)
      await loadDashboard()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="page">
      <header className="hero">
        <div>
          <h1>Uptime Monitoring Service</h1>
          <p>FastAPI backend, React frontend, and Docker Compose monorepo.</p>
        </div>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <section className="stats-grid">
        <StatCard label="Users" value={dashboard?.total_users ?? '-'} />
        <StatCard label="Monitors" value={dashboard?.total_monitors ?? '-'} />
        <StatCard label="Enabled" value={dashboard?.enabled_monitors ?? '-'} />
        <StatCard label="Down" value={dashboard?.down_monitors ?? '-'} />
        <StatCard label="Slow" value={dashboard?.slow_monitors ?? '-'} />
      </section>

      <section className="layout-grid">
        <div className="column">
          <div className="card">
            <h2>Create user</h2>
            <form onSubmit={handleCreateUser} className="form-grid">
              <input
                placeholder="Name"
                value={userForm.name}
                onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                required
              />
              <input
                placeholder="Email"
                type="email"
                value={userForm.email}
                onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                required
              />
              <button type="submit">Add user</button>
            </form>
          </div>

          <div className="card">
            <div className="section-header">
              <h2>Users</h2>
              <select value={selectedUserId} onChange={(e) => setSelectedUserId(e.target.value)}>
                {users.length === 0 ? <option value="">No users</option> : null}
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name} ({user.email})
                  </option>
                ))}
              </select>
            </div>
            <div className="stack">
              {users.map((user) => (
                <div key={user.id} className={`list-item ${String(user.id) === selectedUserId ? 'selected' : ''}`}>
                  <div>
                    <strong>{user.name}</strong>
                    <div className="muted">{user.email}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>Create monitor</h2>
            <form onSubmit={handleCreateMonitor} className="form-grid">
              <input
                placeholder="Monitor name"
                value={monitorForm.name}
                onChange={(e) => setMonitorForm({ ...monitorForm, name: e.target.value })}
                required
              />
              <input
                placeholder="https://example.com"
                value={monitorForm.url}
                onChange={(e) => setMonitorForm({ ...monitorForm, url: e.target.value })}
                required
              />
              <div className="grid-2">
                <input
                  type="number"
                  min="10"
                  value={monitorForm.frequency_seconds}
                  onChange={(e) => setMonitorForm({ ...monitorForm, frequency_seconds: e.target.value })}
                  placeholder="Frequency (seconds)"
                />
                <input
                  type="number"
                  min="1"
                  value={monitorForm.timeout_seconds}
                  onChange={(e) => setMonitorForm({ ...monitorForm, timeout_seconds: e.target.value })}
                  placeholder="Timeout (seconds)"
                />
              </div>
              <input
                type="number"
                min="1"
                value={monitorForm.slow_threshold_ms}
                onChange={(e) => setMonitorForm({ ...monitorForm, slow_threshold_ms: e.target.value })}
                placeholder="Slow threshold (ms)"
              />
              <div className="grid-2">
                <select
                  value={monitorForm.action_type}
                  onChange={(e) => setMonitorForm({ ...monitorForm, action_type: e.target.value })}
                >
                  <option value="log">Log alert</option>
                  <option value="webhook">Webhook</option>
                </select>
                <input
                  placeholder="Webhook URL (optional)"
                  value={monitorForm.action_target}
                  onChange={(e) => setMonitorForm({ ...monitorForm, action_target: e.target.value })}
                />
              </div>
              <button type="submit" disabled={!selectedUserId || loading}>Add monitor</button>
            </form>
          </div>
        </div>

        <div className="column wide">
          <div className="card">
            <div className="section-header">
              <h2>Monitors</h2>
              <span className="muted">{monitors.length} configured</span>
            </div>
            <div className="stack">
              {monitors.map((monitor) => (
                <div key={monitor.id} className={`list-item ${monitor.id === selectedMonitorId ? 'selected' : ''}`}>
                  <div className="list-item-main" onClick={() => setSelectedMonitorId(monitor.id)}>
                    <strong>{monitor.name}</strong>
                    <div className="muted">{monitor.url}</div>
                    <div className="tag-row">
                      <span className="tag">Every {monitor.frequency_seconds}s</span>
                      <span className="tag">Slow {monitor.slow_threshold_ms}ms</span>
                      <span className={`tag ${monitor.enabled ? 'ok' : 'neutral'}`}>{monitor.enabled ? 'Enabled' : 'Paused'}</span>
                    </div>
                  </div>
                  <div className="action-row">
                    <button type="button" onClick={() => toggleMonitor(monitor)}>
                      {monitor.enabled ? 'Pause' : 'Resume'}
                    </button>
                    <button type="button" className="danger" onClick={() => removeMonitor(monitor.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              {monitors.length === 0 ? <div className="muted">No monitors for this user yet.</div> : null}
            </div>
          </div>

          <div className="card">
            <div className="section-header">
              <div>
                <h2>{selectedMonitor?.name || 'Monitor history'}</h2>
                <div className="muted">{selectedMonitor?.url || 'Select a monitor to inspect checks.'}</div>
              </div>
              <div className="tag-row">
                <span className="tag">Uptime {summary?.uptime_percentage ?? 0}%</span>
                <span className="tag">Checks {summary?.total_checks ?? 0}</span>
                <span className="tag">Avg {summary?.average_response_time_ms ?? '-'} ms</span>
                <span className={`tag ${summary?.last_status === 'down' ? 'down' : summary?.last_status === 'slow' ? 'slow' : 'ok'}`}>
                  {summary?.last_status || 'unknown'}
                </span>
              </div>
            </div>

            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height={260}>
                <LineChart data={checks}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="checked_at" tickFormatter={(value) => new Date(value).toLocaleTimeString()} minTickGap={24} />
                  <YAxis />
                  <Tooltip
                    formatter={(value) => [`${value ?? '-'} ms`, 'Response time']}
                    labelFormatter={(value) => new Date(value).toLocaleString()}
                  />
                  <Line type="monotone" dataKey="response_time_ms" dot={false} strokeWidth={2} connectNulls />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Checked at</th>
                    <th>Status</th>
                    <th>Response time</th>
                    <th>HTTP</th>
                    <th>Error</th>
                  </tr>
                </thead>
                <tbody>
                  {checks.slice().reverse().map((check) => (
                    <tr key={check.id}>
                      <td>{new Date(check.checked_at).toLocaleString()}</td>
                      <td>
                        <span className={`tag ${check.status === 'down' ? 'down' : check.status === 'slow' ? 'slow' : 'ok'}`}>
                          {check.status}
                        </span>
                      </td>
                      <td>{check.response_time_ms ?? '-'}</td>
                      <td>{check.status_code ?? '-'}</td>
                      <td>{check.error_message ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
