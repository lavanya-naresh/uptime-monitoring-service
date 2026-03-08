import asyncio
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import crud, models, schemas
from .database import Base, engine, get_db
from .monitoring import monitoring_loop

Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(app: FastAPI):
    stop_event = asyncio.Event()
    task = asyncio.create_task(monitoring_loop(stop_event))
    app.state.stop_event = stop_event
    app.state.monitor_task = task
    try:
        yield
    finally:
        stop_event.set()
        await task


app = FastAPI(title="Uptime Monitoring Service", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def healthcheck():
    return {"status": "ok"}


@app.post("/users", response_model=schemas.UserRead, status_code=201)
def create_user(payload: schemas.UserCreate, db: Session = Depends(get_db)):
    try:
        return crud.create_user(db, payload)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail="User with this email already exists") from exc


@app.get("/users", response_model=list[schemas.UserRead])
def list_users(db: Session = Depends(get_db)):
    return crud.list_users(db)


@app.post("/monitors", response_model=schemas.MonitorRead, status_code=201)
def create_monitor(payload: schemas.MonitorCreate, db: Session = Depends(get_db)):
    user = db.get(models.User, payload.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return crud.create_monitor(db, payload)


@app.get("/monitors", response_model=list[schemas.MonitorRead])
def list_monitors(user_id: int | None = Query(default=None), db: Session = Depends(get_db)):
    return crud.list_monitors(db, user_id=user_id)


@app.get("/monitors/{monitor_id}", response_model=schemas.MonitorRead)
def get_monitor(monitor_id: int, db: Session = Depends(get_db)):
    monitor = crud.get_monitor(db, monitor_id)
    if not monitor:
        raise HTTPException(status_code=404, detail="Monitor not found")
    return monitor


@app.put("/monitors/{monitor_id}", response_model=schemas.MonitorRead)
def update_monitor(monitor_id: int, payload: schemas.MonitorUpdate, db: Session = Depends(get_db)):
    monitor = crud.get_monitor(db, monitor_id)
    if not monitor:
        raise HTTPException(status_code=404, detail="Monitor not found")
    return crud.update_monitor(db, monitor, payload)


@app.delete("/monitors/{monitor_id}", status_code=204)
def delete_monitor(monitor_id: int, db: Session = Depends(get_db)):
    monitor = crud.get_monitor(db, monitor_id)
    if not monitor:
        raise HTTPException(status_code=404, detail="Monitor not found")
    crud.delete_monitor(db, monitor)


@app.get("/monitors/{monitor_id}/checks", response_model=list[schemas.CheckResultRead])
def list_checks(monitor_id: int, limit: int = Query(default=100, ge=1, le=1000), db: Session = Depends(get_db)):
    monitor = crud.get_monitor(db, monitor_id)
    if not monitor:
        raise HTTPException(status_code=404, detail="Monitor not found")
    return crud.list_checks(db, monitor_id=monitor_id, limit=limit)


@app.get("/monitors/{monitor_id}/summary", response_model=schemas.MonitorSummary)
def monitor_summary(monitor_id: int, db: Session = Depends(get_db)):
    monitor = crud.get_monitor(db, monitor_id)
    if not monitor:
        raise HTTPException(status_code=404, detail="Monitor not found")
    return crud.get_monitor_summary(db, monitor_id)


@app.get("/dashboard/summary", response_model=schemas.DashboardSummary)
def dashboard_summary(db: Session = Depends(get_db)):
    return crud.get_dashboard_summary(db)
