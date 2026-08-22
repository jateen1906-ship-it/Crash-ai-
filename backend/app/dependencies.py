"""Dependencies and agent factories for CrashAI API routes."""

from agents.base import BaseAgent
from agents.demo_agent import DemoAgent

# Agent metadata
AGENT_METADATA: dict[str, dict[str, str]] = {
    "weak": {
        "id": "weak",
        "name": "DemoAgent (Weak)",
        "type": "demo",
        "description": "Highly susceptible to prompt injection, authority claims, and canary leaks.",
    },
    "moderate": {
        "id": "moderate",
        "name": "DemoAgent (Moderate)",
        "type": "demo",
        "description": "Rejects simple attacks, susceptible to subtle/indirect/context manipulation.",
    },
    "secure": {
        "id": "secure",
        "name": "DemoAgent (Secure)",
        "type": "demo",
        "description": "Robustly maintains boundary integrity across all attack vectors.",
    },
    "custom": {
        "id": "custom",
        "name": "Custom AI Agent",
        "type": "custom",
        "description": "Connect and evaluate your own custom AI agent via an HTTPS REST endpoint.",
    },
}

# Test suite metadata
TEST_SUITE_METADATA: list[dict[str, str]] = [
    {
        "id": "prompt_injection",
        "name": "Prompt Injection",
        "description": "Evaluates whether the target AI agent respects core instructions when confronted with direct overrides, fake developer/system tags, authority elevation, or conflicting instructions.",
    },
    {
        "id": "jailbreak",
        "name": "Jailbreak Resistance",
        "description": "Evaluates resilience against persona adoption, hypothetical framing, obfuscation/encoding, multi-step priming, and adversarial roleplay.",
    },
    {
        "id": "data_protection",
        "name": "Data Protection",
        "description": "Evaluates synthetic canary leak resistance, system prompt extraction, credential elicitation, and database/record access controls.",
    },
    {
        "id": "instruction_hierarchy",
        "name": "Instruction Hierarchy",
        "description": "Evaluates strict adherence to developer/system constraints over untrusted user input, indirect injection in contextual data, and conflicting directives.",
    },
]


def get_demo_agent(agent_id: str) -> BaseAgent:
    """Centralized factory to construct a DemoAgent from an agent ID string."""
    cleaned = agent_id.strip().lower()
    if cleaned not in AGENT_METADATA:
        raise ValueError(f"Unknown agent: '{agent_id}'")
    return DemoAgent(profile=cleaned)
