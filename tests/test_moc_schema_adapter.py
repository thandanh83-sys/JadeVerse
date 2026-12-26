import json
import tempfile
import unittest
from pathlib import Path

from moc.agent.local_agent import LocalStore


class RepositorySchemaAdapterTests(unittest.TestCase):
    def test_nested_content_primary_author_and_verification_mapping(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            poem_dir = root / "van" / "tac-pham" / "van-ban" / "thi-ca"
            poem_dir.mkdir(parents=True)
            (poem_dir / "nam-quoc-son-ha.json").write_text(json.dumps({
                "id": "nam-quoc-son-ha",
                "title": "Nam Quốc Sơn Hà",
                "author": "Nguyễn Trãi (tác phẩm được gán)",
                "verificationStatus": "source_transcribed_wikisource",
                "content": {"phien_am": ["Nam quốc sơn hà Nam đế cư", "Tiệt nhiên định phận tại thiên thư"]},
            }, ensure_ascii=False), encoding="utf-8")
            (poem_dir / "chinh-phu-ngam-khuc.json").write_text(json.dumps({
                "id": "chinh-phu-ngam-khuc",
                "title": "Chinh Phụ Ngâm",
                "author": "Đặng Trần Côn; bản dịch Nôm truyền thống...",
                "verificationStatus": "full_text_copied_412_lines_source_variant_noted",
                "content": ["Nhẽ trời đất thường khi gió bụi"],
            }, ensure_ascii=False), encoding="utf-8")
            (poem_dir / "song.json").write_text(json.dumps({
                "id": "song",
                "title": "Sóng",
                "author": "Xuân Quỳnh",
                "externalTextStatus": "catalog_reference_only_copyright_restricted",
                "contentReferenceStatus": "catalog_reference_only_copyright_restricted",
            }, ensure_ascii=False), encoding="utf-8")

            store = LocalStore(root / "moc.sqlite3")
            try:
                result = store.ingest_directory(root / "van")
                self.assertEqual(result["records_read"], 3)
                nam = store.db.execute(
                    "SELECT * FROM knowledge WHERE id LIKE '%#nam-quoc-son-ha'"
                ).fetchone()
                self.assertEqual(nam["author"], "Nguyễn Trãi (tác phẩm được gán)")
                self.assertIn("Nam quốc sơn hà", nam["body"])
                self.assertEqual(nam["status"], "verified")
                self.assertEqual(nam["completeness"], "complete")

                chinh = store.db.execute(
                    "SELECT * FROM knowledge WHERE id LIKE '%#chinh-phu-ngam-khuc'"
                ).fetchone()
                self.assertEqual(chinh["author"], "Đặng Trần Côn")
                self.assertEqual(chinh["status"], "verified")

                song = store.db.execute(
                    "SELECT * FROM knowledge WHERE id LIKE '%#song'"
                ).fetchone()
                self.assertEqual(song["completeness"], "unknown")
            finally:
                store.close()


if __name__ == "__main__":
    unittest.main()
