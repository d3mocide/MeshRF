"""POST /coverage: RF coverage (received signal strength) around a transmitter."""

import base64
from typing import Optional

import numpy as np
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator
from starlette.requests import Request

import itm
from core.coverage import MAX_RADIUS_M, calculate_coverage
from dependencies import limiter, tile_manager

router = APIRouter()


class CoverageRequest(BaseModel):
    lat: float
    lon: float
    tx_height_m: float = Field(10.0, gt=0)
    rx_height_m: float = Field(2.0, gt=0)
    frequency_mhz: float
    tx_power_dbm: float
    tx_gain_dbi: float = 0.0
    tx_loss_db: float = Field(0.0, ge=0)       # TX cable/connector loss
    rx_gain_dbi: float = 0.0
    rx_loss_db: float = Field(0.0, ge=0)       # RX cable/connector loss
    radius_m: float = Field(25000.0, gt=0, le=MAX_RADIUS_M)
    # ITM ground, climate and variability (defaults: average ground,
    # continental temperate, median 50/50/50).
    epsilon: Optional[float] = None
    sigma: Optional[float] = None
    climate: Optional[int] = None
    time_pct: Optional[float] = None
    loc_pct: Optional[float] = None
    sit_pct: Optional[float] = None

    @field_validator("lat")
    @classmethod
    def _lat(cls, v):
        if not -90 <= v <= 90:
            raise ValueError("Latitude must be between -90 and 90")
        return v

    @field_validator("lon")
    @classmethod
    def _lon(cls, v):
        if not -180 <= v <= 180:
            raise ValueError("Longitude must be between -180 and 180")
        return v

    def itm_params(self):
        names = ("epsilon", "sigma", "climate", "time_pct", "loc_pct", "sit_pct")
        return {n: getattr(self, n) for n in names if getattr(self, n) is not None}


@router.post("/coverage")
@limiter.limit("20/minute")
def coverage_endpoint(req: CoverageRequest, request: Request):
    """Received power (dBm) on a square grid around the TX.

    Response: width, height, bounds {west, south, east, north}, cell_m, and
    dbm_f32: base64 of little-endian float32, row-major, row 0 = north.
    NaN marks cells with no answer (outside the radius, no terrain data on
    the path, or a geometry ITM rejects). Path loss is NTIA ITM along rays
    sampled every 10 m; values are representative of the cell, and terrain
    can change them by several dB within one cell.
    """
    eirp_dbm = req.tx_power_dbm - req.tx_loss_db + req.tx_gain_dbi
    try:
        res = calculate_coverage(
            tile_manager, req.lat, req.lon, req.tx_height_m, req.rx_height_m, req.frequency_mhz,
            req.radius_m, eirp_dbm=eirp_dbm, rx_gain_dbi=req.rx_gain_dbi - req.rx_loss_db,
            itm_params=req.itm_params(),
        )
    except itm.ITMError as e:
        raise HTTPException(status_code=422, detail=str(e))
    dbm = res["dbm"]
    finite = dbm[np.isfinite(dbm)]
    return {
        "width": res["width"],
        "height": res["height"],
        "bounds": res["bounds"],
        "cell_m": res["cell_m"],
        "model": "itm",
        "eirp_dbm": eirp_dbm,
        "dbm_f32": base64.b64encode(dbm.astype("<f4").tobytes()).decode("ascii"),
        "stats": {
            "cells": int(finite.size),
            "min_dbm": float(finite.min()) if finite.size else None,
            "max_dbm": float(finite.max()) if finite.size else None,
        },
    }
