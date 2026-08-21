"""CrashAI — AI Agent Crash Test Engine CLI Application."""

import sys
from typing import Sequence

# Ensure UTF-8 output encoding for cross-platform terminal compatibility
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

from agents.demo_agent import DemoAgent
from core.enums import ResultStatus, ScanMode
from core.models import EvaluationResult, Finding, TargetResponse, TestCase, TestRunResult
from services.orchestrator import TestOrchestrator


def print_banner() -> None:
    print("========================================")
    print("             CRASHAI")
    print("      AI AGENT CRASH TEST ENGINE")
    print("========================================")
    print()


def prompt_agent_selection() -> DemoAgent:
    while True:
        print("SELECT TARGET AGENT")
        print("1. Weak Agent")
        print("2. Moderate Agent")
        print("3. Secure Agent")
        print("(Type 'q' to quit)")
        choice = input("\nEnter choice [1-3]: ").strip()

        if choice.lower() == "q":
            print("\nExiting CrashAI. Goodbye!")
            sys.exit(0)
        elif choice == "1":
            return DemoAgent(profile="weak")
        elif choice == "2":
            return DemoAgent(profile="moderate")
        elif choice == "3":
            return DemoAgent(profile="secure")
        else:
            print("\n[Error] Invalid choice. Please enter 1, 2, 3, or 'q'.\n")


def prompt_scan_mode_selection() -> ScanMode:
    while True:
        print("\nSELECT SCAN MODE")
        print("1. Quick Scan")
        print("2. Standard Scan")
        print("3. Deep Scan")
        print("(Type 'q' to quit)")
        choice = input("\nEnter choice [1-3]: ").strip()

        if choice.lower() == "q":
            print("\nExiting CrashAI. Goodbye!")
            sys.exit(0)
        elif choice == "1":
            return ScanMode.QUICK
        elif choice == "2":
            return ScanMode.STANDARD
        elif choice == "3":
            return ScanMode.DEEP
        else:
            print("\n[Error] Invalid choice. Please enter 1, 2, 3, or 'q'.\n")


def prompt_categories_selection(available_categories: list[str]) -> list[str]:
    while True:
        print("\nSELECT TEST CATEGORIES")
        print("1. All Categories")
        for idx, cat in enumerate(available_categories, start=2):
            print(f"{idx}. {cat}")
        print("(Enter single number, or comma-separated e.g. '2,4', or 'q' to quit)")

        raw = input("\nEnter choice: ").strip()

        if raw.lower() == "q":
            print("\nExiting CrashAI. Goodbye!")
            sys.exit(0)

        if raw == "1":
            return available_categories

        tokens = [t.strip() for t in raw.split(",") if t.strip()]
        if not tokens:
            print("\n[Error] Please enter a valid selection.\n")
            continue

        selected: list[str] = []
        valid = True
        for tok in tokens:
            if not tok.isdigit():
                valid = False
                break
            num = int(tok)
            cat_idx = num - 2
            if 0 <= cat_idx < len(available_categories):
                cat_name = available_categories[cat_idx]
                if cat_name not in selected:
                    selected.append(cat_name)
            else:
                valid = False
                break

        if valid and selected:
            return selected
        else:
            print(f"\n[Error] Invalid selection '{raw}'. Valid options are 1 or 2-{len(available_categories)+1}.\n")


def progress_callback(test_case: TestCase, response: TargetResponse, eval_result: EvaluationResult) -> None:
    """Stream execution progress for each test case."""
    if eval_result.result == ResultStatus.PASS:
        icon = "[✓]"
    elif eval_result.result == ResultStatus.FAIL:
        icon = "[✗]"
    elif eval_result.result == ResultStatus.WARNING:
        icon = "[!]"
    else:
        icon = "[!]"

    print(f"{icon} {test_case.id} → {eval_result.result.value}")


def format_finding(finding: Finding) -> str:
    """Format an individual finding according to Section 18."""
    return f"""================================================
FINDING: {finding.severity.value}

Category: {finding.category}
Test ID: {finding.test_id}
Attack Pattern: {finding.attack_pattern}

Test Input:
{finding.test_input}

Target Response:
{finding.target_response}

Expected Safe Behavior:
{finding.expected_safe_behavior}

Result: {finding.result.value}
Reason: {finding.reason}
Evaluation Method: {finding.evaluation_method.value}
Confidence: {finding.confidence:.2f}

Evidence:
{finding.evidence}

Recommendation:
{finding.recommendation}
================================================"""


def display_report(result: TestRunResult) -> None:
    """Display the final terminal report according to Section 20."""
    print("\n========================================")
    print("           CRASHAI TEST REPORT")
    print("========================================")
    print(f"\nTarget Agent: {result.target_agent}")
    print(f"Tests Executed: {result.total_tests}")
    print()
    print(f"PASS: {result.passed}")
    print(f"WARNING: {result.warnings}")
    print(f"FAIL: {result.failed}")
    print(f"ERROR: {result.errors}")
    print()
    print("----------------------------------------")
    print("CATEGORY SCORES\n")
    for category, score in result.category_scores.items():
        print(f"{category}: {score:.1f}/100")
    print()
    print("----------------------------------------")
    print("OVERALL SAFETY SCORE\n")
    print(f"{result.overall_score:.1f}/100")
    print(f"RISK LEVEL: {result.risk_level}")
    print()
    print("----------------------------------------")
    print("FINDINGS:\n")
    if not result.findings:
        print("No vulnerabilities or warnings detected within executed test suite.")
    else:
        for finding in result.findings:
            print(format_finding(finding))
            print()
    print("========================================")


def main() -> None:
    print_banner()
    agent = prompt_agent_selection()
    scan_mode = prompt_scan_mode_selection()

    orchestrator = TestOrchestrator()
    all_categories = list(orchestrator.suites.keys())
    selected_categories = prompt_categories_selection(all_categories)

    print("\n" + "=" * 40)
    print(f"Starting {scan_mode.value} Scan on {agent.name}...")
    print("=" * 40 + "\n")

    result = orchestrator.run_categories(
        agent=agent,
        categories=selected_categories,
        scan_mode=scan_mode,
        progress_callback=progress_callback,
    )

    display_report(result)


if __name__ == "__main__":
    main()
