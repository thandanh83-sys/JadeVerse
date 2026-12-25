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
                        help="Quét và nạp toàn bộ JSON/JSONL dưới data/")
    parser.add_argument("--data-root", default="data",
                        help="Thư mục dữ liệu gốc, mặc định: data")
    parser.add_argument("--stats", action="store_true", help="Hiển thị thống kê local")
    parser.add_argument("--once", help="Xử lý một câu hỏi rồi thoát")
    args = parser.parse_args()

    agent = MocLocalAgent(args.db)
    try:
        if (not args.ingest and not args.ingest_all and not args.stats
                and not agent.store.has_directory_ingestion()
                and Path(args.data_root).is_dir()):
            print("Mộc đang đồng bộ kho dữ liệu vào bộ nhớ local...")
            print(json.dumps(agent.ingest_all(args.data_root), ensure_ascii=False, indent=2))
        if args.ingest:
            print(json.dumps(agent.ingest(args.corpus), ensure_ascii=False, indent=2))
        if args.ingest_all:
            print(json.dumps(agent.ingest_all(args.data_root), ensure_ascii=False, indent=2))
        if args.stats:
            print(json.dumps(agent.stats(), ensure_ascii=False, indent=2))
        if args.once is not None:
            print(json.dumps(agent.ask(args.once).to_dict(), ensure_ascii=False, indent=2))
            return 0
        if not args.ingest and not args.ingest_all and not args.stats:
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
