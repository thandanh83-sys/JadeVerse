"""Supervise the optional loopback Mộc HTTP bridge with bounded restarts."""
from __future__ import annotations

import json
import subprocess
import sys
import time
from typing import Any, Callable, Sequence
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


class _NoRedirectHandler(HTTPRedirectHandler):
    """Keep a loopback readiness probe from following a redirect off-host."""

    def redirect_request(self, request, response, code, message, headers, new_url):
        return None


_HEALTH_OPENER = build_opener(ProxyHandler({}), _NoRedirectHandler())


def local_health_check(port: int, origin: str, timeout: float = 2.0) -> bool:
    """Return true only for the expected READY response from the loopback bridge."""
    request = Request(
        f"http://127.0.0.1:{int(port)}/v1/health",
        headers={"Origin": origin, "Accept": "application/json"},
        method="GET",
    )
    try:
        with _HEALTH_OPENER.open(request, timeout=timeout) as response:
            if response.status != 200:
                return False
            payload = json.loads(response.read(4096).decode("utf-8"))
    except (OSError, ValueError, UnicodeError):
        return False
    return (
        isinstance(payload, dict)
        and payload.get("version") == "moc.local-health.v1"
        and payload.get("status") == "ready"
        and payload.get("state") == "READY"
    )


def build_local_agent_command(
    *,
    port: int,
    allowed_origins: Sequence[str],
    database: str | None = None,
    data_root: str = "data",
    repository_root: str = ".",
) -> list[str]:
    """Build an argument-vector command; no shell or recursive supervisor flag."""
    command = [
        sys.executable, "-m", "moc.agent",
        "--serve", "--host", "127.0.0.1", "--port", str(int(port)),
        "--data-root", str(data_root),
        "--repository-root", str(repository_root),
    ]
    if database:
        command.extend(["--db", str(database)])
    for origin in allowed_origins:
        command.extend(["--allowed-origin", str(origin)])
    return command


def _stop_child(child: Any, timeout: float = 5.0) -> None:
    """Terminate a child and escalate to kill if it does not stop promptly."""
    if child is None:
        return
    try:
        if child.poll() is not None:
            return
        child.terminate()
        try:
            child.wait(timeout=timeout)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait(timeout=timeout)
    except (OSError, ProcessLookupError):
        return


def supervise_local_agent(
    *,
    command: Sequence[str],
    port: int,
    origin: str,
    max_restarts: int = 5,
    startup_timeout: float = 120.0,
    health_interval: float = 3.0,
    failure_threshold: int = 3,
    restart_base_delay: float = 1.0,
    restart_max_delay: float = 30.0,
    popen_factory: Callable[..., Any] = subprocess.Popen,
    health_check: Callable[[int, str, float], bool] = local_health_check,
    sleep: Callable[[float], None] = time.sleep,
    monotonic: Callable[[], float] = time.monotonic,
    reporter: Callable[[str], None] | None = None,
) -> int:
    """Run the bridge and restart it after process exit or sustained health loss.

    max_restarts=0 means unlimited retries. A healthy child remains in the
    foreground until it exits or the supervisor receives Ctrl+C.
    """
    if not isinstance(command, (list, tuple)) or not command or any(
        not isinstance(part, str) or not part for part in command
    ):
        raise ValueError("MOC_SUPERVISOR_INVALID_COMMAND")
    if not isinstance(port, int) or isinstance(port, bool) or not 1 <= port <= 65535:
        raise ValueError("MOC_SUPERVISOR_INVALID_PORT")
    if not isinstance(origin, str) or not origin.strip():
        raise ValueError("MOC_SUPERVISOR_ORIGIN_REQUIRED")
    if not isinstance(max_restarts, int) or isinstance(max_restarts, bool) or max_restarts < 0:
        raise ValueError("MOC_SUPERVISOR_INVALID_RESTART_LIMIT")
    if startup_timeout <= 0 or health_interval <= 0 or restart_base_delay < 0 or restart_max_delay < 0:
        raise ValueError("MOC_SUPERVISOR_INVALID_TIMING")
    if not isinstance(failure_threshold, int) or isinstance(failure_threshold, bool) or failure_threshold < 1:
        raise ValueError("MOC_SUPERVISOR_INVALID_FAILURE_THRESHOLD")

    report = reporter or (lambda message: print(message, file=sys.stderr, flush=True))
    restarts = 0

    while True:
        child = None
        try:
            child = popen_factory(list(command))
            report("[MOC SUPERVISOR] Local bridge process started.")
            started_at = monotonic()
            next_probe = started_at
            ready = False
            consecutive_failures = 0
            restart_reason = ""

            while True:
                exit_code = child.poll()
                if exit_code is not None:
                    if exit_code == 0:
                        report("[MOC SUPERVISOR] Local bridge stopped normally.")
                        return 0
                    restart_reason = "child_process_exited"
                    break

                now = monotonic()
                if now >= next_probe:
                    try:
                        healthy = bool(health_check(port, origin, min(2.0, health_interval)))
                    except Exception:
                        healthy = False
                    if healthy:
                        consecutive_failures = 0
                        if not ready:
                            ready = True
                            report("[MOC SUPERVISOR] Local bridge health is READY.")
                    elif ready:
                        consecutive_failures += 1
                        if consecutive_failures >= failure_threshold:
                            restart_reason = "health_check_failed"
                            break
                    elif now - started_at >= startup_timeout:
                        restart_reason = "startup_timeout"
                        break
                    next_probe = now + health_interval

                if not ready and monotonic() - started_at >= startup_timeout:
                    restart_reason = "startup_timeout"
                    break
                sleep(min(0.25, health_interval))

        except KeyboardInterrupt:
            _stop_child(child)
            report("[MOC SUPERVISOR] Shutdown requested; child process stopped.")
            return 130
        except OSError:
            restart_reason = "child_process_start_failed"

        _stop_child(child)
        if max_restarts and restarts >= max_restarts:
            report(
                "[MOC SUPERVISOR] Restart budget exhausted; "
                f"last reason: {restart_reason or 'unknown'}."
            )
            return 1

        restarts += 1
        delay = min(restart_max_delay, restart_base_delay * (2 ** (restarts - 1)))
        report(
            f"[MOC SUPERVISOR] Restart {restarts}"
            f"{' (unlimited policy)' if max_restarts == 0 else f'/{max_restarts}'} "
            f"after {restart_reason or 'unknown'}; backoff {delay:.1f}s."
        )
        try:
            sleep(delay)
        except KeyboardInterrupt:
            report("[MOC SUPERVISOR] Shutdown requested before restart.")
            return 130
