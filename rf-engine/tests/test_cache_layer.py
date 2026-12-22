import os
import sys
import time

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from cache_layer import CacheLayer

TILE = {"elevation": [float(i) for i in range(256)]}


def test_memory_only_round_trip():
    c = CacheLayer(cache_dir=None)
    assert c.get_tile("tile:12:1:2") is None
    c.cache_tile("tile:12:1:2", TILE)
    assert c.get_tile("tile:12:1:2") == TILE


def test_disk_cache_is_shared_between_instances(tmp_path):
    # Two instances stand in for the API process and a scan worker process.
    CacheLayer(cache_dir=str(tmp_path)).cache_tile("tile:12:654:1463", TILE)
    assert CacheLayer(cache_dir=str(tmp_path)).get_tile("tile:12:654:1463") == TILE
    # No ':' in filenames (Windows bind mounts cannot represent it).
    assert (tmp_path / "tile" / "12" / "654" / "1463.msgpack").exists()


def test_expired_disk_entries_are_ignored(tmp_path):
    CacheLayer(cache_dir=str(tmp_path)).cache_tile("tile:12:1:1", TILE)
    path = tmp_path / "tile" / "12" / "1" / "1.msgpack"
    old = time.time() - 10
    os.utime(path, (old, old))
    assert CacheLayer(cache_dir=str(tmp_path), ttl=5).get_tile("tile:12:1:1") is None


def test_corrupt_file_is_a_miss_not_a_crash(tmp_path):
    path = tmp_path / "tile" / "12" / "1" / "1.msgpack"
    path.parent.mkdir(parents=True)
    path.write_bytes(b"\xc1not msgpack")
    assert CacheLayer(cache_dir=str(tmp_path)).get_tile("tile:12:1:1") is None


def test_unwritable_dir_falls_back_to_memory(tmp_path):
    blocker = tmp_path / "file"
    blocker.write_text("x")
    c = CacheLayer(cache_dir=str(blocker / "sub"))  # parent is a file: cannot create
    assert c.cache_dir is None
    c.cache_tile("tile:12:1:1", TILE)
    assert c.get_tile("tile:12:1:1") == TILE


def test_memory_lru_is_bounded():
    c = CacheLayer(cache_dir=None, max_memory_items=2)
    for i in range(3):
        c.cache_tile(f"tile:12:{i}:0", TILE)
    assert c.get_tile("tile:12:0:0") is None
    assert c.get_tile("tile:12:2:0") == TILE
