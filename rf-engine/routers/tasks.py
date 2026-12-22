import asyncio
import json
from typing import Optional

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from pydantic import BaseModel, field_validator
from sse_starlette.sse import EventSourceResponse
from starlette.requests import Request

import jobs
from dependencies import job_manager, limiter
from models import NodeConfig

router = APIRouter()

SCAN_TIMEOUT_S = 300


class ScanRequest(BaseModel):
    nodes: list[NodeConfig]
    radius: float = 5000.0
    optimize_n: Optional[int] = None
    frequency_mhz: float = 915.0
    rx_height: float = 2.0
    k_factor: float = 1.333
    clutter_height: float = 0.0

    @field_validator('radius')
    @classmethod
    def validate_radius(cls, v):
        if not 100 <= v <= 50000:
            raise ValueError('Radius must be between 100 and 50000 meters')
        return v


@router.post("/scan/start")
@limiter.limit("5/minute")
def start_scan_endpoint(req: ScanRequest, request: Request):
    """Start an asynchronous batch viewshed scan in the engine's job pool."""
    if not req.nodes:
        return {"status": "error", "message": "No nodes provided"}

    params = {
        "nodes": [n.model_dump() for n in req.nodes],
        "options": {
            "radius": req.radius,
            "optimize_n": req.optimize_n,
            "frequency_mhz": req.frequency_mhz,
            "rx_height": req.rx_height,
            "k_factor": req.k_factor,
            "clutter_height": req.clutter_height,
        },
    }
    try:
        job_id = job_manager.submit(jobs.run_batch_viewshed, params)
    except jobs.QueueFull as e:
        return JSONResponse(status_code=429, content={"status": "error", "message": f"Engine busy: {e}. Try again shortly."})

    return {"status": "started", "task_id": job_id}


@router.get("/task_status/{task_id}")
async def task_status_endpoint(task_id: str):
    """SSE stream of job progress: progress* then complete | error."""
    async def event_generator():
        deadline = asyncio.get_running_loop().time() + SCAN_TIMEOUT_S
        while asyncio.get_running_loop().time() < deadline:
            job = job_manager.status(task_id)
            if job is None:
                # Unknown, expired, or lost in an engine restart. (Celery
                # reported unknown ids as PENDING forever.)
                yield json.dumps({"event": "error", "data": "Unknown or expired task. Please run the scan again."})
                return
            state = job["state"]
            if state == jobs.SUCCESS:
                yield json.dumps({"event": "complete", "data": job["result"]})
                return
            if state == jobs.FAILURE:
                yield json.dumps({"event": "error", "data": job["info"]})
                return
            progress = job["info"] if state == jobs.PROGRESS and job["info"] else {"progress": 0}
            yield json.dumps({"event": "progress", "data": progress})
            await asyncio.sleep(0.5)
        yield json.dumps({"event": "error", "data": f"Task timed out after {SCAN_TIMEOUT_S // 60} minutes"})

    return EventSourceResponse(event_generator())
