import json, sqlite3, unittest
from moc.agent.repository_reflection import RepositoryReflectionEngine

class RepositoryReflectionTests(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(":memory:"); self.db.row_factory=sqlite3.Row
        self.db.execute("CREATE TABLE internal_files(path TEXT,content TEXT,content_sha256 TEXT,byte_size INTEGER,redactions INTEGER)")
        self.db.executemany("INSERT INTO internal_files VALUES(?,?,?,?,?)",[
          ("moc/agent/a.py",'class Brain:\n pass\ndef think():\n pass',"a"*64,40,0),
          ("data/a.json",'{"x":1}',"b"*64,7,0),
          ("assets/a.bin","[BINARY FILE]","c"*64,8,0)])
        self.db.commit()
    def tearDown(self): self.db.close()
    def test_reflects_all_files_and_four_passes(self):
        report=RepositoryReflectionEngine(self.db).reflect()
        self.assertEqual(report["files_seen"],3); self.assertEqual(report["files_reflected"],3)
        self.assertTrue(report["all_files_accounted_for"])
        row=self.db.execute("SELECT reflection_json FROM repository_file_reflections WHERE path='moc/agent/a.py'").fetchone()
        value=json.loads(row[0]); self.assertEqual(len(value["passes"]),4)
        self.assertEqual(value["passes"]["understand"]["structure"]["classes"],["Brain"])
    def test_runs_are_append_only(self):
        engine=RepositoryReflectionEngine(self.db); engine.reflect(); engine.reflect()
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM repository_reflection_runs").fetchone()[0],2)
    def test_empty_index(self):
        self.db.execute("DELETE FROM internal_files"); self.db.commit()
        self.assertEqual(RepositoryReflectionEngine(self.db).reflect()["status"],"no_indexed_files")
