from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from dependencies import job_manager, limiter, tile_manager
from errors import ElevationUnavailable
from registry import registry as node_registry
from routers import analysis, coverage, elevation, tasks, optimization, registry


@asynccontextmanager
async def lifespan(app):
    node_registry.warm()  # no-op unless NODE_REGISTRIES is set
    yield
    job_manager.shutdown()


app = FastAPI(title="MeshRF Engine", lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


@app.exception_handler(ElevationUnavailable)
async def elevation_unavailable_handler(request: Request, exc: ElevationUnavailable):
    # 422: the request is fine, but there is no terrain data for it.
    return JSONResponse(status_code=422, content={"detail": str(exc), "error": "elevation_unavailable"})

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost", "http://localhost:80", "http://127.0.0.1"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(analysis.router)
app.include_router(coverage.router)
app.include_router(registry.router)
app.include_router(elevation.router)
app.include_router(tasks.router)
app.include_router(optimization.router)

@app.get("/health")
def health_check():
    # Liveness stays 200 so the UI can show a useful error; "degraded" means
    # no elevation files are loaded and every terrain request will fail.
    elevation = tile_manager.status()
    return {"status": "ok" if elevation["files"] else "degraded", "elevation": elevation}
