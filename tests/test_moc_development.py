import sqlite3
import unittest

from moc.agent.development import DevelopmentLedger, MILESTONES


class DevelopmentLedgerTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.execute("CREATE TABLE knowledge(id TEXT PRIMARY KEY, body TEXT)")
        self.db.execute("INSERT INTO knowledge(id,body) VALUES('poem-1','original')")
        self.db.commit()
        self.ledger = DevelopmentLedger(self.db)

    def tearDown(self):
        self.db.close()

    def review(self, milestone_id, decision="approve"):
        return self.ledger.review_milestone(
            milestone_id, decision, reviewer="mentor",
            note="Đã kiểm tra tiêu chí và kết quả kiểm thử.",
            evidence_refs=["tests/test_moc_development.py"],
        )

    def test_bootstrap_is_idempotent_and_has_a_valid_hash_chain(self):
        first = self.ledger.report()
        second = DevelopmentLedger(self.db).report()
        self.assertEqual(first["integrity"]["event_count"], second["integrity"]["event_count"])
        self.assertEqual(first["integrity"]["status"], "valid")
        self.assertEqual(first["total_milestones"], len(MILESTONES))
        self.assertEqual(first["approved_milestones"], 0)

    def test_no_automatic_stage_promotion_from_feedback_or_turns(self):
        report = self.ledger.report()
        self.assertEqual(report["development_stage"], "foundation")
        self.assertTrue(report["governance"]["human_review_required"])
        self.assertFalse(report["governance"]["automatic_stage_promotion"])

    def test_reviewer_note_and_evidence_are_required(self):
        with self.assertRaisesRegex(ValueError, "MOC_GROWTH_EVIDENCE_REQUIRED"):
            self.ledger.review_milestone(
                "identity_charter", "approve", reviewer="mentor",
                note="Đã xem xét đầy đủ tiêu chí.", evidence_refs=[],
            )
        with self.assertRaisesRegex(ValueError, "MOC_GROWTH_REVIEW_NOTE_REQUIRED"):
            self.ledger.review_milestone(
                "identity_charter", "approve", reviewer="mentor",
                note="ok", evidence_refs=["tests/test_moc_development.py"],
            )

    def test_agent_cannot_self_approve(self):
        with self.assertRaisesRegex(ValueError, "MOC_GROWTH_SELF_APPROVAL_DENIED"):
            self.ledger.review_milestone(
                "identity_charter", "approve", reviewer="Mộc",
                note="Đã tự kiểm tra tiêu chí.", evidence_refs=["abcdef1234567"],
            )

    def test_unauthorized_automation_aliases_are_rejected_after_unicode_normalization(self):
        for reviewer in ("Mộc", "moc", "MOC-Agent", "system-bootstrap", "assistant"):
            with self.subTest(reviewer=reviewer):
                with self.assertRaisesRegex(ValueError, "MOC_GROWTH_SELF_APPROVAL_DENIED"):
                    self.ledger.review_milestone(
                        "identity_charter", "approve", reviewer=reviewer,
                        note="Đã kiểm tra tiêu chí và kết quả kiểm thử.",
                        evidence_refs=["tests/test_moc_development.py"],
                    )

    def test_unknown_milestone_and_invalid_decision_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "MOC_GROWTH_UNKNOWN_MILESTONE"):
            self.review("invented")
        with self.assertRaisesRegex(ValueError, "MOC_GROWTH_INVALID_DECISION"):
            self.ledger.review_milestone(
                "identity_charter", "self-approve", reviewer="mentor",
                note="Đã xem xét đầy đủ tiêu chí.", evidence_refs=["abcdef1234567"],
            )

    def test_two_approved_milestones_move_to_guided_practice(self):
        self.review("identity_charter")
        report = self.review("episodic_memory")
        self.assertEqual(report["approved_milestones"], 2)
        self.assertEqual(report["development_stage"], "guided_practice")
        self.assertEqual(report["integrity"]["status"], "valid")

    def test_rejection_is_recorded_but_does_not_count_as_approved(self):
        report = self.review("identity_charter", "reject")
        self.assertEqual(report["milestones"][0]["status"], "rejected")
        self.assertEqual(report["approved_milestones"], 0)

    def test_all_six_approved_milestones_reach_validated_software_stage(self):
        report = self.ledger.report()
        for item in report["milestones"]:
            report = self.review(item["id"])
        self.assertEqual(report["approved_milestones"], 6)
        self.assertEqual(report["development_stage"], "validated_milestones")

    def test_event_and_profile_tables_are_append_only(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("DELETE FROM moc_development_events")
        with self.assertRaises(sqlite3.IntegrityError):
            self.db.execute("UPDATE moc_development_profile SET profile_json='{}'")
        self.db.rollback()

    def test_missing_append_only_triggers_blocks_new_reviews(self):
        self.db.execute("DROP TRIGGER moc_development_events_no_update")
        self.db.commit()
        report = self.ledger.report()
        self.assertEqual(report["integrity"]["status"], "tampered")
        self.assertFalse(report["integrity"]["append_only_triggers_present"])
        with self.assertRaisesRegex(ValueError, "MOC_GROWTH_LEDGER_TAMPERED"):
            self.review("identity_charter")

    def test_hash_chain_detects_manual_database_tampering(self):
        self.db.execute("DROP TRIGGER moc_development_events_no_update")
        self.db.execute(
            "UPDATE moc_development_events SET status='approved' WHERE milestone_id='identity_charter'"
        )
        self.db.commit()
        self.assertEqual(self.ledger.report()["integrity"]["status"], "tampered")
        with self.assertRaisesRegex(ValueError, "MOC_GROWTH_LEDGER_TAMPERED"):
            self.review("episodic_memory")

    def test_development_tables_do_not_modify_store_knowledge(self):
        before = self.db.execute("SELECT id,body FROM knowledge").fetchall()
        self.review("identity_charter")
        after = self.db.execute("SELECT id,body FROM knowledge").fetchall()
        self.assertEqual([tuple(x) for x in before], [tuple(x) for x in after])

    def test_learning_plan_requires_human_review_and_rollback(self):
        plan = self.ledger.learning_plan()
        self.assertIn("human_reviews_test_results_and_evidence", plan["required_cycle"])
        self.assertIn("modify_runtime_code", plan["prohibited_automatic_actions"])
        self.assertEqual(plan["ledger_integrity"], "valid")


if __name__ == "__main__":
    unittest.main()
