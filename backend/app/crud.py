from collections.abc import Sequence
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models, schemas


def create_user(db: Session, payload: schemas.UserCreate) -> models.User:
    user = models.User(name=payload.name, email=str(payload.email))
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def list_users(db: Session) -> Sequence[models.User]:
    return db.scalars(select(models.User).order_by(models.User.created_at.desc())).all()


def create_monitor(db: Session, payload: schemas.MonitorCreate) -> models.Monitor:
    monitor = models.Monitor(
        user_id=payload.user_id,
        name=payload.name,
        url=str(payload.url),
        frequency_seconds=payload.frequency_seconds,
        timeout_seconds=payload.timeout_seconds,
        slow_threshold_ms=payload.slow_threshold_ms,
        action_type=payload.action_type,
        action_target=payload.action_target,
        enabled=payload.enabled,
    )
    db.add(monitor)
    db.commit()
    db.refresh(monitor)
    return monitor


def list_monitors(db: Session, user_id: int | None = None) -> Sequence[models.Monitor]:
    stmt = select(models.Monitor).order_by(models.Monitor.created_at.desc())
    if user_id is not None:
        stmt = stmt.where(models.Monitor.user_id == user_id)
    return db.scalars(stmt).all()


def get_monitor(db: Session, monitor_id: int) -> models.Monitor | None:
    return db.get(models.Monitor, monitor_id)


def update_monitor(db: Session, monitor: models.Monitor, payload: schemas.MonitorUpdate) -> models.Monitor:
    monitor.name = payload.name
    monitor.url = str(payload.url)
    monitor.frequency_seconds = payload.frequency_seconds
    monitor.timeout_seconds = payload.timeout_seconds
    monitor.slow_threshold_ms = payload.slow_threshold_ms
    monitor.action_type = payload.action_type
    monitor.action_target = payload.action_target
    monitor.enabled = payload.enabled
    db.add(monitor)
    db.commit()
    db.refresh(monitor)
    return monitor


def delete_monitor(db: Session, monitor: models.Monitor) -> None:
    db.delete(monitor)
    db.commit()


def list_checks(db: Session, monitor_id: int, limit: int = 100) -> Sequence[models.CheckResult]:
    stmt = (
        select(models.CheckResult)
        .where(models.CheckResult.monitor_id == monitor_id)
        .order_by(models.CheckResult.checked_at.desc())
        .limit(limit)
    )
    return db.scalars(stmt).all()


def get_monitor_summary(db: Session, monitor_id: int) -> schemas.MonitorSummary:
    checks = list_checks(db, monitor_id, limit=1000)
    total = len(checks)
    up_count = sum(1 for check in checks if check.status != "down")
    response_times = [check.response_time_ms for check in checks if check.response_time_ms is not None]
    avg_response = round(sum(response_times) / len(response_times), 2) if response_times else None
    last_status = checks[0].status if checks else None
    uptime = round((up_count / total) * 100, 2) if total else 0.0
    return schemas.MonitorSummary(
        monitor_id=monitor_id,
        total_checks=total,
        uptime_percentage=uptime,
        average_response_time_ms=avg_response,
        last_status=last_status,
    )


def get_dashboard_summary(db: Session) -> schemas.DashboardSummary:
    total_users = db.scalar(select(func.count(models.User.id))) or 0
    total_monitors = db.scalar(select(func.count(models.Monitor.id))) or 0
    enabled_monitors = db.scalar(select(func.count(models.Monitor.id)).where(models.Monitor.enabled.is_(True))) or 0

    latest_statuses = {}
    monitor_ids = db.scalars(select(models.Monitor.id)).all()
    for monitor_id in monitor_ids:
        latest = db.scalars(
            select(models.CheckResult.status)
            .where(models.CheckResult.monitor_id == monitor_id)
            .order_by(models.CheckResult.checked_at.desc())
            .limit(1)
        ).first()
        latest_statuses[monitor_id] = latest

    down_monitors = sum(1 for status in latest_statuses.values() if status == "down")
    slow_monitors = sum(1 for status in latest_statuses.values() if status == "slow")
    return schemas.DashboardSummary(
        total_users=total_users,
        total_monitors=total_monitors,
        enabled_monitors=enabled_monitors,
        down_monitors=down_monitors,
        slow_monitors=slow_monitors,
    )
