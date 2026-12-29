from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]


def source(path: str) -> str:
    return (ROOT / path).read_text(encoding="utf-8")


class MocControlPlaneContractTests(unittest.TestCase):
    """Guard the canonical Mộc request boundaries against parallel dispatchers."""

    def test_browser_ui_enters_moc_process_query_and_single_dispatch(self):
        ui = source("js/ask-dao.js")
        master = source("js/ai/moc-master.js")
        self.assertIn("MocAI.processQuery(input, container)", ui)
        self.assertIn("async processQuery(inputElement, container)", master)
        process_start = master.index("async processQuery(inputElement, container)")
        process_end = master.find("\n    },", process_start)
        self.assertGreater(process_end, process_start)
        process_body = master[process_start:process_end]
        self.assertIn("await this.dispatch(text,", process_body)

    def test_python_http_and_cli_share_local_agent_ask_boundary(self):
        server = source("moc/agent/server.py")
        cli = source("moc/agent/__main__.py")
        agent = source("moc/agent/local_agent.py")
        self.assertIn("self.server.agent.ask(query, input_contract=input_contract)", server)
        self.assertIn("agent.ask(args.once)", cli)
        ask_start = agent.index("    def ask(\n", agent.index("class MocLocalAgent"))
        self.assertIn("self.cognition.route_request(", agent[ask_start:])
        self.assertNotIn("self.cognition.dispatch_query(", agent[ask_start:])
        self.assertNotIn("self.cognition.resolve_education(", agent[ask_start:])
        self.assertIn("self.body.sense(original_query)", agent[ask_start:])
        self.assertIn("def route_request(", source("moc/agent/cognitive_orchestrator.py"))

    def test_python_cognitive_stages_have_one_orchestrator_owner(self):
        orchestrator = source("moc/agent/cognitive_orchestrator.py")
        self.assertIn("class CognitiveOrchestrator:", orchestrator)
        self.assertIn('"mode": "single_deterministic_orchestrator"', orchestrator)
        self.assertIn('"one_dispatch_owner"', orchestrator)
        self.assertIn("MODEL_WEIGHTS = False", orchestrator)
        self.assertIn("EXTERNAL_INFERENCE = False", orchestrator)

    def test_legacy_hybrid_is_forward_only(self):
        hybrid = source("js/ai/moc-hybrid.js")
        self.assertIn("MocAI.dispatch(", hybrid)
        self.assertIn("Forward a legacy Hybrid request to Mộc", hybrid)
        self.assertNotIn("new RagEngine", hybrid)


if __name__ == "__main__":
    unittest.main()
