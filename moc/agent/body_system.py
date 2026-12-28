"""Repository-defined software body and navigation adapter for Mộc.

Every tracked repository file is a component node. Directories, declared roles,
subsystems, data records and source-mapped relationships form the body's topology.
This module coordinates existing engines; it does not create a second brain/store,
execute indexed source files, or build a visual avatar.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any, Mapping

from .system_graph import MocSystemGraph


class MocBody:
    """Expose the complete repository topology as Mộc's operational body."""

    VERSION = "moc.repository-body.v2"

    def __init__(
        self, agent: Any, system_graph: MocSystemGraph | None = None,
        repository_root: str | Path = ".",
    ) -> None:
        self.agent = agent
        self.system_graph = system_graph or MocSystemGraph(agent.store.db)
        self.repository_root = Path(repository_root).expanduser().resolve()

    def ensure_repository_graph_current(self) -> dict[str, Any]:
        return self.system_graph.ensure_current(self.repository_root)

    def synchronize(self) -> dict[str, Any]:
        """Refresh topology, audit every mapped file, then index and reflect all tracked files."""
        graph_sync = self.ensure_repository_graph_current()
        coverage = self.system_graph.audit_repository_coverage(self.repository_root)
        if graph_sync.get("status") == "missing_sources" or coverage.get("status") not in {
            "complete", "manifest_only",
        }:
            return {
                "version": "moc.repository-body-sync.v1",
                "status": "blocked_by_source_coverage",
                "graph_sync": graph_sync,
                "coverage_audit": coverage,
                "reflection": {"status": "not_started"},
            }

        reading = self.agent.reflect_repository(self.repository_root)
        reflection = reading.get("reflection", {})
        snapshot = self.snapshot()
        reflection_complete = (
            reflection.get("status") == "completed"
            and reflection.get("files_seen") == reflection.get("files_reflected")
            and reflection.get("all_files_accounted_for") is True
            and reflection.get("unreadable_files") == 0
        )
        complete = reflection_complete and snapshot.get("state") == "integrated"
        return {
            "version": "moc.repository-body-sync.v1",
            "status": "complete" if complete else "incomplete",
            "graph_sync": graph_sync,
            "coverage_audit": coverage,
            "ingestion": reading.get("ingestion", {}),
            "reflection": reflection,
            "body": snapshot,
            "policy": {
                "tracked_files_only": True,
                "source_files_executed": False,
                "internal_index_separate_from_literary_store": True,
                "reflection_is_structural_not_semantic_proof": True,
            },
        }

    def sense(self, query: str) -> dict[str, Any]:
        """Use existing text perception and untrusted-input inspection."""
        return {
            "perception": self.agent.cognition.perceive(query),
            "security": self.agent.untrusted_content_scanner.inspect(query),
            "raw_input_is_not_evidence": True,
        }

    def plan(self, query: str, intent: str, max_evidence: int = 8) -> dict[str, Any]:
        """Combine deterministic task decomposition with repository route awareness."""
        plan = self.agent.cognition.plan(
            query, intent, max_evidence=max_evidence
        )
        # Navigation is an architecture hint only: it never executes files and
        # never changes Store ranking or evidence acceptance.
        plan["repository_navigation"] = self.navigate(
            query, limit=4, max_hops=6
        )
        return plan

    def navigate(
        self, query: str, *, start_id: str = "agent:local-runtime",
        target_id: str | None = None, limit: int = 8, max_hops: int = 8,
    ) -> dict[str, Any]:
        """Find real dependency paths through the whole repository body."""
        sync = self.ensure_repository_graph_current()
        if sync.get("status") == "missing_sources":
            return {"status": "missing_sources", **sync, "routes": []}
        integrity = self.system_graph.integrity_report()
        if not integrity.get("ok"):
            return {
                "status": "graph_integrity_error",
                "query": str(query or ""),
                "start_id": start_id,
                "routes": [],
                "graph_integrity": integrity,
            }
        return self.system_graph.plan_route(
            query, start_id=start_id, target_id=target_id,
            max_hops=max(0, min(int(max_hops), 32)),
            limit=max(1, min(int(limit), 30)),
        )

    def navigate_knowledge(
        self, query: str, *, limit: int = 8, max_hops: int = 2,
        domains: list[str] | None = None,
    ) -> dict[str, Any]:
        """Use the separate cognitive knowledge graph for domain relationships."""
        safe_limit = max(1, min(int(limit), 8))
        safe_hops = max(0, min(int(max_hops), 8))
        return self.agent.cognitive_graph_retrieve(
            query, limit=safe_limit, max_hops=safe_hops,
            domains=domains, include_unverified=False,
        )

    def follow_records(
        self, record_ids: list[str], *, max_hops: int = 2,
    ) -> dict[str, Any]:
        return self.agent.cognitive_graph_expand_from_store_ids(
            list(record_ids), max_hops=max(0, min(int(max_hops), 8))
        )

    def follow_curriculum(
        self, unit_ids: list[str], domains: list[str], *, max_hops: int = 2,
    ) -> dict[str, Any]:
        return self.agent.cognitive_graph_expand_from_curriculum_ids(
            list(unit_ids), list(domains), max_hops=max(0, min(int(max_hops), 8))
        )

    def dispatch_tool(
        self, tool_name: str, arguments: Mapping[str, Any],
        impact: str = "read",
    ) -> dict[str, Any]:
        """Resolve a real implementation path, then invoke the registered gateway."""
        registered = {
            str(item.get("name")): item
            for item in self.agent.tool_gateway.list_tools()
            if isinstance(item, Mapping) and item.get("name")
        }
        is_registered = tool_name in registered
        route = (
            self.navigate("tool_gateway.py", start_id="agent:local-runtime",
                          limit=1, max_hops=8)
            if is_registered else
            {"status": "not_resolved", "routes": []}
        )
        # The graph only locates the implementation. ToolGateway still makes
        # the authorization decision and validates every argument.
        result = self.agent.tool_gateway.invoke(tool_name, arguments, impact)
        output = dict(result)
        selected_route = (
            route.get("routes", [{}])[0].get("route")
            if route.get("routes") else None
        )
        output["dispatch"] = {
            "version": "moc.body-dispatch.v1",
            "tool_name": tool_name,
            "registered_tool": is_registered,
            "implementation_component": "moc/agent/tool_gateway.py" if is_registered else None,
            "implementation_route_status": route.get("status"),
            "implementation_route": selected_route,
            "route_is_execution_trace": False,
            "authorization_authority": "ToolInvocationPolicy",
            "gateway_authorized": result.get("status") == "success",
            "gateway_result_status": result.get("status"),
        }
        return output

    def reach(
        self, tool_name: str, arguments: Mapping[str, Any],
        impact: str = "read",
    ) -> dict[str, Any]:
        """Use body routing plus the existing deny-by-default tool gateway."""
        return self.dispatch_tool(tool_name, arguments, impact)

    def protect(
        self, skill_id: str, input: Mapping[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Run only registered local defensive checks."""
        return self.agent.run_security_skill(skill_id, dict(input or {}))

    def attest(
        self, answer: str, *, request_id: str,
        evidence_ids: list[str] | tuple[str, ...] = (),
        evidence_sources: list[dict[str, Any]] | tuple[dict[str, Any], ...] = (),
        claim_evidence_contract: dict[str, Any] | None = None,
    ) -> Any:
        """Attest output integrity; this does not prove semantic truth."""
        return self.agent.output_attestor.issue_and_verify(
            answer,
            request_id=request_id,
            evidence_ids=evidence_ids,
            evidence_sources=evidence_sources,
            claim_evidence_contract=claim_evidence_contract,
        )

    def snapshot(self) -> dict[str, Any]:
        """Describe the actual repository-wide body and its live topology."""
        sync = self.ensure_repository_graph_current()
        graph = self.system_graph.summary()
        inventory = graph["body_inventory"]
        source_maps_current = sync.get("status") in {"current", "rebuilt"}
        coverage_audit = self.system_graph.audit_repository_coverage(self.repository_root)
        graph_audit = self.system_graph.integrity_report()
        coverage_ok = coverage_audit.get("status") in {"complete", "manifest_only"}
        integrated = (
            source_maps_current and coverage_ok and graph_audit.get("ok", False)
            and inventory["tracked_files"] > 0
            and graph["node_count"] > 0
            and graph["edge_count"] > 0
        )
        return {
            "version": self.VERSION,
            "kind": "repository_defined_software_body",
            "state": "integrated" if integrated else "incomplete",
            "source_of_file_identity": "docs/repository-file-map.json",
            "source_of_data_relationships": "data/manifests/system-map.json",
            "source_of_capability_declarations": "data/ai/capability-catalog.json",
            "body_unit": "one node per tracked file plus one node per Git submodule link",
            "repository": inventory,
            "coverage_audit": coverage_audit,
            "graph_integrity": graph_audit,
            "topology": {
                "node_count": graph["node_count"],
                "edge_count": graph["edge_count"],
                "nodes_by_type": graph["nodes_by_type"],
                "edges_by_relation": graph["edges_by_relation"],
                "runtime_entrypoint_count": int(
                    graph["metadata"].get("runtime_entrypoint_count", "0")
                ),
            },
            "navigation": {
                "available": integrated,
                "search": "MocSystemGraph.search_components",
                "path_finder": "MocSystemGraph.find_path",
                "planner": "MocSystemGraph.plan_route",
                "bounded_max_hops": 32,
                "default_start": "agent:local-runtime",
            },
            "coordination": [
                "receive_input", "interpret", "plan", "locate_components",
                "trace_declared_dependencies", "select_route",
                "execute_via_existing_gateways", "verify", "compose", "attest", "reflect",
            ],
            "boundaries": {
                "graph_is_read_only_for_source_files": True,
                "indexed_source_is_never_executed_by_navigation": True,
                "repository_relations_are_not_execution_telemetry": True,
                "unresolved_references_are_not_traversed": True,
                "knowledge_store_and_system_graph_are_separate": True,
                "conversation_memory_is_not_source_evidence": True,
                "manifest_coverage_must_be_audited": True,
                "tool_calls_must_pass_through_registered_gateway": True,
                "external_ai_inference": False,
            },
            "source_maps_current": source_maps_current,
            "audited_at_runtime": True,
        }
