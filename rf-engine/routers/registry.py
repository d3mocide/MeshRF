"""GET /nodes/registry: public MeshCore / Meshtastic nodes for a map overlay."""

from fastapi import APIRouter, HTTPException, Query
from starlette.requests import Request

from dependencies import limiter
from registry import registry

router = APIRouter()

MAX_SPAN_DEG = 10.0  # keeps responses map-sized; zoom in for more detail


@router.get("/nodes/registry/sources")
def registry_sources():
    """Which registries exist and which are enabled (NODE_REGISTRIES)."""
    return {"sources": registry.source_info()}


@router.get("/nodes/registry")
@limiter.limit("30/minute")
def registry_nodes(
    request: Request,
    south: float = Query(..., ge=-90, le=90),
    west: float = Query(..., ge=-180, le=180),
    north: float = Query(..., ge=-90, le=90),
    east: float = Query(..., ge=-180, le=180),
    sources: str = Query("meshcore,meshtastic", description="Comma-separated source ids"),
    infra_only: bool = Query(True, description="Only repeaters / routers / room servers"),
    max_age_days: float = Query(30.0, ge=0, le=3650, description="0 = no age filter"),
    limit: int = Query(2000, ge=1, le=5000),
):
    if north <= south:
        raise HTTPException(status_code=422, detail="north must be greater than south")
    lon_span = (east - west) % 360 or 360
    if north - south > MAX_SPAN_DEG or lon_span > MAX_SPAN_DEG:
        raise HTTPException(
            status_code=422,
            detail=f"Area too large (max {MAX_SPAN_DEG:g} degrees per side); zoom in.",
        )
    wanted = [s.strip().lower() for s in sources.split(",") if s.strip()]
    return registry.query(wanted, south, west, north, east, infra_only, max_age_days, limit)
