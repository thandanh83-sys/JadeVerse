import json
import tempfile
import unittest
from pathlib import Path

from tools.build_claude_skills_bundle import build_bundle


class ClaudeSkillsBundleTests(unittest.TestCase):
    def test_exports_indexed_skill_and_agent_guidance_only(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "third_party" / "claude-skills"
            skill = source / "engineering" / "sample-skill"
            agent = source / "engineering" / "agents" / "sample-agent.md"
            skill.mkdir(parents=True)
            agent.parent.mkdir(parents=True)
            (skill / "SKILL.md").write_text("# Sample skill\n", encoding="utf-8")
            (skill / "tool.py").write_text("raise RuntimeError('must not execute')\n", encoding="utf-8")
            agent.write_text("# Sample agent\n", encoding="utf-8")
            (source / "LICENSE").write_text("license notice\n", encoding="utf-8")

            index_dir = root / "data" / "ai"
            index_dir.mkdir(parents=True)
            index = {
                "source": {"snapshotCommit": "pinned-sha"},
                "skills": [{
                    "localSourcePath": "third_party/claude-skills/engineering/sample-skill",
                    "localSkillDocumentPath": "third_party/claude-skills/engineering/sample-skill/SKILL.md",
                }],
                "agents": [{"localSourcePath": "third_party/claude-skills/engineering/agents/sample-agent.md"}],
                "builtInSubagents": [],
                "pythonTools": {"paths": ["third_party/claude-skills/engineering/sample-skill/tool.py"]},
                "slashCommands": [],
                "standards": [],
                "ciWorkflows": [],
            }
            (index_dir / "claude-skills-index.json").write_text(
                json.dumps(index), encoding="utf-8"
            )

            result = build_bundle(root)
            bundle = root / "assets" / "claude-skills"
            self.assertEqual(result["skillPackages"], 1)
            self.assertEqual(result["agentDefinitions"], 1)
            self.assertTrue((bundle / "engineering/sample-skill/SKILL.md").is_file())
            self.assertTrue((bundle / "engineering/sample-skill/tool.py").is_file())
            self.assertTrue((bundle / "engineering/agents/sample-agent.md").is_file())
            self.assertTrue((bundle / "LICENSE").is_file())
            self.assertFalse(result["pythonToolsExecuted"])
            self.assertTrue((bundle / "bundle-manifest.json").is_file())

    def test_rejects_paths_outside_pinned_source(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "third_party" / "claude-skills"
            source.mkdir(parents=True)
            index_dir = root / "data" / "ai"
            index_dir.mkdir(parents=True)
            index = {
                "skills": [{
                    "localSourcePath": "third_party/other/skill",
                    "localSkillDocumentPath": "third_party/other/skill/SKILL.md",
                }],
                "agents": [],
                "builtInSubagents": [],
                "pythonTools": {"paths": []},
            }
            (index_dir / "claude-skills-index.json").write_text(
                json.dumps(index), encoding="utf-8"
            )
            with self.assertRaises(ValueError):
                build_bundle(root)


if __name__ == "__main__":
    unittest.main()
