import os
import sys
from unittest.mock import MagicMock

import pytest

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from elevation_client import ElevationClient


def _client_returning(elevations):
    """ElevationClient whose HTTP session serves `elevations` in 100-point batches."""
    client = ElevationClient(max_workers=1)
    batches = iter([elevations[i:i + 100] for i in range(0, len(elevations), 100)])

    def fake_get(url, params, timeout):
        resp = MagicMock(status_code=200)
        resp.json.return_value = {"status": "OK", "results": [{"elevation": e} for e in next(batches)]}
        return resp

    client.session.get = fake_get
    return client


def test_complete_tile_is_unchanged():
    elevs = [float(i) for i in range(256)]
    client = _client_returning(elevs)
    assert client.fetch_tile(0, 0, 1)["elevation"] == elevs
    client.shutdown()


def test_null_samples_take_nearest_valid_value():
    # Regression: OpenTopoData returns "elevation": null for NODATA; this used
    # to pass None through and crash on min() in the success log line.
    elevs = [100.0] * 256
    elevs[17] = None   # interior void
    elevs[0] = None    # corner
    client = _client_returning(elevs)
    out = client.fetch_tile(0, 0, 1)["elevation"]
    assert len(out) == 256
    assert None not in out
    assert out[17] == 100.0 and out[0] == 100.0
    client.shutdown()


def test_fill_uses_nearest_not_global_value():
    # Left half 10 m, right half 500 m, one null on each side of the divide.
    elevs = [10.0 if (i % 16) < 8 else 500.0 for i in range(256)]
    elevs[16 * 5 + 2] = None   # deep in the 10 m half
    elevs[16 * 5 + 13] = None  # deep in the 500 m half
    client = _client_returning(elevs)
    out = client.fetch_tile(0, 0, 1)["elevation"]
    assert out[16 * 5 + 2] == 10.0
    assert out[16 * 5 + 13] == 500.0
    client.shutdown()


def test_all_null_tile_falls_back_to_sea_level():
    client = _client_returning([None] * 256)
    assert client.fetch_tile(0, 0, 1)["elevation"] == pytest.approx([0.0] * 256)
    client.shutdown()
