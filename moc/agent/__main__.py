from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .local_agent import MocLocalAgent


def main() -> int:
    parser = argparse.ArgumentParser(description="Mộc — native local agent, không LLM/API/trọng số")
    parser.add_argument("--db", help="Đường dẫn SQLite memory")
    parser.add_argument("--corpus", default="moc/knowledge/corpora/quoc-am-thi-tap.jsonl",
                        help="Đường dẫn corpus JSONL")
    parser.add_argument("--ingest", action="store_true", help="Nạp/cập nhật corpus JSONL")
    parser.add_argument("--ingest-all", action="store_true",
                        help="Kiểm kê và nạp toàn bộ tệp dữ liệu được hỗ trợ dưới data/")
    parser.add_argument("--data-root", default="data",
                        help="Thư mục dữ liệu gốc, mặc định: data")
    parser.add_argument("--ingest-repository", action="store_true",
                        help="Đọc/index mã nguồn và tài liệu repository vào kho nội bộ tách biệt")
    parser.add_argument("--repository-root", default=".",
                        help="Thư mục repository gốc, mặc định: .")
    parser.add_argument("--stats", action="store_true", help="Hiển thị thống kê local")
    parser.add_argument("--graph-audit", action="store_true", help="Kiểm tra tính toàn vẹn Graph đã nạp")
    parser.add_argument("--feedback-audit", action="store_true", help="Báo cáo vòng đời feedback, không hiển thị ghi chú")
    parser.add_argument("--once", help="Xử lý một câu hỏi văn học rồi thoát")
    parser.add_argument("--unified-search", help="Truy xuất hợp nhất và xuất EvidencePack JSON (văn học/tệp nội bộ/hội thoại)")
    parser.add_argument("--evaluate-retrieval", action="store_true",
                        help="Chạy benchmark truy xuất offline từ bộ nhãn JSONL")
    parser.add_argument("--benchmark", type=Path,
                        help="JSONL gồm query, nhãn relevant_records/relevant_ids hoặc expect_abstain; dùng với --evaluate-retrieval")
    parser.add_argument("--disable-datahub-metadata", action="store_true",
                        help="Tắt riêng metadata candidate adapter để chạy benchmark đối chứng; không đổi Store v1.2")
    args = parser.parse_args()
    if args.once is not None and args.unified_search is not None:
        parser.error("--once và --unified-search không dùng đồng thời")
    if args.evaluate_retrieval and args.benchmark is None:
        parser.error("--evaluate-retrieval yêu cầu --benchmark")
    if args.benchmark is not None and not args.evaluate_retrieval:
        parser.error("--benchmark chỉ dùng cùng --evaluate-retrieval")
    if args.evaluate_retrieval and (args.once is not None or args.unified_search is not None):
        parser.error("--evaluate-retrieval không dùng đồng thời với --once/--unified-search")

    agent = MocLocalAgent(args.db)
    if args.disable_datahub_metadata:
        agent.store.unified_retrieval.include_datahub_metadata = False
    try:
        explicit_action = (
            args.ingest or args.ingest_all or args.ingest_repository or args.stats
            or args.evaluate_retrieval or args.graph_audit or args.feedback_audit
        )
        if not explicit_action and Path(args.data_root).is_dir():
            print("Mộc đang đồng bộ toàn bộ tệp dữ liệu văn học...")
            print(json.dumps(agent.ingest_all(args.data_root), ensure_ascii=False, indent=2))
        if not explicit_action and Path(args.repository_root).is_dir():
            print("Mộc đang đọc mã nguồn và tài liệu vào kho nội bộ tách biệt...")
            print(json.dumps(agent.ingest_repository(args.repository_root),
                             ensure_ascii=False, indent=2))
        if args.ingest:
            print(json.dumps(agent.ingest(args.corpus), ensure_ascii=False, indent=2))
        if args.ingest_all:
            print(json.dumps(agent.ingest_all(args.data_root), ensure_ascii=False, indent=2))
        if args.ingest_repository:
            print(json.dumps(agent.ingest_repository(args.repository_root),
                             ensure_ascii=False, indent=2))
        if args.stats:
            print(json.dumps(agent.stats(), ensure_ascii=False, indent=2))
        if args.graph_audit:
            print(json.dumps(agent.store.index.graph_integrity_report(), ensure_ascii=False, indent=2))
        if args.feedback_audit:
            print(json.dumps(agent.store.feedback_audit_report(), ensure_ascii=False, indent=2))
        if args.graph_audit or args.feedback_audit:
            return 0
        if args.evaluate_retrieval:
            from .evaluation import evaluate_retrieval
            cases = []
            with args.benchmark.expanduser().open("r", encoding="utf-8") as handle:
                for line_no, line in enumerate(handle, 1):
                    if not line.strip():
                        continue
                    case = json.loads(line)
                    if not isinstance(case, dict):
                        raise ValueError(f"Benchmark line {line_no} must be a JSON object")
                    cases.append(case)
            def benchmark_search(query: str):
                return agent.unified_search(query)

            def prepare_benchmark_case(case):
                # Explicit context seeds make multi-turn cases deterministic and
                # prevent accidental dependence on a user's persisted chat history.
                for seed in case.get("context_seed", []):
                    if not isinstance(seed, dict):
                        raise ValueError("context_seed entries must be JSON objects")
                    agent.store.db.execute(
                        "INSERT INTO turns(query,answer,intent,evidence_ids) VALUES(?,?,?,?)",
                        (
                            str(seed.get("query") or ""),
                            str(seed.get("answer") or ""),
                            str(seed.get("intent") or ""),
                            json.dumps(seed.get("evidence_ids", []), ensure_ascii=False),
                        ),
                    )
                if case.get("context_seed"):
                    agent.store.db.commit()

            benchmark_search.prepare_case = prepare_benchmark_case
            report = evaluate_retrieval(benchmark_search, cases)
            print(json.dumps(report, ensure_ascii=False, indent=2))
            return 0
        if args.unified_search is not None:
            print(json.dumps(agent.unified_search(args.unified_search), ensure_ascii=False, indent=2))
            return 0
        if args.once is not None:
            print(json.dumps(agent.ask(args.once).to_dict(), ensure_ascii=False, indent=2))
            return 0
        if not args.ingest and not args.ingest_all and not args.ingest_repository and not args.stats:
            print("Mộc Local Agent — nhập câu hỏi; /exit để thoát.")
            for line in sys.stdin:
                query = line.strip()
                if query.lower() in {"/exit", "/quit"}:
                    break
                if not query:
                    continue
                command = query.split(maxsplit=2)
                try:
                    if command[0].lower() == "/feedback":
                        if len(command) < 2:
                            print(json.dumps({"error": "Cú pháp: /feedback good|bad|neutral [ghi chú]"},
                                              ensure_ascii=False))
                            continue
                        note = command[2] if len(command) > 2 else ""
                        turn_id = agent.feedback_latest(command[1].lower(), note)
                        print(json.dumps({"feedback_saved": True, "turn_id": turn_id,
                                          "rating": command[1].lower()}, ensure_ascii=False))
                        continue
                    if command[0].lower() == "/feedback-reset":
                        if len(command) < 2 or command[1].lower() != "confirm":
                            print(json.dumps({
                                "error": "Cú pháp: /feedback-reset confirm | /feedback-reset confirm since YYYY-MM-DD HH:MM:SS"
                            }, ensure_ascii=False))
                            continue
                        tail = command[2].split(maxsplit=1) if len(command) > 2 else []
                        since = None
                        if tail:
                            if tail[0].lower() != "since" or len(tail) < 2 or not tail[1].strip():
                                print(json.dumps({"error": "Cú pháp mốc: since YYYY-MM-DD HH:MM:SS"}, ensure_ascii=False))
                                continue
                            since = tail[1].strip()
                        deleted = agent.reset_feedback(since)
                        print(json.dumps({"feedback_deleted": deleted, "since": since}, ensure_ascii=False))
                        continue
                    if command[0].lower() == "/preference":
                        if len(command) < 3:
                            print(json.dumps({"error": "Cú pháp: /preference response_style concise|balanced|detailed"}, ensure_ascii=False))
                            continue
                        key, value = command[1].lower(), command[2].lower()
                        if key == "response_style" and value not in {"concise", "balanced", "detailed"}:
                            print(json.dumps({"error": "response_style phải là concise, balanced hoặc detailed"}, ensure_ascii=False))
                            continue
                        agent.set_preference(key, value)
                        print(json.dumps({"preference_saved": key, "value": value}, ensure_ascii=False))
                        continue
                    if command[0].lower() in {"/unified-search", "/search-all"}:
                        if len(command) < 2:
                            print(json.dumps({"error": "Cú pháp: /unified-search <truy vấn>"}, ensure_ascii=False))
                            continue
                        unified_query = " ".join(command[1:]).strip()
                        print(json.dumps(agent.unified_search(unified_query), ensure_ascii=False, indent=2))
                        continue
                    if command[0].lower() == "/stats":
                        print(json.dumps(agent.stats(), ensure_ascii=False))
                        continue
                    print(json.dumps(agent.ask(query).to_dict(), ensure_ascii=False))
                except (ValueError, OSError) as exc:
                    print(json.dumps({"error": str(exc)}, ensure_ascii=False))
        return 0
    finally:
        agent.close()


if __name__ == "__main__":
    raise SystemExit(main())
