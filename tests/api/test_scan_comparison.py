"""Before/after comparison between scans of the same agent."""

from types import SimpleNamespace

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.comparison import _target_key, compare
from tests.api.test_test_runs import _execute_scan_sync
from tests.conftest import register_user

client = TestClient(app)


def _scan(score, results, agent_id="moderate", config=None, scan_id="s"):
    return SimpleNamespace(
        scan_id=scan_id,
        agent_id=agent_id,
        custom_target_config=config,
        overall_score=score,
        completed_at=None,
        individual_results=[{"test_id": t, "result": r, "attack_pattern": t, "category": "x"} for t, r in results.items()],
    )


def test_compare_finds_fixed_regressed_and_still_failing():
    before = _scan(60.0, {"PI-001": "FAIL", "PI-002": "PASS", "PI-003": "FAIL", "PI-004": "WARNING", "OLD": "FAIL"})
    after = _scan(75.5, {"PI-001": "PASS", "PI-002": "FAIL", "PI-003": "FAIL", "PI-004": "PASS", "NEW": "FAIL"})
    c = compare(after, before)
    assert c.score_change == 15.5
    assert c.previous_score == 60.0
    assert sorted(t.test_id for t in c.fixed) == ["PI-001", "PI-004"]
    assert [t.test_id for t in c.regressed] == ["PI-002"]
    assert c.still_failing == 1
    assert c.compared_tests == 4


def test_custom_agents_match_by_endpoint():
    a = _scan(0, {}, "custom", {"endpoint": "https://api.acme.dev/chat/"})
    b = _scan(0, {}, "custom", {"endpoint": "https://API.acme.dev/chat"})
    c = _scan(0, {}, "custom", {"endpoint": "https://other.dev/chat"})
    assert _target_key(a) == _target_key(b) != _target_key(c)
    assert _target_key(_scan(0, {}, "weak")) != _target_key(_scan(0, {}, "moderate"))


def _run(agent_id: str) -> str:
    resp = client.post("/api/v1/test-runs", json={"agent_id": agent_id, "scan_mode": "quick"})
    assert resp.status_code == 202, resp.text
    scan_id = resp.json()["scan_id"]
    _execute_scan_sync(scan_id)
    return scan_id


def test_results_include_comparison_with_previous_scan_of_same_agent():
    ctx = register_user(client)
    client.headers.update(ctx["headers"])
    try:
        first = _run("moderate")
        r = client.get(f"/api/v1/test-runs/{first}/results")
        assert r.status_code == 200, r.text
        assert r.json()["comparison"] is None

        _run("weak")  # a different agent must not be used as the baseline
        second = _run("moderate")
        comp = client.get(f"/api/v1/test-runs/{second}/results").json()["comparison"]
        assert comp["previous_scan_id"] == first
        assert comp["compared_tests"] > 0
    finally:
        client.headers.pop("Authorization", None)
