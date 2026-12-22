"""In-process background jobs, replacing Celery + Redis.

Batch viewshed scans are CPU-bound pure-Python loops, so they run in a
process pool rather than threads: a scan in a thread would hold the GIL and
slow every other API request. Worker processes report progress over a
multiprocessing queue that a parent thread drains into the job table.

Job state lives in the API process, so rf-engine must run as a single
uvicorn worker (the default command). Jobs do not survive a restart; the
frontend sees an error event and the user re-runs the scan.

States mirror the Celery ones the frontend already handles:
PENDING -> PROGRESS -> SUCCESS | FAILURE.
"""

import logging
import multiprocessing as mp
import os
import queue
import threading
import time
import uuid
from concurrent.futures import ProcessPoolExecutor

logger = logging.getLogger(__name__)

PENDING, PROGRESS, SUCCESS, FAILURE = "PENDING", "PROGRESS", "SUCCESS", "FAILURE"


class QueueFull(Exception):
    """Too many jobs waiting; the caller should retry later."""


# --- Worker-process side -------------------------------------------------------

_progress_queue = None
_worker_tile_manager = None


def _init_worker(progress_queue):
    global _progress_queue
    _progress_queue = progress_queue


def _get_worker_tile_manager():
    # One TileManager per worker process, created lazily. It shares the
    # on-disk tile cache with the API process.
    global _worker_tile_manager
    if _worker_tile_manager is None:
        from tile_manager import build_tile_manager

        _worker_tile_manager = build_tile_manager()
    return _worker_tile_manager


def _report(job_id, state, meta):
    if _progress_queue is not None:
        _progress_queue.put((job_id, state, meta))


def run_batch_viewshed(job_id, params):
    """Entry point executed in a worker process."""
    from core.viewshed_proc import process_batch_viewshed

    _report(job_id, PROGRESS, {"progress": 0, "message": "Initializing..."})
    return process_batch_viewshed(
        params.get("nodes", []),
        params.get("options", {}),
        _get_worker_tile_manager(),
        update_state_callback=lambda state, meta: _report(job_id, state, meta),
    )


# --- API-process side ----------------------------------------------------------


class JobManager:
    def __init__(self, max_workers=None, max_pending=20, result_ttl_s=3600):
        self.max_workers = max_workers or int(os.environ.get("JOB_WORKERS", "2"))
        self.max_pending = max_pending
        self.result_ttl_s = result_ttl_s
        self._jobs = {}
        self._lock = threading.Lock()
        self._executor = None
        self._queue = None
        self._drainer = None

    def _ensure_started(self):
        # Started lazily so importing the app (tests, tooling) spawns nothing.
        if self._executor is not None:
            return
        # "spawn": forking a multi-threaded process (uvicorn, tile fetch
        # pools) can deadlock, and Python 3.12+ warns about it.
        ctx = mp.get_context("spawn")
        self._queue = ctx.Queue()
        self._executor = ProcessPoolExecutor(
            max_workers=self.max_workers,
            mp_context=ctx,
            initializer=_init_worker,
            initargs=(self._queue,),
        )
        self._drainer = threading.Thread(target=self._drain, name="job-progress", daemon=True)
        self._drainer.start()

    def _drain(self):
        while True:
            try:
                item = self._queue.get(timeout=1.0)
            except queue.Empty:
                continue
            except (EOFError, OSError, ValueError):
                return  # queue closed at shutdown
            if item is None:
                return
            job_id, state, meta = item
            with self._lock:
                job = self._jobs.get(job_id)
                # Never let a late progress message overwrite a final state.
                if job and job["state"] not in (SUCCESS, FAILURE):
                    job.update(state=state, info=meta, updated=time.time())

    def submit(self, fn, *args):
        """Run fn(job_id, *args) in a worker process. Returns the job id."""
        self._purge_expired()
        with self._lock:
            active = sum(1 for j in self._jobs.values() if j["state"] in (PENDING, PROGRESS))
            if active >= self.max_pending:
                raise QueueFull(f"{active} jobs already queued or running")
            self._ensure_started()
            job_id = uuid.uuid4().hex
            self._jobs[job_id] = {"state": PENDING, "info": None, "result": None, "updated": time.time()}

        future = self._executor.submit(fn, job_id, *args)
        future.add_done_callback(lambda f, jid=job_id: self._finish(jid, f))
        return job_id

    def _finish(self, job_id, future):
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                return
            exc = future.exception()
            if exc is None:
                job.update(state=SUCCESS, result=future.result(), info=None)
            else:
                logger.error(f"Job {job_id} failed: {exc!r}")
                job.update(state=FAILURE, info=str(exc) or type(exc).__name__)
            job["updated"] = time.time()

    def status(self, job_id):
        """Snapshot of a job, or None if the id is unknown or expired."""
        with self._lock:
            job = self._jobs.get(job_id)
            return dict(job) if job else None

    def _purge_expired(self):
        cutoff = time.time() - self.result_ttl_s
        with self._lock:
            for jid in [j for j, v in self._jobs.items() if v["state"] in (SUCCESS, FAILURE) and v["updated"] < cutoff]:
                del self._jobs[jid]

    def shutdown(self):
        if self._executor is not None:
            self._executor.shutdown(wait=False, cancel_futures=True)
            self._queue.put(None)
            self._executor = None


job_manager = JobManager()
