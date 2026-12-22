import math
from typing import Optional

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, field_validator

import itm
import rf_physics
from dependencies import tile_manager

router = APIRouter()

class LinkRequest(BaseModel):
    tx_lat: float
    tx_lon: float
    rx_lat: float
    rx_lon: float
    frequency_mhz: float
    tx_height: float
    rx_height: float
    model: str = "bullington" # bullington, fspl, hata, cost231, itm
    environment: str = "suburban"
    k_factor: float = 1.333
    clutter_height: float = 0.0
    # ITM only (defaults match the browser's WASM engine)
    epsilon: Optional[float] = None
    sigma: Optional[float] = None
    climate: Optional[int] = None
    time_pct: Optional[float] = None
    loc_pct: Optional[float] = None
    sit_pct: Optional[float] = None

    def itm_params(self):
        names = ("epsilon", "sigma", "climate", "time_pct", "loc_pct", "sit_pct")
        return {n: getattr(self, n) for n in names if getattr(self, n) is not None}

    @field_validator('tx_lat', 'rx_lat')
    @classmethod
    def validate_lat(cls, v):
        if not -90 <= v <= 90:
            raise ValueError('Latitude must be between -90 and 90')
        return v

    @field_validator('tx_lon', 'rx_lon')
    @classmethod
    def validate_lon(cls, v):
        if not -180 <= v <= 180:
            raise ValueError('Longitude must be between -180 and 180')
        return v

@router.post("/calculate-link")
def calculate_link_endpoint(req: LinkRequest):
    """
    Synchronous endpoint for real-time link analysis.
    Uses cached TileManager to fetch elevation profile.
    """
    # Calculate distance between points
    dist_m = rf_physics.haversine_distance(
        req.tx_lat, req.tx_lon,
        req.rx_lat, req.rx_lon
    )

    # Get elevation profile along path
    elevs = tile_manager.get_elevation_profile(
        req.tx_lat, req.tx_lon,
        req.rx_lat, req.rx_lon,
        samples=_profile_samples(dist_m)
    )

    if req.model in ("itm", "itm_wasm"):
        path_loss_db = _itm_loss(req, dist_m, elevs)
    else:
        path_loss_db = rf_physics.calculate_path_loss(
            dist_m, elevs, req.frequency_mhz, req.tx_height, req.rx_height,
            model=req.model, environment=req.environment,
            k_factor=req.k_factor, clutter_height=req.clutter_height,
        )

    # Analyze link with correct signature
    result = rf_physics.analyze_link(
        elevs,
        dist_m,
        req.frequency_mhz,
        req.tx_height,
        req.rx_height,
        k_factor=req.k_factor,
        clutter_height=req.clutter_height
    )

    result['path_loss_db'] = float(path_loss_db)
    result['model_used'] = req.model

    return _decimate_for_chart(result)


# Physics runs on a profile at the DEM's resolution; the chart gets at most
# CHART_POINTS points.
PROFILE_STEP_M = 10.0
MAX_PROFILE_POINTS = 20000   # 200 km at 10 m
CHART_POINTS = 512


def _profile_samples(dist_m):
    return int(min(max(math.ceil(dist_m / PROFILE_STEP_M) + 1, 100), MAX_PROFILE_POINTS))


def _itm_loss(req, dist_m, elevs):
    try:
        res = itm.p2p_loss(elevs, dist_m / (len(elevs) - 1), req.frequency_mhz,
                           req.tx_height, req.rx_height, **req.itm_params())
    except itm.ITMError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return res.loss_db


def _decimate_for_chart(result):
    """Shrink the profile arrays to <= CHART_POINTS, keeping the highest
    effective terrain in each bin so the worst obstruction stays visible."""
    terrain = np.asarray(result["terrain_profile"])
    n = terrain.size
    if n <= CHART_POINTS:
        return result
    edges = np.linspace(0, n, CHART_POINTS + 1).astype(int)
    idx = np.array([a + int(np.argmax(terrain[a:b])) for a, b in zip(edges[:-1], edges[1:])])
    idx[0], idx[-1] = 0, n - 1
    for key in ("profile", "los_profile", "fresnel_profile", "terrain_profile"):
        result[key] = np.asarray(result[key])[idx].tolist()
    result["profile_distances_km"] = (idx / (n - 1) * result["dist_km"]).tolist()
    return result
