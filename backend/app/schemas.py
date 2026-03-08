from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, HttpUrl


class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    email: EmailStr


class UserRead(BaseModel):
    id: int
    name: str
    email: EmailStr
    created_at: datetime

    class Config:
        from_attributes = True


class MonitorBase(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    url: HttpUrl
    frequency_seconds: int = Field(default=60, ge=10, le=86400)
    timeout_seconds: int = Field(default=10, ge=1, le=120)
    slow_threshold_ms: int = Field(default=1500, ge=1, le=120000)
    action_type: str = Field(default="log", pattern="^(log|webhook)$")
    action_target: str | None = None
    enabled: bool = True


class MonitorCreate(MonitorBase):
    user_id: int


class MonitorUpdate(MonitorBase):
    pass


class MonitorRead(MonitorBase):
    id: int
    user_id: int
    created_at: datetime
    updated_at: datetime
    last_checked_at: datetime | None = None
    consecutive_failures: int

    class Config:
        from_attributes = True


class CheckResultRead(BaseModel):
    id: int
    monitor_id: int
    checked_at: datetime
    status: str
    response_time_ms: float | None = None
    status_code: int | None = None
    error_message: str | None = None

    class Config:
        from_attributes = True


class MonitorSummary(BaseModel):
    monitor_id: int
    total_checks: int
    uptime_percentage: float
    average_response_time_ms: float | None = None
    last_status: str | None = None


class DashboardSummary(BaseModel):
    total_users: int
    total_monitors: int
    enabled_monitors: int
    down_monitors: int
    slow_monitors: int
