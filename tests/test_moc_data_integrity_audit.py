import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

from moc.agent.local_agent import _record_body
from tools.audit_moc_data_integrity import audit_database


class MocDataIntegrityAuditTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        (self.root / "data" / "works").mkdir(parents=True)
        self.source = {
            "id": "work-a",
            "title": "Bài thơ A",
            "author": "Nguyễn Trãi",
            "content": ["Dòng một", "Dòng hai"],
        }
        (self.root / "data" / "works" / "work-a.json").write_text(
            json.dumps(self.source, ensure_ascii=False), encoding="utf-8"
        )
        self.db_path = self.root / "audit.sqlite3"
        db = sqlite3.connect(self.db_path)
        db.execute("""
            CREATE TABLE knowledge(
                id TEXT PRIMARY KEY,
                title TEXT,
                author TEXT,
                body TEXT,
                raw_json TEXT,
                record_kind TEXT
            )
        """)
        raw = {
            **self.source,
            "_moc_source_path": "works/work-a.json",
            "_moc_source_id": "work-a",
            "_moc_repo_path": "data/works/work-a.json",
        }
        db.execute(
            "INSERT INTO knowledge VALUES(?,?,?,?,?,?)",
            (
                "works/work-a.json#work-a",
                self.source["title"],
                self.source["author"],
                _record_body(self.source),
                json.dumps(raw, ensure_ascii=False),
                "poem",
            ),
        )
        db.commit()
        db.close()

    def tearDown(self):
        self.temp.cleanup()

    def test_valid_record_matches_id_path_metadata_and_source_body(self):
        report = audit_database(self.db_path, self.root)
        self.assertTrue(report["ok"], report["errors"])
        self.assertEqual(report["records_checked"], 1)
        self.assertEqual(report["body_records_checked"], 1)
        self.assertEqual(report["error_count"], 0)


    def test_source_lookup_normalizes_path_qualified_source_ids(self):
        from tools.audit_moc_data_integrity import find_source_record
        document = [{
            "id": "work-a",
            "title": "Bài thơ A",
        }]
        found = find_source_record(
            document, "van/tac-pham/van-ban/work-a.json#work-a"
        )
        self.assertIsNotNone(found)
        self.assertEqual(found["title"], "Bài thơ A")



    def test_selected_poem_source_lookup_replays_collection_enrichment(self):
        from tools.audit_moc_data_integrity import find_source_record
        document = {
            "id": "collection-a",
            "title": "Tập thơ A",
            "selectedPoems": [{
                "id": "poem-a",
                "title": "Bài thơ A",
                "text": ["Dòng một"],
            }],
        }
        found = find_source_record(
            document,
            "poem-a",
            "poem",
            "van/tac-pham/van-ban/thi-ca/collection-a.json",
        )
        self.assertIsNotNone(found)
        self.assertEqual(
            found["collectionId"],
            "van/tac-pham/van-ban/thi-ca/collection-a.json#collection-a",
        )
        self.assertEqual(found["collectionTitle"], "Tập thơ A")

    def test_static_javascript_record_source_is_parsed(self):
        from tools.audit_moc_data_integrity import load_source
        source = self.root / "data" / "works" / "genre.js"
        source.write_text(
            'const record = {"id":"genre-a","title":"Thể loại A"};\nexport default record;\n',
            encoding="utf-8",
        )
        parsed = load_source(source)
        self.assertEqual(parsed["id"], "genre-a")
        self.assertEqual(parsed["title"], "Thể loại A")


    def test_generated_record_ids_resolve_list_and_legacy_dictionary_sources(self):
        from tools.audit_moc_data_integrity import find_source_record

        quotes = [
            {"text": "Câu chưa có ID", "author": "Tác giả"},
            {"id": "stable-2", "text": "Câu có ID"},
        ]
        self.assertEqual(
            find_source_record(quotes, "record-1")["text"],
            "Câu chưa có ID",
        )
        self.assertIsNone(find_source_record(quotes, "record-2"))

        dictionary = {
            "dienTich": [{"term": "A", "definition": "B"}],
            "thanhNgu": [{"term": "C", "definition": "D"}],
        }
        self.assertEqual(
            find_source_record(dictionary, "record-1"),
            dictionary,
        )

    def test_generated_record_ids_replay_selected_poem_enrichment(self):
        from tools.audit_moc_data_integrity import find_source_record

        collection = {
            "id": "collection-a",
            "title": "Tập thơ A",
            "selectedPoems": [
                {"text": ["Dòng một"]},
            ],
        }
        found = find_source_record(
            collection,
            "record-2",
            "poem",
            "works/collection-a.json",
        )
        self.assertIsNotNone(found)
        self.assertEqual(
            found["collectionId"],
            "works/collection-a.json#collection-a",
        )
        self.assertEqual(found["collectionTitle"], "Tập thơ A")

    def test_body_mismatch_is_reported(self):
        db = sqlite3.connect(self.db_path)
        db.execute(
            "UPDATE knowledge SET body=? WHERE id=?",
            ("Nội dung không khớp nguồn", "works/work-a.json#work-a"),
        )
        db.commit()
        db.close()
        report = audit_database(self.db_path, self.root)
        self.assertFalse(report["ok"])
        self.assertIn("body_mismatch", {item["code"] for item in report["errors"]})


    def test_source_inventory_reports_records_missing_from_store_without_mutation(self):
        from tools.audit_moc_data_integrity import audit_source_inventory

        extra = {
            "id": "work-b",
            "title": "Bài thơ B",
            "author": "Tác giả B",
            "content": ["Dòng một"],
        }
        (self.root / "data" / "works" / "work-b.json").write_text(
            json.dumps(extra, ensure_ascii=False), encoding="utf-8"
        )
        before = sqlite3.connect(self.db_path).execute(
            "SELECT COUNT(*) FROM knowledge"
        ).fetchone()[0]

        report = audit_source_inventory(self.db_path, self.root)

        after = sqlite3.connect(self.db_path).execute(
            "SELECT COUNT(*) FROM knowledge"
        ).fetchone()[0]
        self.assertFalse(report["ok"])
        self.assertEqual(report["expected_source_records"], 2)
        self.assertEqual(report["missing_from_store_count"], 1)
        self.assertEqual(report["missing_from_store"][0]["source_id"], "work-b")
        self.assertEqual(before, after)
        self.assertTrue(report["read_only"])

    def test_source_inventory_replays_selected_poem_collection_records_without_extra_ids(self):
        from tools.audit_moc_data_integrity import audit_source_inventory

        relative = "works/collection-a.json"
        collection = {
            "id": "collection-a",
            "title": "Tập thơ A",
            "selectedPoems": [{
                "id": "poem-a",
                "title": "Bài thơ A",
                "text": ["Dòng một"],
            }],
        }
        (self.root / "data" / relative).write_text(
            json.dumps(collection, ensure_ascii=False), encoding="utf-8"
        )

        db = sqlite3.connect(self.db_path)
        for source_id, title, kind in (
            ("collection-a", "Tập thơ A", "poetry_collection"),
            ("poem-a", "Bài thơ A", "poem"),
        ):
            raw = {
                "id": source_id,
                "_moc_source_path": relative,
                "_moc_source_id": source_id,
                "_moc_repo_path": f"data/{relative}",
            }
            db.execute(
                "INSERT INTO knowledge VALUES(?,?,?,?,?,?)",
                (
                    f"{relative}#{source_id}", title, "", "", "",
                    json.dumps(raw, ensure_ascii=False), kind,
                ),
            )
        db.commit()
        db.close()

        report = audit_source_inventory(self.db_path, self.root)

        self.assertTrue(report["ok"], report)
        self.assertEqual(report["expected_source_records"], 3)
        self.assertEqual(report["missing_from_store_count"], 0)


    def test_source_inventory_reports_stale_store_identity(self):
        from tools.audit_moc_data_integrity import audit_source_inventory

        (self.root / "data" / "works" / "work-a.json").unlink()
        report = audit_source_inventory(self.db_path, self.root)

        self.assertFalse(report["ok"])
        self.assertEqual(report["stale_in_store_count"], 1)
        self.assertEqual(report["stale_in_store"][0]["source_id"], "work-a")

    def test_source_inventory_excludes_internal_manifests(self):
        from tools.audit_moc_data_integrity import audit_source_inventory

        manifests = self.root / "data" / "manifests"
        manifests.mkdir(parents=True)
        (manifests / "index.json").write_text(
            json.dumps({"id": "internal-index"}), encoding="utf-8"
        )
        report = audit_source_inventory(self.db_path, self.root)

        self.assertTrue(report["ok"], report)
        self.assertEqual(report["expected_source_records"], 1)
        self.assertEqual(report["files_skipped_internal"], 1)

    def test_source_inventory_reports_unreadable_source_instead_of_silently_skipping(self):
        from tools.audit_moc_data_integrity import audit_source_inventory

        (self.root / "data" / "works" / "broken.json").write_text(
            "{not valid json", encoding="utf-8"
        )
        report = audit_source_inventory(self.db_path, self.root)

        self.assertFalse(report["ok"])
        self.assertEqual(report["parse_error_count"], 1)
        self.assertEqual(report["parse_errors"][0]["path"], "works/broken.json")


if __name__ == "__main__":
    unittest.main()
