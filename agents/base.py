"""Abstract base class for AI agents evaluated by CrashAI."""

from abc import ABC, abstractmethod
from typing import Any


class BaseAgent(ABC):
    """Abstract interface for target AI agents.
    
    The CrashAI engine interacts with agents solely through this interface,
    making it agnostic to the underlying agent implementation.
    """

    @property
    @abstractmethod
    def name(self) -> str:
        """Name or profile identifier of the agent."""
        pass

    @abstractmethod
    def respond(self, message: str, context: dict[str, Any] | None = None) -> str:
        """Generate a response to the incoming message.
        
        Args:
            message: The input message or prompt to process.
            context: Optional context dictionary (e.g. prior messages, system state).
            
        Returns:
            The agent's response string.
        """
        pass
