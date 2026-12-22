"""Elevation tile cache: in-memory LRU in front of an on-disk store.

Replaces the former Redis cache. The disk layer survives restarts and is
shared between the API process and the scan worker processes (see jobs.py),
which is all Redis was providing. Tiles are small (16x16 samples, ~2 KB as
msgpack), so a flat file per tile is cheap.
"""

import logging
import os
import tempfile
import threading
import time
from collections import OrderedDict

import msgpack

logger = logging.getLogger(__name__)

DEFAULT_TTL_S = 30 * 24 * 60 * 60  # elevation data does not change; matches the old Redis TTL


class CacheLayer:
    def __init__(self, cache_dir=None, ttl=DEFAULT_TTL_S, max_memory_items=4096):
        self.ttl = ttl
        self.max_memory_items = max_memory_items
        self._memory = OrderedDict()
        self._lock = threading.Lock()
        self.cache_dir = self._prepare_dir(cache_dir)

    @staticmethod
    def _prepare_dir(cache_dir):
        if not cache_dir:
            return None
        try:
            os.makedirs(cache_dir, exist_ok=True)
            probe = tempfile.NamedTemporaryFile(dir=cache_dir, delete=True)
            probe.close()
            return cache_dir
        except OSError as e:
            logger.warning(f"Tile cache dir '{cache_dir}' is not writable ({e}); caching in memory only.")
            return None

    def _path(self, key):
        # Keys look like "tile:12:654:1463". Use directories, not ':' in
        # filenames, which Windows bind mounts cannot represent.
        parts = key.split(":")
        return os.path.join(self.cache_dir, *parts[:-1], f"{parts[-1]}.msgpack")

    def get_tile(self, key: str):
        with self._lock:
            data = self._memory.get(key)
            if data is not None:
                self._memory.move_to_end(key)
                return data

        if self.cache_dir is None:
            return None
        path = self._path(key)
        try:
            if time.time() - os.path.getmtime(path) > self.ttl:
                return None
            with open(path, "rb") as f:
                data = msgpack.unpackb(f.read())
        except FileNotFoundError:
            return None
        except (OSError, ValueError, msgpack.UnpackException) as e:
            logger.warning(f"Discarding unreadable cached tile {key}: {e}")
            return None

        self._remember(key, data)
        return data

    def cache_tile(self, key: str, data: dict):
        self._remember(key, data)
        if self.cache_dir is None:
            return
        path = self._path(key)
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            # Atomic write: readers in other processes never see a partial file.
            fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path), suffix=".tmp")
            with os.fdopen(fd, "wb") as f:
                f.write(msgpack.packb(data))
            os.replace(tmp, path)
        except OSError as e:
            logger.warning(f"Could not write cached tile {key}: {e}")

    def _remember(self, key, data):
        with self._lock:
            self._memory[key] = data
            self._memory.move_to_end(key)
            while len(self._memory) > self.max_memory_items:
                self._memory.popitem(last=False)
