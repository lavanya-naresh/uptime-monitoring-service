# Uptime Monitoring Service

A simple monorepo uptime monitoring service built with:

- **FastAPI** for the backend API and monitoring worker loop
- **React + Vite** for the frontend dashboard
- **Docker Compose** for local orchestration
- **SQLite** for persistence of users, monitors, and historical checks

## Features

- Create one or more users
- Add one or more URLs per user
- Configure monitor frequency, timeout, and slow response threshold
- Trigger actions when a target is **slow** or **down**
  - `log`: write alert payloads to backend logs
  - `webhook`: POST alert payloads to a webhook URL
- View historical uptime and response time data in the UI

## Monorepo Layout

```text
uptime-monitoring-service/
├── backend/
│   ├── app/
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── src/
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
└── README.md
```

## How it works

The backend starts a lightweight async monitoring loop on startup. Every few seconds it:

1. Loads enabled monitors from SQLite.
2. Determines which monitors are due based on `last_checked_at + frequency_seconds`.
3. Performs HTTP GET requests using `httpx`.
4. Reads the full response body so the measurement represents the full-page response.
5. Stores each result in `check_results`.
6. Triggers the configured action for `slow` or `down` results.

### Status rules

- **up**: request completed successfully within the slow threshold
- **slow**: request completed, but response time exceeded `slow_threshold_ms`
- **down**: request failed, timed out, or returned HTTP 5xx

## Run locally

From the project root:

```bash
docker compose up --build
```

Then open:

- Frontend: `http://localhost:5173`
- Backend API docs: `http://localhost:8000/docs`

## Example webhook payload

```json
{
  "monitor_id": 1,
  "monitor_name": "Main site",
  "url": "https://example.com",
  "status": "down",
  "response_time_ms": null,
  "status_code": null,
  "error_message": "timed out",
  "checked_at": "2026-03-08T11:22:33.000000"
}
```

## API overview

### Users

- `POST /users`
- `GET /users`

### Monitors

- `POST /monitors`
- `GET /monitors?user_id=<id>`
- `GET /monitors/{id}`
- `PUT /monitors/{id}`
- `DELETE /monitors/{id}`
- `GET /monitors/{id}/checks?limit=100`
- `GET /monitors/{id}/summary`

### Dashboard

- `GET /dashboard/summary`
- `GET /health`

## Good next improvements

- Add authentication and per-user login
- Move from SQLite to Postgres
- Add email/Slack/PagerDuty integrations
- Add cron expressions instead of simple interval seconds
- Add TLS, retries, SSL cert expiry checks, and distributed workers
- Add charts for uptime percentage over selectable date ranges
