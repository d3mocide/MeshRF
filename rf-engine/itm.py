"""NTIA Irregular Terrain Model (Longley-Rice), point-to-point mode.

Calls the reference C++ implementation (libmeshrf/vendor/itm, NTIA/ITS
https://github.com/NTIA/itm) through ctypes. It is the same source the
browser's WASM engine compiles, built as a shared library by
scripts/build-itm-native.sh.

Library lookup: $ITM_LIB, then /opt/meshrf/libitm.so (Docker image), then
rf-engine/native/libitm.so (local dev / CI).
"""

import ctypes
import os
import threading
from dataclasses import dataclass

import numpy as np

_DEFAULT_PATHS = (
    "/opt/meshrf/libitm.so",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "native", "libitm.so"),
)

# Defaults used across meshRF (match the WASM engine's LinkParameters).
N_0_DEFAULT = 301.0          # surface refractivity, N-units (continental average)
EPSILON_DEFAULT = 15.0       # relative permittivity, average ground
SIGMA_DEFAULT = 0.005        # conductivity, S/m, average ground
CLIMATE_DEFAULT = 5          # continental temperate
POLARIZATION_VERTICAL = 1    # LoRa antennas are almost always vertical
MDVAR_DEFAULT = 12           # broadcast mode, location variability eliminated

ERRORS = {
    1000: "TX antenna height is out of range (0.5-3000 m)",
    1001: "RX antenna height is out of range (0.5-3000 m)",
    1002: "invalid radio climate",
    1003: "time percentage is out of range",
    1004: "location percentage is out of range",
    1005: "situation percentage is out of range",
    1008: "surface refractivity is out of range",
    1009: "frequency is out of range (20-20000 MHz)",
    1010: "invalid polarization",
    1011: "ground permittivity (epsilon) is out of range",
    1012: "ground conductivity (sigma) is out of range",
    1013: "ground impedance is invalid",
    1014: "invalid mode of variability",
    1016: "effective earth radius is invalid",
    1017: "path distance is out of range",
    1018: "terrain irregularity (delta h) is out of range",
    1021: "surface refractivity is too small",
    1022: "surface refractivity is too large",
}


class ITMError(ValueError):
    """ITM rejected the inputs (NTIA error code in .code)."""

    def __init__(self, code):
        self.code = code
        super().__init__(f"ITM error {code}: {ERRORS.get(code, 'unknown error')}")


class ITMUnavailable(RuntimeError):
    pass


@dataclass
class ITMResult:
    loss_db: float     # basic transmission loss (includes free-space loss)
    warnings: int      # NTIA warning bit flags (0 = none)


_lib = None
_lib_lock = threading.Lock()


def _load():
    global _lib
    if _lib is not None:
        return _lib
    with _lib_lock:
        if _lib is not None:
            return _lib
        candidates = [os.environ["ITM_LIB"]] if os.environ.get("ITM_LIB") else list(_DEFAULT_PATHS)
        for path in candidates:
            if os.path.exists(path):
                lib = ctypes.CDLL(path)
                f = lib.ITM_P2P_TLS
                f.argtypes = [
                    ctypes.c_double, ctypes.c_double, ctypes.POINTER(ctypes.c_double),
                    ctypes.c_int, ctypes.c_double, ctypes.c_double, ctypes.c_int,
                    ctypes.c_double, ctypes.c_double, ctypes.c_int,
                    ctypes.c_double, ctypes.c_double, ctypes.c_double,
                    ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_long),
                ]
                f.restype = ctypes.c_int
                _lib = lib
                return _lib
        raise ITMUnavailable(
            f"ITM library not found (looked in {', '.join(candidates)}). "
            "Build it with scripts/build-itm-native.sh."
        )


def available():
    try:
        _load()
        return True
    except ITMUnavailable:
        return False


def make_pfl(elevations_m, step_m):
    """NTIA PFL array: [intervals, spacing_m, z_0 .. z_n] (n = points - 1)."""
    z = np.asarray(elevations_m, dtype=np.float64)
    if z.ndim != 1 or z.size < 2:
        raise ValueError("ITM needs a terrain profile of at least 2 points")
    if not np.all(np.isfinite(z)):
        raise ValueError("terrain profile contains missing elevations")
    pfl = np.empty(z.size + 2, dtype=np.float64)
    pfl[0] = z.size - 1
    pfl[1] = step_m
    pfl[2:] = z
    return pfl


def p2p_loss(elevations_m, step_m, freq_mhz, tx_h_m, rx_h_m,
             polarization=POLARIZATION_VERTICAL, epsilon=EPSILON_DEFAULT, sigma=SIGMA_DEFAULT,
             climate=CLIMATE_DEFAULT, n_0=N_0_DEFAULT, mdvar=MDVAR_DEFAULT,
             time_pct=50.0, loc_pct=50.0, sit_pct=50.0):
    """ITM point-to-point loss over a terrain profile from TX to RX.

    elevations_m: ground elevations (m), evenly spaced step_m apart, TX first.
    Returns ITMResult; raises ITMError if ITM rejects the inputs.
    """
    pfl = make_pfl(elevations_m, step_m)
    lib = _load()
    a_db = ctypes.c_double()
    warnings = ctypes.c_long()
    rc = lib.ITM_P2P_TLS(
        float(tx_h_m), float(rx_h_m), pfl.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
        int(climate), float(n_0), float(freq_mhz), int(polarization),
        float(epsilon), float(sigma), int(mdvar),
        float(time_pct), float(loc_pct), float(sit_pct),
        ctypes.byref(a_db), ctypes.byref(warnings),
    )
    if rc not in (0, 1):
        raise ITMError(rc)
    return ITMResult(loss_db=a_db.value, warnings=int(warnings.value))
