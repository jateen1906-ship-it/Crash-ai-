"""Test suite information routes."""

from fastapi import APIRouter
from backend.app.dependencies import TEST_SUITE_METADATA
from backend.app.schemas.test_runs import TestSuiteResponse

router = APIRouter(prefix="/test-suites", tags=["Test Suites"])


@router.get("", response_model=list[TestSuiteResponse], summary="List Test Suites")
def list_test_suites() -> list[TestSuiteResponse]:
    """Retrieve all available test suites and their vulnerability coverage descriptions."""
    return [
        TestSuiteResponse(
            id=suite["id"],
            name=suite["name"],
            description=suite["description"],
        )
        for suite in TEST_SUITE_METADATA
    ]
