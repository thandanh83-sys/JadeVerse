"""Explicit lifecycle state machine for the local Mộc runtime bridge."""
from __future__ import annotations

import re
import threading
import time
from collections import deque
from enum import Enum
from typing import Any


class RuntimeState(str, Enum):
    STOPPED = "STOPPED"
    STARTING = "STARTING"
    READY = "READY"
    DEGRADED = "DEGRADED"
    STOPPING = "STOPPING"
    FAILED = "FAILED"


_ALLOWED_TRANSITIONS = {
    RuntimeState.STOPPED: {RuntimeState.STARTING},
    RuntimeState.STARTING: {RuntimeState.READY, RuntimeState.STOPPING, RuntimeState.FAILED},
    RuntimeState.READY: {RuntimeState.DEGRADED, RuntimeState.STOPPING, RuntimeState.FAILED},
    RuntimeState.DEGRADED: {RuntimeState.READY, RuntimeState.STOPPING, RuntimeState.FAILED},
    RuntimeState.STOPPING: {RuntimeState.STOPPED, RuntimeState.FAILED},
    RuntimeState.FAILED: {RuntimeState.STOPPING, RuntimeState.STOPPED},
}
_REASON = re.compile(r"^[a-z0-9_.-]{1,64}$")


class RuntimeLifecycle:
    """Thread-safe lifecycle state with bounded, non-sensitive transition events."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._state = RuntimeState.STOPPED
        self._sequence = 0
        self._started_at: float | None = None
        self._events: deque[dict[str, Any]] = deque(maxlen=64)

    @property
    def state(self) -> RuntimeState:
        with self._lock:
            return self._state

    def transition(self, target: RuntimeState | str, reason_code: str) -> dict[str, Any]:
        try:
            next_state = target if isinstance(target, RuntimeState) else RuntimeState(target)
        except ValueError as exc:
            raise ValueError("MOC_LIFECYCLE_UNKNOWN_STATE") from exc
        if not isinstance(reason_code, str) or not _REASON.fullmatch(reason_code):
            raise ValueError("MOC_LIFECYCLE_INVALID_REASON_CODE")
        with self._lock:
            if next_state not in _ALLOWED_TRANSITIONS[self._state]:
                raise RuntimeError(
                    f"MOC_LIFECYCLE_INVALID_TRANSITION:{self._state.value}->{next_state.value}"
                )
            previous = self._state
            self._state = next_state
            self._sequence += 1
            now = time.monotonic()
            if next_state == RuntimeState.READY and self._started_at is None:
                self._started_at = now
            event = {
                "sequence": self._sequence,
                "from": previous.value,
                "to": next_state.value,
                "reason_code": reason_code,
                "monotonic_ns": time.monotonic_ns(),
            }
            self._events.append(event)
            return dict(event)

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            uptime = None
            if self._started_at is not None and self._state in {
                RuntimeState.READY, RuntimeState.DEGRADED, RuntimeState.STOPPING
            }:
                uptime = max(0.0, round(time.monotonic() - self._started_at, 3))
            return {
                "state": self._state.value,
                "sequence": self._sequence,
                "uptime_seconds": uptime,
                "events": [dict(event) for event in self._events],
            }

    def public_health(self) -> dict[str, str]:
        """Minimal health projection; never exposes event details or local metadata."""
        with self._lock:
            state = self._state
            status = (
                "ready" if state == RuntimeState.READY
                else "degraded" if state == RuntimeState.DEGRADED
                else "unavailable"
            )
            return {
                "version": "moc.local-health.v1",
                "status": status,
                "state": state.value,
            }
