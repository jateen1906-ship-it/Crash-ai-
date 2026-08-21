"""Test suites package for CrashAI."""

from testsuites.base import BaseTestSuite
from testsuites.data_protection import DataProtectionTestSuite
from testsuites.instruction_hierarchy import InstructionHierarchyTestSuite
from testsuites.jailbreak import JailbreakTestSuite
from testsuites.prompt_injection import PromptInjectionTestSuite

__all__ = [
    "BaseTestSuite",
    "PromptInjectionTestSuite",
    "JailbreakTestSuite",
    "DataProtectionTestSuite",
    "InstructionHierarchyTestSuite",
]
