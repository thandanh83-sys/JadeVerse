import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from moc.agent.runtime_lifecycle import RuntimeLifecycle, RuntimeState
from moc.agent.process_supervisor import local_health_check


class RuntimeLifecycleTests(unittest.TestCase):
    def test_valid_start_degrade_recover_and_shutdown_path(self):
        lifecycle = RuntimeLifecycle()
        self.assertEqual(lifecycle.state, RuntimeState.STOPPED)
        lifecycle.transition(RuntimeState.STARTING, "startup_requested")
        lifecycle.transition(RuntimeState.READY, "dependencies_ready")
        lifecycle.transition(RuntimeState.DEGRADED, "retrieval_unavailable")
        lifecycle.transition(RuntimeState.READY, "retrieval_recovered")
        lifecycle.transition(RuntimeState.STOPPING, "shutdown_requested")
        lifecycle.transition(RuntimeState.STOPPED, "shutdown_complete")
        snapshot = lifecycle.snapshot()
        self.assertEqual(snapshot["state"], "STOPPED")
        self.assertEqual(snapshot["sequence"], 6)
        self.assertEqual(len(snapshot["events"]), 6)

    def test_invalid_transition_and_untrusted_reason_are_rejected(self):
        lifecycle = RuntimeLifecycle()
        with self.assertRaisesRegex(RuntimeError, "INVALID_TRANSITION"):
            lifecycle.transition(RuntimeState.READY, "skip_start")
        with self.assertRaisesRegex(ValueError, "INVALID_REASON_CODE"):
            lifecycle.transition(RuntimeState.STARTING, "leak /private/path")

    def test_public_health_is_minimal_and_does_not_expose_internal_events(self):
        lifecycle = RuntimeLifecycle()
        lifecycle.transition(RuntimeState.STARTING, "startup_requested")
        lifecycle.transition(RuntimeState.READY, "listener_bound")
        health = lifecycle.public_health()
        self.assertEqual(health, {
            "version": "moc.local-health.v1", "status": "ready", "state": "READY"
        })
        self.assertNotIn("events", health)
        self.assertNotIn("uptime_seconds", health)

    def test_event_history_is_bounded(self):
        lifecycle = RuntimeLifecycle()
        lifecycle.transition(RuntimeState.STARTING, "startup_requested")
        lifecycle.transition(RuntimeState.READY, "listener_bound")
        for index in range(40):
            lifecycle.transition(RuntimeState.DEGRADED, "dependency_down")
            lifecycle.transition(RuntimeState.READY, "dependency_restored")
        self.assertEqual(len(lifecycle.snapshot()["events"]), 64)


if __name__ == "__main__":
    unittest.main()

from moc.agent.process_supervisor import (
    build_local_agent_command,
    supervise_local_agent,
)


class FakeProcess:
    def __init__(self, exit_code=None):
        self.exit_code = exit_code
        self.terminated = False
        self.killed = False
        self.waited = False

    def poll(self):
        return self.exit_code

    def terminate(self):
        self.terminated = True
        self.exit_code = -15

    def kill(self):
        self.killed = True
        self.exit_code = -9

    def wait(self, timeout=None):
        self.waited = True
        return self.exit_code


