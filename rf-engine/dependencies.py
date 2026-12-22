from slowapi import Limiter
from slowapi.util import get_remote_address

from jobs import job_manager  # noqa: F401  (re-exported for routers)
from optimization_service import OptimizationService
from tile_manager import build_tile_manager

# In-memory rate limiting: rf-engine runs as a single uvicorn worker.
limiter = Limiter(key_func=get_remote_address)

tile_manager = build_tile_manager()
optimization_service = OptimizationService(tile_manager)
