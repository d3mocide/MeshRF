"""JobManager runs real spawn-based worker processes. The job functions are
module-level so the child processes can import them by name."""
import json
import os
import sys
import time

import pytest

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import jobs
from jobs import JobManager


def fake_scan(job_id, params):
    jobs._report(job_id, jobs.PROGRESS, {"progress": 50, "message": "halfway"})
    time.sleep(0.3)
    return {"status": "completed", "results": [{"name": n["name"]} for n in params["nodes"]]}


def failing_scan(job_id, params):
    raise RuntimeError("terrain fetch failed")


def wait_for(manager, job_id, states, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        job = manager.status(job_id)
        if job["state"] in states:
            return job
        time.sleep(0.05)
    raise AssertionError(f"job stayed {manager.status(job_id)['state']}")


@pytest.fixture
def manager():
    m = JobManager(max_workers=1, max_pending=2)
    yield m
    m.shutdown()


def test_success_reports_progress_then_result(manager):
    jid = manager.submit(fake_scan, {"nodes": [{"name": "A"}]})
    assert wait_for(manager, jid, {jobs.PROGRESS, jobs.SUCCESS})["state"] in (jobs.PROGRESS, jobs.SUCCESS)
    job = wait_for(manager, jid, {jobs.SUCCESS})
    assert job["result"]["results"] == [{"name": "A"}]


def test_failure_is_reported_with_message(manager):
    jid = manager.submit(failing_scan, {})
    job = wait_for(manager, jid, {jobs.FAILURE})
    assert "terrain fetch failed" in job["info"]


def test_unknown_job_is_none(manager):
    assert manager.status("nope") is None


def test_queue_limit(manager):
    manager.submit(fake_scan, {"nodes": []})
    manager.submit(fake_scan, {"nodes": []})
    with pytest.raises(jobs.QueueFull):
        manager.submit(fake_scan, {"nodes": []})


def test_finished_jobs_expire(manager):
    manager.result_ttl_s = 0
    jid = manager.submit(fake_scan, {"nodes": []})
    wait_for(manager, jid, {jobs.SUCCESS})
    manager._purge_expired()
    assert manager.status(jid) is None


def test_scan_endpoint_streams_progress_then_complete(monkeypatch):
    from fastapi.testclient import TestClient
    import routers.tasks as tasks_router
    import server

    m = JobManager(max_workers=1)
    monkeypatch.setattr(tasks_router, "job_manager", m)
    monkeypatch.setattr(tasks_router.jobs, "run_batch_viewshed", fake_scan)
    try:
        with TestClient(server.app) as client:
            r = client.post("/scan/start", json={"nodes": [{"id": "1", "lat": 45.5, "lon": -122.6, "name": "A"}]})
            body = r.json()
            assert body["status"] == "started"
            events = []
            with client.stream("GET", f"/task_status/{body['task_id']}") as s:
                for line in s.iter_lines():
                    if line.startswith("data:"):
                        events.append(json.loads(line[5:]))
            assert events[0]["event"] == "progress"
            assert events[-1] == {"event": "complete", "data": {"status": "completed", "results": [{"name": "A"}]}}

            with client.stream("GET", "/task_status/does-not-exist") as s:
                data = [json.loads(l[5:]) for l in s.iter_lines() if l.startswith("data:")]
            assert data[-1]["event"] == "error"
    finally:
        m.shutdown()