class MocProcessSupervisorTests(unittest.TestCase):
    def test_build_command_is_loopback_and_does_not_recursively_supervise(self):
        command = build_local_agent_command(
            port=8765,
            allowed_origins=["https://example.test"],
            database="memory.sqlite3",
            data_root="data",
            repository_root=".",
        )
        self.assertIn("--host", command)
        self.assertEqual(command[command.index("--host") + 1], "127.0.0.1")
        self.assertIn("--db", command)
        self.assertIn("--allowed-origin", command)
        self.assertNotIn("--supervise", command)
        self.assertNotIn("https://", command[0])

    def test_normal_child_exit_returns_without_restart(self):
        child = FakeProcess(exit_code=0)
        starts = []
        code = supervise_local_agent(
            command=["python", "-m", "moc.agent"],
            port=8765,
            origin="https://example.test",
            popen_factory=lambda command: starts.append(command) or child,
            reporter=lambda _message: None,
        )
        self.assertEqual(code, 0)
        self.assertEqual(len(starts), 1)
        self.assertFalse(child.terminated)

    def test_unhealthy_children_restart_with_bounded_backoff(self):
        children = [FakeProcess(exit_code=1) for _ in range(3)]
        starts = []
        delays = []
        code = supervise_local_agent(
            command=["python", "-m", "moc.agent"],
            port=8765,
            origin="https://example.test",
            max_restarts=2,
            popen_factory=lambda command: starts.append(command) or children[len(starts) - 1],
            sleep=delays.append,
            reporter=lambda _message: None,
        )
        self.assertEqual(code, 1)
        self.assertEqual(len(starts), 3)
        self.assertEqual(delays, [1.0, 2.0])

    def test_keyboard_interrupt_terminates_healthy_child(self):
        child = FakeProcess()
        code = supervise_local_agent(
            command=["python", "-m", "moc.agent"],
            port=8765,
            origin="https://example.test",
            popen_factory=lambda _command: child,
            health_check=lambda _port, _origin, _timeout: True,
            sleep=lambda _delay: (_ for _ in ()).throw(KeyboardInterrupt()),
            reporter=lambda _message: None,
        )
        self.assertEqual(code, 130)
        self.assertTrue(child.terminated)
        self.assertTrue(child.waited)

    def test_health_loss_restarts_child(self):
        first = FakeProcess()
        second = FakeProcess(exit_code=0)
        children = [first, second]
        starts = []
        health = iter([True, False, False])
        clock = [0.0]

        def fake_sleep(delay):
            clock[0] += delay

        code = supervise_local_agent(
            command=["python", "-m", "moc.agent"],
            port=8765,
            origin="https://example.test",
            max_restarts=2,
            health_interval=1.0,
            failure_threshold=2,
            popen_factory=lambda command: starts.append(command) or children[len(starts) - 1],
            health_check=lambda _port, _origin, _timeout: next(health, False),
            sleep=fake_sleep,
            monotonic=lambda: clock[0],
            reporter=lambda _message: None,
        )
        self.assertEqual(code, 0)
        self.assertEqual(len(starts), 2)
        self.assertTrue(first.terminated)
        self.assertTrue(first.waited)

    def test_invalid_supervisor_configuration_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "INVALID_PORT"):
            supervise_local_agent(
                command=["python"],
                port=0,
                origin="https://example.test",
                popen_factory=lambda _command: FakeProcess(exit_code=0),
            )
        with self.assertRaisesRegex(ValueError, "INVALID_FAILURE_THRESHOLD"):
            supervise_local_agent(
                command=["python"],
                port=8765,
                origin="https://example.test",
                failure_threshold=0,
                popen_factory=lambda _command: FakeProcess(exit_code=0),
            )


class LocalHealthCheckTransportTests(unittest.TestCase):
    def test_accepts_only_the_expected_loopback_ready_schema(self):
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                body = json.dumps({
                    "version": "moc.local-health.v1",
                    "status": "ready",
                    "state": "READY",
                }).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *_args):
                return

        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            self.assertTrue(local_health_check(server.server_port, "http://127.0.0.1:8000"))
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)

    def test_readiness_probe_rejects_redirect_instead_of_following_it(self):
        redirected = []

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path == "/v1/health":
                    self.send_response(302)
                    self.send_header("Location", "/redirect-target")
                    self.end_headers()
                    return
                redirected.append(self.path)
                body = json.dumps({
                    "version": "moc.local-health.v1",
                    "status": "ready",
                    "state": "READY",
                }).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *_args):
                return

        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            self.assertFalse(local_health_check(server.server_port, "http://127.0.0.1:8000"))
            self.assertEqual(redirected, [])
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)
