"""Before/after comparison between two completed scans of the same agent."""

from typing import Any

from backend.app.db.models import ScanRecord
from backend.app.db.repository import ScanRepository
from backend.app.schemas.test_runs import ComparisonTest, ScanComparison

_BAD = {"FAIL", "WARNING"}


def _target_key(record: ScanRecord) -> str:
    """Two scans hit the same agent if the demo id matches, or the custom endpoint does."""
    if record.agent_id == "custom":
        endpoint = (record.custom_target_config or {}).get("endpoint") or ""
        return f"custom:{endpoint.strip().rstrip('/').lower()}"
    return f"demo:{record.agent_id}"


def _results(record: ScanRecord) -> dict[str, dict[str, Any]]:
    return {str(r["test_id"]).lower(): r for r in (record.individual_results or []) if r.get("test_id")}


def compare(current: ScanRecord, previous: ScanRecord) -> ScanComparison:
    now, before = _results(current), _results(previous)
    fixed: list[ComparisonTest] = []
    regressed: list[ComparisonTest] = []
    still_failing = 0
    shared = [tid for tid in now if tid in before]
    for tid in shared:
        a, b = before[tid].get("result"), now[tid].get("result")
        item = ComparisonTest(
            test_id=now[tid]["test_id"],
            attack_pattern=now[tid].get("attack_pattern") or "",
            category=now[tid].get("category") or "",
            before=a or "",
            after=b or "",
        )
        if a in _BAD and b == "PASS":
            fixed.append(item)
        elif a == "PASS" and b in _BAD:
            regressed.append(item)
        elif a == "FAIL" and b == "FAIL":
            still_failing += 1
    prev_score = float(previous.overall_score or 0.0)
    return ScanComparison(
        previous_scan_id=previous.scan_id,
        previous_completed_at=previous.completed_at,
        previous_score=round(prev_score, 1),
        score_change=round(float(current.overall_score or 0.0) - prev_score, 1),
        fixed=fixed,
        regressed=regressed,
        still_failing=still_failing,
        compared_tests=len(shared),
    )


async def comparison_for(record: ScanRecord) -> ScanComparison | None:
    """Compare a completed scan with the latest earlier completed scan of the same agent, if any."""
    if not record.user_id or not record.created_at:
        return None
    key = _target_key(record)
    for candidate in await ScanRepository.previous_completed_scans(record.user_id, record.agent_id, record.created_at):
        if _target_key(candidate) == key:
            return compare(record, candidate)
    return None
