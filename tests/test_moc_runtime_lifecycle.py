import unittest

from moc.agent.runtime_lifecycle import RuntimeLifecycle, RuntimeState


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
