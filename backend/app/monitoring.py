import asyncio
import logging
from datetime import datetime, timedelta
from time import perf_counter

import httpx
from sqlalchemy import select

from .database import SessionLocal
from .models import CheckResult, Monitor

logger = logging.getLogger(__name__)
logging.basicConfig(level=logging.INFO)

POLL_INTERVAL_SECONDS = 2


async def trigger_action(monitor: Monitor, result: CheckResult) -> None:
    if result.status == "up":
        return

    payload = {
        "monitor_id": monitor.id,
        "monitor_name": monitor.name,
        "url": monitor.url,
        "status": result.status,
        "response_time_ms": result.response_time_ms,
        "status_code": result.status_code,
        "error_message": result.error_message,
        "checked_at": result.checked_at.isoformat(),
    }

    if monitor.action_type == "webhook" and monitor.action_target:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                await client.post(monitor.action_target, json=payload)
        except Exception as exc:  # noqa: BLE001
            logger.exception("Webhook action failed for monitor %s: %s", monitor.id, exc)
    else:
        logger.warning("Monitor alert: %s", payload)


async def run_single_check(monitor_id: int) -> None:
    db = SessionLocal()
    try:
        monitor = db.get(Monitor, monitor_id)
        if monitor is None or not monitor.enabled:
            return

        checked_at = datetime.utcnow()
        status = "down"
        response_time_ms = None
        status_code = None
        error_message = None

        try:
            async with httpx.AsyncClient(timeout=monitor.timeout_seconds, follow_redirects=True) as client:
                started = perf_counter()
                response = await client.get(monitor.url)
                await response.aread()
                elapsed_ms = round((perf_counter() - started) * 1000, 2)
                response_time_ms = elapsed_ms
                status_code = response.status_code

                if response.status_code >= 500:
                    status = "down"
                    error_message = f"HTTP {response.status_code}"
                elif elapsed_ms > monitor.slow_threshold_ms:
                    status = "slow"
                else:
                    status = "up"
        except Exception as exc:  # noqa: BLE001
            error_message = str(exc)
            status = "down"

        result = CheckResult(
            monitor_id=monitor.id,
            checked_at=checked_at,
            status=status,
            response_time_ms=response_time_ms,
            status_code=status_code,
            error_message=error_message,
        )
        monitor.last_checked_at = checked_at
        monitor.consecutive_failures = 0 if status != "down" else monitor.consecutive_failures + 1
        db.add(result)
        db.add(monitor)
        db.commit()
        db.refresh(result)

        await trigger_action(monitor, result)
    finally:
        db.close()


async def monitoring_loop(stop_event: asyncio.Event) -> None:
    while not stop_event.is_set():
        db = SessionLocal()
        try:
            now = datetime.utcnow()
            monitors = db.scalars(select(Monitor).where(Monitor.enabled.is_(True))).all()
            due_monitors = []
            for monitor in monitors:
                if monitor.last_checked_at is None:
                    due_monitors.append(monitor.id)
                    continue
                next_due = monitor.last_checked_at + timedelta(seconds=monitor.frequency_seconds)
                if next_due <= now:
                    due_monitors.append(monitor.id)
        finally:
            db.close()

        if due_monitors:
            await asyncio.gather(*(run_single_check(monitor_id) for monitor_id in due_monitors), return_exceptions=True)

        try:
            await asyncio.wait_for(stop_event.wait(), timeout=POLL_INTERVAL_SECONDS)
        except asyncio.TimeoutError:
            pass
