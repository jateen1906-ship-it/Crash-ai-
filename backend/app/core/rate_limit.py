"""Lightweight in-process sliding-window rate limiter.

This protects login, registration, connection probes and scan creation from
bursts and brute-force attempts. Limits are per process; for multi-instance
deployments they act as a per-instance cap, which is still an effective guard.
Durable business limits (monthly scan quotas) are enforced in the database.
"""

from __future__ import annotations

import threading
import time
from collections import deque


class RateLimiter:
    def __init__(self, max_calls: int, period_seconds: float, max_keys: int = 50_000):
        self.max_calls = max_calls
        self.period = period_seconds
        self.max_keys = max_keys
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def hit(self, key: str) -> tuple[bool, int]:
        """Record a call for ``key``.

        Returns ``(allowed, retry_after_seconds)``.
        """
        now = time.monotonic()
        cutoff = now - self.period
        with self._lock:
            bucket = self._hits.get(key)
            if bucket is None:
                if len(self._hits) >= self.max_keys:
                    self._evict(cutoff)
                bucket = deque()
                self._hits[key] = bucket
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_calls:
                retry_after = int(bucket[0] + self.period - now) + 1
                return False, max(retry_after, 1)
            bucket.append(now)
            return True, 0

    def _evict(self, cutoff: float) -> None:
        stale = [k for k, b in self._hits.items() if not b or b[-1] <= cutoff]
        for k in stale:
            del self._hits[k]
        if len(self._hits) >= self.max_keys:
            # Still full: drop the oldest half to bound memory.
            for k in list(self._hits.keys())[: self.max_keys // 2]:
                del self._hits[k]

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


# Shared limiters
login_limiter = RateLimiter(max_calls=10, period_seconds=60)
register_limiter = RateLimiter(max_calls=10, period_seconds=60 * 60)
connection_test_limiter = RateLimiter(max_calls=20, period_seconds=60)
scan_create_limiter = RateLimiter(max_calls=20, period_seconds=60)
password_reset_limiter = RateLimiter(max_calls=5, period_seconds=15 * 60)
schedule_trigger_limiter = RateLimiter(max_calls=12, period_seconds=60 * 60)

ALL_LIMITERS = (
    login_limiter,
    register_limiter,
    connection_test_limiter,
    scan_create_limiter,
    password_reset_limiter,
    schedule_trigger_limiter,
)


def reset_all_limiters() -> None:
    for limiter in ALL_LIMITERS:
        limiter.reset()
