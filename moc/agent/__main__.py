from __future__ import annotations

import argparse
import hashlib
import json
import sqlite3
import sys
import tempfile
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
    parser.add_argument("--reflect-repository", action="store_true",
                        help="Đọc toàn bộ file Git-tracked rồi suy ngẫm cấu trúc qua 4 lượt; chỉ đọc, không thực thi")
    parser.add_argument("--repository-root", default=".",
                        help="Thư mục repository gốc, mặc định: .")
    parser.add_argument("--stats", action="store_true", help="Hiển thị thống kê local")
    parser.add_argument("--self-model", action="store_true", help="Hiển thị mô hình năng lực/giới hạn của Mộc")
    parser.add_argument("--body-profile", action="store_true", help="Hiển thị bản đồ cơ thể chức năng của Mộc")
    parser.add_argument("--body-sync", action="store_true",
                        help="Đồng bộ topology, kiểm toán, index và phản ánh toàn bộ file Git-tracked cho cơ thể Mộc")
    parser.add_argument("--vietnamese-writing-profile", action="store_true", help="Hiển thị quy tắc chữ viết tiếng Việt và bảo vệ Unicode")
    parser.add_argument("--vietnamese-writing-review", metavar="TEXT", help="Kiểm tra Unicode, dấu, khoảng trắng và lỗi chính tả thường gặp trong văn bản")
    parser.add_argument("--vietnamese-writing-prepare", metavar="TEXT", help="Chuẩn hóa NFC và kiểm tra an toàn văn bản trước khi xuất")
    parser.add_argument("--vietnamese-writing-lessons", action="store_true", help="Liệt kê tám bài học chính tả và Unicode tiếng Việt")
    parser.add_argument("--vietnamese-writing-lesson", metavar="LESSON_ID", help="Hiển thị một bài học chính tả tiếng Việt")
    parser.add_argument("--preschool-profile", action="store_true", help="Hiển thị hồ sơ giáo trình mầm non")
    parser.add_argument("--preschool-stages", action="store_true", help="Liệt kê sáu giai đoạn học")
    parser.add_argument("--preschool-areas", action="store_true", help="Liệt kê sáu lĩnh vực phát triển")
    parser.add_argument("--preschool-lessons", action="store_true", help="Liệt kê bài học, có thể lọc theo giai đoạn/lĩnh vực")
    parser.add_argument("--preschool-stage", help="Lọc bài học theo ID giai đoạn")
    parser.add_argument("--preschool-area", help="Lọc bài học theo ID lĩnh vực")
    parser.add_argument("--preschool-lesson", metavar="LESSON_ID", help="Hiển thị một bài học")
    parser.add_argument("--preschool-check", nargs=2, metavar=("LESSON_ID", "ANSWER"),
                        help="Kiểm tra câu trả lời văn bản cho một bài học")
    parser.add_argument("--primary-profile", action="store_true", help="Hiển thị hồ sơ chương trình tiểu học lớp 1–5")
    parser.add_argument("--primary-grades", action="store_true", help="Liệt kê năm khối lớp")
    parser.add_argument("--primary-subjects", action="store_true", help="Liệt kê môn học; có thể lọc theo lớp")
    parser.add_argument("--primary-grade", type=int, help="Lọc theo lớp 1–5")
    parser.add_argument("--primary-units", action="store_true", help="Liệt kê bản đồ kiến thức; có thể lọc theo lớp/môn")
    parser.add_argument("--primary-subject", help="Lọc theo ID môn học")
    parser.add_argument("--primary-unit", metavar="UNIT_ID", help="Hiển thị một học phần")
    parser.add_argument("--primary-check", nargs=2, metavar=("UNIT_ID", "ANSWER"),
                        help="Kiểm tra câu trả lời văn bản cho một học phần")
    parser.add_argument("--lower-secondary-profile", action="store_true", help="Hiển thị hồ sơ chương trình THCS lớp 6–9")
    parser.add_argument("--lower-secondary-grades", action="store_true", help="Liệt kê bốn khối THCS")
    parser.add_argument("--lower-secondary-subjects", action="store_true", help="Liệt kê môn học THCS")
    parser.add_argument("--lower-secondary-grade", type=int, help="Lọc theo lớp 6–9")
    parser.add_argument("--lower-secondary-required-only", action="store_true", help="Chỉ hiển thị môn bắt buộc")
    parser.add_argument("--lower-secondary-units", action="store_true", help="Liệt kê học phần THCS; có thể lọc theo lớp/môn")
    parser.add_argument("--lower-secondary-subject", help="Lọc theo ID môn học THCS")
    parser.add_argument("--lower-secondary-unit", metavar="UNIT_ID", help="Hiển thị một học phần THCS")
    parser.add_argument("--lower-secondary-check", nargs=2, metavar=("UNIT_ID", "ANSWER"),
                        help="Kiểm tra câu trả lời cho học phần THCS")
    parser.add_argument("--upper-secondary-profile", action="store_true", help="Hiển thị hồ sơ chương trình THPT lớp 10–12")
    parser.add_argument("--upper-secondary-grades", action="store_true", help="Liệt kê ba khối THPT")
    parser.add_argument("--upper-secondary-subjects", action="store_true", help="Liệt kê môn học THPT")
    parser.add_argument("--upper-secondary-status", choices=("required", "selected", "optional"), help="Lọc môn bắt buộc/lựa chọn/tự chọn")
    parser.add_argument("--upper-secondary-grade", type=int, help="Lọc theo lớp 10–12")
    parser.add_argument("--upper-secondary-units", action="store_true", help="Liệt kê bản đồ kiến thức THPT")
    parser.add_argument("--upper-secondary-subject", help="Lọc học phần theo ID môn THPT")
    parser.add_argument("--upper-secondary-unit", metavar="UNIT_ID", help="Hiển thị một học phần THPT")
    parser.add_argument("--upper-secondary-plan", action="store_true", help="Kiểm tra tổ hợp 4 môn lựa chọn và 3 cụm chuyên đề")
    parser.add_argument("--upper-secondary-selected-subject", action="append", default=[], help="ID môn lựa chọn; dùng lặp lại đúng 4 lần")
    parser.add_argument("--upper-secondary-special-study-subject", action="append", default=[], help="ID môn có cụm chuyên đề; dùng lặp lại đúng 3 lần, mỗi môn khác nhau")
    parser.add_argument("--university-profile", action="store_true", help="Hiển thị hồ sơ bản đồ đại học bốn năm")
    parser.add_argument("--university-years", action="store_true", help="Liệt kê bốn giai đoạn học đại học")
    parser.add_argument("--university-tracks", action="store_true", help="Liệt kê 13 hướng ngành đại diện")
    parser.add_argument("--university-units", action="store_true", help="Liệt kê học phần đại học; có thể lọc theo năm/hướng ngành")
    parser.add_argument("--university-year", type=int, choices=(1, 2, 3, 4), help="Lọc theo năm đại học 1–4")
    parser.add_argument("--university-track", help="ID hướng ngành đại học")
    parser.add_argument("--university-unit", metavar="UNIT_ID", help="Hiển thị một học phần đại học")
    parser.add_argument("--university-learning-path", action="store_true", help="Tạo lộ trình tham khảo bốn năm theo một hướng ngành")
    parser.add_argument("--lifelong-knowledge-profile", action="store_true", help="Hiển thị bản đồ kiến thức bổ sung từ bập bẹ đến hết đại học")
    parser.add_argument("--lifelong-knowledge-stages", action="store_true", help="Liệt kê 11 giai đoạn kiến thức")
    parser.add_argument("--lifelong-knowledge-domains", action="store_true", help="Liệt kê 11 lĩnh vực kiến thức")
    parser.add_argument("--lifelong-knowledge-units", action="store_true", help="Liệt kê học phần bổ sung, có thể lọc theo giai đoạn/lĩnh vực")
    parser.add_argument("--lifelong-knowledge-stage", help="ID giai đoạn kiến thức")
    parser.add_argument("--lifelong-knowledge-domain", help="ID lĩnh vực kiến thức")
    parser.add_argument("--lifelong-knowledge-unit", metavar="UNIT_ID", help="Hiển thị một học phần bổ sung")
    parser.add_argument("--lifelong-knowledge-path", action="store_true", help="Tạo lộ trình theo một lĩnh vực từ bập bẹ đến đại học")
    parser.add_argument("--memory-audit", action="store_true", help="Kiểm toán bộ nhớ hội thoại local")
    parser.add_argument("--learning-audit", action="store_true", help="Kiểm toán học có kiểm soát từ feedback")
    parser.add_argument("--growth-report", action="store_true", help="Báo cáo lộ trình phát triển có người hướng dẫn duyệt")
    parser.add_argument("--growth-plan", action="store_true", help="Hiển thị kế hoạch học tập có kiểm soát")
    parser.add_argument("--growth-review", metavar="MILESTONE", help="Duyệt một mốc phát triển (cần quyết định, người duyệt, ghi chú và bằng chứng)")
    parser.add_argument("--growth-decision", choices=("approve", "reject"), help="Quyết định duyệt mốc")
    parser.add_argument("--growth-reviewer", default="mentor", help="Nhãn người duyệt tại máy local; không phải xác thực danh tính")
    parser.add_argument("--growth-note", help="Lý do duyệt/từ chối, 8–500 ký tự; chỉ lưu SHA-256")
    parser.add_argument("--growth-evidence", action="append", default=[], help="Tham chiếu HTTPS URL, Git SHA hoặc đường dẫn kiểm thử trong repo; có thể lặp")
    parser.add_argument("--graph-rebuild", action="store_true",
                        help="Xây dựng lại FTS và Typed Graph từ Knowledge Store hiện có")
    parser.add_argument("--graph-summary", action="store_true",
                        help="Hiển thị thống kê nút, cạnh và trạng thái xác minh của Typed Graph")
    parser.add_argument("--graph-audit", action="store_true", help="Kiểm tra tính toàn vẹn Graph đã nạp")
    parser.add_argument("--graph-export-nodes", type=Path,
                        help="Xuất danh sách nút Graph dạng JSON UTF-8")
    parser.add_argument("--graph-export-edges", type=Path,
                        help="Xuất danh sách cạnh Graph dạng JSON UTF-8, kèm trạng thái xác minh")
    parser.add_argument("--graph-export-unverified", type=Path,
                        help="Xuất toàn bộ cạnh Graph chưa xác minh thành JSON để duyệt thủ công; không thay đổi trạng thái cạnh")
    parser.add_argument("--system-graph-rebuild", action="store_true",
                        help="Dựng đồ thị toàn hệ thống từ repository-file-map, system-map và capability catalog; tách khỏi Store văn học")
    parser.add_argument("--system-graph-summary", action="store_true",
                        help="Thống kê toàn bộ cấu trúc cơ thể repository của Mộc")
    parser.add_argument("--system-graph-audit", action="store_true",
                        help="Đối chiếu file map với Git, file thật, SHA-256 và tính toàn vẹn cạnh")
    parser.add_argument("--system-graph-route", metavar="QUERY",
                        help="Tìm thành phần liên quan và lập đường đi từ runtime Mộc")
    parser.add_argument("--system-graph-start", default="agent:local-runtime",
                        help="ID nút bắt đầu định tuyến, mặc định agent:local-runtime")
    parser.add_argument("--system-graph-max-hops", type=int, default=8,
                        help="Giới hạn số cạnh trên đường đi, tối đa 32")
    parser.add_argument("--system-graph-export", type=Path,
                        help="Xuất toàn bộ đồ thị hệ thống dạng JSON UTF-8")
    parser.add_argument("--system-graph-export-nodes", type=Path,
                        help="Xuất các nút đồ thị hệ thống dạng JSON UTF-8")
    parser.add_argument("--system-graph-export-edges", type=Path,
                        help="Xuất các cạnh đồ thị hệ thống dạng JSON UTF-8")
    parser.add_argument("--cognitive-orchestrator-manifest", action="store_true",
                        help="Hiển thị sơ đồ điều phối nhận thức thống nhất và các ranh giới thẩm quyền")
    parser.add_argument("--cognitive-graph-rebuild", action="store_true",
                        help="Dựng lại mạng nhận thức đa miền từ Store, Typed Graph, giáo trình và System Graph")
    parser.add_argument("--cognitive-graph-summary", action="store_true",
                        help="Thống kê bộ não đồ thị đa miền của Mộc")
    parser.add_argument("--cognitive-graph-export", type=Path,
                        help="Xuất mạng nhận thức đa miền thành JSON UTF-8")
    parser.add_argument("--cognitive-graph-query", metavar="TEXT",
                        help="Truy xuất tiểu đồ thị liên quan; mặc định chỉ đi qua cạnh đã xác minh")
    parser.add_argument("--cognitive-graph-domain", action="append", default=[],
                        help="Giới hạn miền khi truy xuất đồ thị; có thể lặp lại")
    parser.add_argument("--cognitive-graph-include-unverified", action="store_true",
                        help="Cho phép xem cạnh chưa xác minh trong kết quả kiểm tra, không coi là bằng chứng")
    parser.add_argument("--cognitive-graph-audit", action="store_true",
                        help="Kiểm toán provenance, trạng thái cạnh và tính toàn vẹn của mạng nhận thức")
    parser.add_argument("--cognitive-graph-path", nargs=2, metavar=("SOURCE_ID", "TARGET_ID"),
                        help="Truy vết đường có hướng giữa hai nút; mặc định chỉ cạnh đã xác minh")
    parser.add_argument("--cognitive-graph-prerequisites", metavar="NODE_ID",
                        help="Lập thứ tự tiên quyết từ các cạnh prerequisite_of đã xác minh")
    parser.add_argument("--cognitive-graph-contradictions", action="store_true",
                        help="Liệt kê cạnh mâu thuẫn được khai báo tường minh")
    parser.add_argument("--feedback-audit", action="store_true", help="Báo cáo vòng đời feedback, không hiển thị ghi chú")
    parser.add_argument("--source-conflict-audit", action="store_true",
                        help="Quét xung đột tác giả trên toàn bộ kho văn học; chỉ báo cáo, không tự giải quyết")
    parser.add_argument("--once", help="Xử lý một yêu cầu học tập hoặc văn học rồi thoát")
    parser.add_argument("--serve", action="store_true", help="Chạy API loopback cho Browser/PWA")
    parser.add_argument("--host", default="127.0.0.1", help="API chỉ hỗ trợ 127.0.0.1")
    parser.add_argument("--port", type=int, default=8765, help="Cổng loopback mặc định: 8765")
    parser.add_argument("--allowed-origin", action="append", default=[], help="Origin trình duyệt được phép; không dùng wildcard")
    parser.add_argument("--unified-search", help="Truy xuất hợp nhất và xuất EvidencePack JSON (văn học/tệp nội bộ/hội thoại)")
    parser.add_argument("--evaluate-retrieval", action="store_true",
                        help="Chạy benchmark truy xuất offline từ bộ nhãn JSONL (DataHub bật)")
    parser.add_argument("--evaluate-datahub-ablation", action="store_true",
                        help="Chạy benchmark DataHub bật/tắt theo cặp trên cùng SQLite snapshot; chỉ dùng trong CI")
    parser.add_argument("--benchmark", type=Path,
                        help="JSONL gồm query, nhãn relevant_records/relevant_ids hoặc expect_abstain; dùng với chế độ benchmark")
    args = parser.parse_args()
    growth_fields = (args.growth_decision, args.growth_note, bool(args.growth_evidence))
    if args.growth_review:
        if not args.growth_decision or not args.growth_note or not args.growth_evidence:
            parser.error("--growth-review yêu cầu --growth-decision, --growth-note và ít nhất một --growth-evidence")
    elif any(growth_fields):
        parser.error("--growth-decision/--growth-note/--growth-evidence chỉ dùng cùng --growth-review")
    if args.growth_review and (args.growth_report or args.growth_plan or args.serve or args.once is not None):
        parser.error("--growth-review không dùng đồng thời với chế độ report/plan/serve/once")
    if (args.preschool_stage or args.preschool_area) and not args.preschool_lessons:
        parser.error("--preschool-stage/--preschool-area chỉ dùng cùng --preschool-lessons")
    if args.primary_grade is not None and not (args.primary_subjects or args.primary_units):
        parser.error("--primary-grade chỉ dùng cùng --primary-subjects hoặc --primary-units")
    if args.primary_subject and not args.primary_units:
        parser.error("--primary-subject chỉ dùng cùng --primary-units")
    if args.lower_secondary_grade is not None and not (
        args.lower_secondary_subjects or args.lower_secondary_units
    ):
        parser.error("--lower-secondary-grade chỉ dùng cùng --lower-secondary-subjects hoặc --lower-secondary-units")
    if args.lower_secondary_subject and not args.lower_secondary_units:
        parser.error("--lower-secondary-subject chỉ dùng cùng --lower-secondary-units")
    if args.lower_secondary_required_only and not args.lower_secondary_subjects:
        parser.error("--lower-secondary-required-only chỉ dùng cùng --lower-secondary-subjects")
    if args.upper_secondary_grade is not None and not (
        args.upper_secondary_subjects or args.upper_secondary_units
    ):
        parser.error("--upper-secondary-grade chỉ dùng cùng --upper-secondary-subjects hoặc --upper-secondary-units")
    if args.upper_secondary_status and not args.upper_secondary_subjects:
        parser.error("--upper-secondary-status chỉ dùng cùng --upper-secondary-subjects")
    if args.upper_secondary_subject and not args.upper_secondary_units:
        parser.error("--upper-secondary-subject chỉ dùng cùng --upper-secondary-units")
    if args.upper_secondary_plan:
        if len(args.upper_secondary_selected_subject) != 4:
            parser.error("--upper-secondary-plan yêu cầu đúng 4 --upper-secondary-selected-subject")
        if len(args.upper_secondary_special_study_subject) != 3:
            parser.error("--upper-secondary-plan yêu cầu đúng 3 --upper-secondary-special-study-subject")
    elif args.upper_secondary_selected_subject or args.upper_secondary_special_study_subject:
        parser.error("Các lựa chọn môn/chuyên đề chỉ dùng cùng --upper-secondary-plan")
    if args.university_year is not None and not args.university_units:
        parser.error("--university-year chỉ dùng cùng --university-units")
    if args.university_track and not (args.university_units or args.university_learning_path):
        parser.error("--university-track chỉ dùng cùng --university-units hoặc --university-learning-path")
    if args.university_learning_path and not args.university_track:
        parser.error("--university-learning-path yêu cầu --university-track")
    if (args.lifelong_knowledge_stage or args.lifelong_knowledge_domain) and not (
        args.lifelong_knowledge_units or args.lifelong_knowledge_path
    ):
        parser.error("--lifelong-knowledge-stage/domain chỉ dùng cùng --lifelong-knowledge-units hoặc --lifelong-knowledge-path")
    if args.lifelong_knowledge_path and not args.lifelong_knowledge_domain:
        parser.error("--lifelong-knowledge-path yêu cầu --lifelong-knowledge-domain")
    if args.lifelong_knowledge_path and args.lifelong_knowledge_stage:
        parser.error("--lifelong-knowledge-path không dùng cùng --lifelong-knowledge-stage")
    if args.serve and not args.allowed_origin:
        parser.error("--serve yêu cầu ít nhất một --allowed-origin chính xác")
    if args.serve and args.host != "127.0.0.1":
        parser.error("--serve chỉ được bind 127.0.0.1")
    if args.serve and (args.once is not None or args.unified_search is not None):
        parser.error("--serve không dùng đồng thời với --once/--unified-search")
    if args.once is not None and args.unified_search is not None:
        parser.error("--once và --unified-search không dùng đồng thời")
    if (args.evaluate_retrieval or args.evaluate_datahub_ablation) and args.benchmark is None:
        parser.error("Chế độ benchmark yêu cầu --benchmark")
    if args.benchmark is not None and not (args.evaluate_retrieval or args.evaluate_datahub_ablation):
        parser.error("--benchmark chỉ dùng cùng chế độ benchmark")
    if args.evaluate_retrieval and args.evaluate_datahub_ablation:
        parser.error("Chọn benchmark thông thường hoặc ablation theo cặp, không dùng đồng thời")
    if (args.evaluate_retrieval or args.evaluate_datahub_ablation) and (
        args.once is not None or args.unified_search is not None
    ):
        parser.error("Benchmark không dùng đồng thời với --once/--unified-search")

    agent = MocLocalAgent(args.db)
    try:
        if args.serve:
            # Bootstrap both data lanes before accepting browser requests.
            if Path(args.data_root).is_dir():
                print("Mộc đang đồng bộ dữ liệu văn học trước khi mở local bridge...")
                print(json.dumps(agent.ingest_all(args.data_root), ensure_ascii=False, indent=2))
            if Path(args.repository_root).is_dir():
                print("Mộc đang đồng bộ tham chiếu nội bộ trong lane riêng...")
                print(json.dumps(agent.ingest_repository(args.repository_root), ensure_ascii=False, indent=2))
            from .server import serve_local_agent
            serve_local_agent(agent, host=args.host, port=args.port, allowed_origins=args.allowed_origin)
            return 0
        explicit_action = (
            args.ingest or args.ingest_all or args.ingest_repository or args.reflect_repository or args.body_sync or args.stats
            or args.evaluate_retrieval or args.evaluate_datahub_ablation
            or args.preschool_profile or args.preschool_stages or args.preschool_areas
            or args.preschool_lessons or args.preschool_lesson or args.preschool_check
            or args.primary_profile or args.primary_grades or args.primary_subjects
            or args.primary_units or args.primary_unit or args.primary_check
            or args.lower_secondary_profile or args.lower_secondary_grades
            or args.lower_secondary_subjects or args.lower_secondary_units
            or args.lower_secondary_unit or args.lower_secondary_check
            or args.upper_secondary_profile or args.upper_secondary_grades
            or args.upper_secondary_subjects or args.upper_secondary_units
            or args.upper_secondary_unit or args.upper_secondary_plan
            or args.university_profile or args.university_years or args.university_tracks
            or args.university_units or args.university_unit or args.university_learning_path
            or args.lifelong_knowledge_profile or args.lifelong_knowledge_stages
            or args.lifelong_knowledge_domains or args.lifelong_knowledge_units
            or args.lifelong_knowledge_unit or args.lifelong_knowledge_path
            or args.self_model or args.vietnamese_writing_profile
            or args.vietnamese_writing_review is not None or args.vietnamese_writing_prepare is not None
            or args.vietnamese_writing_lessons or args.vietnamese_writing_lesson
            or args.memory_audit or args.learning_audit
            or args.growth_report or args.growth_plan or args.growth_review
            or args.graph_rebuild or args.graph_summary or args.graph_audit
            or args.graph_export_nodes is not None or args.graph_export_edges is not None
            or args.graph_export_unverified is not None
            or args.system_graph_rebuild or args.system_graph_summary
            or args.system_graph_route is not None
            or args.system_graph_export is not None
            or args.system_graph_export_nodes is not None
            or args.system_graph_export_edges is not None
            or args.cognitive_orchestrator_manifest
            or args.cognitive_graph_rebuild or args.cognitive_graph_summary
            or args.cognitive_graph_export is not None or args.cognitive_graph_query is not None
            or args.cognitive_graph_audit or args.cognitive_graph_path is not None
            or args.cognitive_graph_prerequisites is not None
            or args.cognitive_graph_contradictions
            or args.feedback_audit
            or args.source_conflict_audit or args.serve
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
        if args.reflect_repository:
            print(json.dumps(agent.reflect_repository(args.repository_root),
                             ensure_ascii=False, indent=2))
        if args.body_sync:
            print(json.dumps(agent.body.synchronize(), ensure_ascii=False, indent=2))
        if args.stats:
            print(json.dumps(agent.stats(), ensure_ascii=False, indent=2))
        if args.self_model:
            print(json.dumps(agent.self_model_report(), ensure_ascii=False, indent=2))
        if args.body_profile:
            print(json.dumps(agent.body_report(), ensure_ascii=False, indent=2))
        if args.cognitive_orchestrator_manifest:
            print(json.dumps(agent.cognitive_orchestrator_manifest(), ensure_ascii=False, indent=2))
        if args.vietnamese_writing_profile:
            print(json.dumps(agent.vietnamese_writing_profile(), ensure_ascii=False, indent=2))
        if args.vietnamese_writing_review is not None:
            print(json.dumps(agent.inspect_vietnamese_text(
                args.vietnamese_writing_review
            ), ensure_ascii=False, indent=2))
        if args.vietnamese_writing_prepare is not None:
            print(json.dumps(agent.prepare_vietnamese_output(
                args.vietnamese_writing_prepare
            ), ensure_ascii=False, indent=2))
        if args.vietnamese_writing_lessons:
            print(json.dumps(agent.vietnamese_writing_lessons(), ensure_ascii=False, indent=2))
        if args.vietnamese_writing_lesson:
            print(json.dumps(agent.vietnamese_writing_lesson(
                args.vietnamese_writing_lesson
            ), ensure_ascii=False, indent=2))
        if args.preschool_profile:
            print(json.dumps(agent.speech_development.preschool_profile(), ensure_ascii=False, indent=2))
        if args.preschool_stages:
            print(json.dumps(agent.speech_development.preschool_stages(), ensure_ascii=False, indent=2))
        if args.preschool_areas:
            print(json.dumps(agent.speech_development.preschool_areas(), ensure_ascii=False, indent=2))
        if args.preschool_lessons:
            print(json.dumps(agent.speech_development.preschool_lessons(
                stage=args.preschool_stage, area=args.preschool_area
            ), ensure_ascii=False, indent=2))
        if args.preschool_lesson:
            print(json.dumps(agent.speech_development.preschool_lesson(
                args.preschool_lesson
            ), ensure_ascii=False, indent=2))
        if args.preschool_check:
            print(json.dumps(agent.speech_development.check_preschool_practice(
                args.preschool_check[0], args.preschool_check[1]
            ), ensure_ascii=False, indent=2))
        if args.primary_profile:
            print(json.dumps(agent.speech_development.primary_profile(), ensure_ascii=False, indent=2))
        if args.primary_grades:
            print(json.dumps(agent.speech_development.primary_grades(), ensure_ascii=False, indent=2))
        if args.primary_subjects:
            print(json.dumps(agent.speech_development.primary_subjects(
                grade=args.primary_grade
            ), ensure_ascii=False, indent=2))
        if args.primary_units:
            print(json.dumps(agent.speech_development.primary_units(
                grade=args.primary_grade, subject=args.primary_subject
            ), ensure_ascii=False, indent=2))
        if args.primary_unit:
            print(json.dumps(agent.speech_development.primary_unit(
                args.primary_unit
            ), ensure_ascii=False, indent=2))
        if args.primary_check:
            print(json.dumps(agent.speech_development.check_primary_practice(
                args.primary_check[0], args.primary_check[1]
            ), ensure_ascii=False, indent=2))
        if args.lower_secondary_profile:
            print(json.dumps(agent.speech_development.lower_secondary_profile(), ensure_ascii=False, indent=2))
        if args.lower_secondary_grades:
            print(json.dumps(agent.speech_development.lower_secondary_grades(), ensure_ascii=False, indent=2))
        if args.lower_secondary_subjects:
            print(json.dumps(agent.speech_development.lower_secondary_subjects(
                grade=args.lower_secondary_grade,
                include_electives=not args.lower_secondary_required_only,
            ), ensure_ascii=False, indent=2))
        if args.lower_secondary_units:
            print(json.dumps(agent.speech_development.lower_secondary_units(
                grade=args.lower_secondary_grade,
                subject=args.lower_secondary_subject,
            ), ensure_ascii=False, indent=2))
        if args.lower_secondary_unit:
            print(json.dumps(agent.speech_development.lower_secondary_unit(
                args.lower_secondary_unit
            ), ensure_ascii=False, indent=2))
        if args.lower_secondary_check:
            print(json.dumps(agent.speech_development.check_lower_secondary_practice(
                args.lower_secondary_check[0], args.lower_secondary_check[1]
            ), ensure_ascii=False, indent=2))
        if args.upper_secondary_profile:
            print(json.dumps(agent.speech_development.upper_secondary_profile(), ensure_ascii=False, indent=2))
        if args.upper_secondary_grades:
            print(json.dumps(agent.speech_development.upper_secondary_grades(), ensure_ascii=False, indent=2))
        if args.upper_secondary_subjects:
            print(json.dumps(agent.speech_development.upper_secondary_subjects(
                grade=args.upper_secondary_grade, status=args.upper_secondary_status
            ), ensure_ascii=False, indent=2))
        if args.upper_secondary_units:
            print(json.dumps(agent.speech_development.upper_secondary_units(
                grade=args.upper_secondary_grade, subject=args.upper_secondary_subject
            ), ensure_ascii=False, indent=2))
        if args.upper_secondary_unit:
            print(json.dumps(agent.speech_development.upper_secondary_unit(
                args.upper_secondary_unit
            ), ensure_ascii=False, indent=2))
        if args.upper_secondary_plan:
            print(json.dumps(agent.speech_development.validate_upper_secondary_plan(
                args.upper_secondary_selected_subject,
                args.upper_secondary_special_study_subject,
            ), ensure_ascii=False, indent=2))
        if args.university_profile:
            print(json.dumps(agent.speech_development.university_profile(), ensure_ascii=False, indent=2))
        if args.university_years:
            print(json.dumps(agent.speech_development.university_years(), ensure_ascii=False, indent=2))
        if args.university_tracks:
            print(json.dumps(agent.speech_development.university_tracks(), ensure_ascii=False, indent=2))
        if args.university_units:
            print(json.dumps(agent.speech_development.university_units(
                year=args.university_year, track=args.university_track
            ), ensure_ascii=False, indent=2))
        if args.university_unit:
            print(json.dumps(agent.speech_development.university_unit(
                args.university_unit
            ), ensure_ascii=False, indent=2))
        if args.university_learning_path:
            print(json.dumps(agent.speech_development.university_learning_path(
                args.university_track
            ), ensure_ascii=False, indent=2))
        if args.lifelong_knowledge_profile:
            print(json.dumps(agent.speech_development.lifelong_knowledge_profile(), ensure_ascii=False, indent=2))
        if args.lifelong_knowledge_stages:
            print(json.dumps(agent.speech_development.lifelong_knowledge_stages(), ensure_ascii=False, indent=2))
        if args.lifelong_knowledge_domains:
            print(json.dumps(agent.speech_development.lifelong_knowledge_domains(), ensure_ascii=False, indent=2))
        if args.lifelong_knowledge_units:
            print(json.dumps(agent.speech_development.lifelong_knowledge_units(
                stage=args.lifelong_knowledge_stage,
                domain=args.lifelong_knowledge_domain,
            ), ensure_ascii=False, indent=2))
        if args.lifelong_knowledge_unit:
            print(json.dumps(agent.speech_development.lifelong_knowledge_unit(
                args.lifelong_knowledge_unit
            ), ensure_ascii=False, indent=2))
        if args.lifelong_knowledge_path:
            print(json.dumps(agent.speech_development.lifelong_knowledge_path(
                args.lifelong_knowledge_domain
            ), ensure_ascii=False, indent=2))
        if args.memory_audit:
            print(json.dumps(agent.memory_audit_report(), ensure_ascii=False, indent=2))
        if args.learning_audit:
            print(json.dumps(agent.learning_audit_report(), ensure_ascii=False, indent=2))
        if args.growth_report:
            print(json.dumps(agent.development_report(), ensure_ascii=False, indent=2))
        if args.growth_plan:
            print(json.dumps(agent.development_learning_plan(), ensure_ascii=False, indent=2))
        if args.growth_review:
            print(json.dumps(agent.review_development_milestone(
                args.growth_review, args.growth_decision, reviewer=args.growth_reviewer,
                note=args.growth_note, evidence_refs=args.growth_evidence,
            ), ensure_ascii=False, indent=2))
        if args.graph_rebuild:
            print(json.dumps(agent.rebuild_retrieval_indexes(), ensure_ascii=False, indent=2))
        if args.graph_summary:
            conn = agent.store.index.conn
            node_counts = {
                str(row["node_type"]): int(row["count"])
                for row in conn.execute(
                    "SELECT node_type,COUNT(*) AS count FROM graph_nodes GROUP BY node_type ORDER BY node_type"
                ).fetchall()
            }
            edge_counts = {
                str(row["rel_type"]): int(row["count"])
                for row in conn.execute(
                    "SELECT rel_type,COUNT(*) AS count FROM graph_edges GROUP BY rel_type ORDER BY rel_type"
                ).fetchall()
            }
            verification_counts = {
                ("verified" if int(row["verified"]) else "unverified"): int(row["count"])
                for row in conn.execute(
                    "SELECT verified,COUNT(*) AS count FROM graph_edges GROUP BY verified ORDER BY verified"
                ).fetchall()
            }
            print(json.dumps({
                "version": "moc.graph-summary.v1",
                "node_count": sum(node_counts.values()),
                "edge_count": sum(edge_counts.values()),
                "nodes_by_type": node_counts,
                "edges_by_relationship": edge_counts,
                "edges_by_verification": verification_counts,
                "policy": "read_only_summary_no_graph_mutation",
            }, ensure_ascii=False, indent=2))
        if args.graph_audit:
            print(json.dumps(agent.store.index.graph_integrity_report(), ensure_ascii=False, indent=2))
        if args.graph_export_nodes is not None:
            rows = agent.store.index.conn.execute(
                "SELECT node_id,node_type,display_name FROM graph_nodes ORDER BY node_type,node_id"
            ).fetchall()
            destination = args.graph_export_nodes.expanduser()
            destination.parent.mkdir(parents=True, exist_ok=True)
            payload = {
                "version": "moc.graph-nodes.v1",
                "node_count": len(rows),
                "policy": "read_only_export",
                "items": [dict(row) for row in rows],
            }
            destination.write_text(
                json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            print(json.dumps({
                "path": str(destination), "node_count": len(rows),
                "version": payload["version"], "encoding": "UTF-8",
            }, ensure_ascii=False, indent=2))
        if args.graph_export_edges is not None:
            rows = agent.store.index.conn.execute(
                """SELECT edge_id,src_type,src_id,dst_type,dst_id,rel_type,
                          weight,evidence_note,verified
                   FROM graph_edges ORDER BY src_id,rel_type,dst_id,edge_id"""
            ).fetchall()
            destination = args.graph_export_edges.expanduser()
            destination.parent.mkdir(parents=True, exist_ok=True)
            payload = {
                "version": "moc.graph-edges.v1",
                "edge_count": len(rows),
                "policy": "read_only_export_verified_flag_preserved",
                "items": [dict(row) for row in rows],
            }
            destination.write_text(
                json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            print(json.dumps({
                "path": str(destination), "edge_count": len(rows),
                "version": payload["version"], "encoding": "UTF-8",
            }, ensure_ascii=False, indent=2))
        if args.graph_export_unverified is not None:
            queue = agent.store.index.unverified_edges_review_queue()
            destination = args.graph_export_unverified.expanduser()
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_text(
                json.dumps({
                    "version": "moc.graph-unverified-review.v1",
                    "review_queue_count": len(queue),
                    "policy": "read_only_export_no_automatic_verification",
                    "items": queue,
                }, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            print(json.dumps({
                "path": str(destination),
                "review_queue_count": len(queue),
                "policy": "read_only_export_no_automatic_verification",
            }, ensure_ascii=False, indent=2))
        if args.system_graph_rebuild:
            print(json.dumps(agent.rebuild_system_graph(args.repository_root),
                             ensure_ascii=False, indent=2))
        if args.system_graph_summary:
            print(json.dumps(agent.system_graph_summary(), ensure_ascii=False, indent=2))
        if args.system_graph_audit:
            print(json.dumps({
                "coverage": agent.system_graph.audit_repository_coverage(args.repository_root),
                "graph": agent.system_graph.integrity_report(),
                "body_state": agent.body_report()["state"],
            }, ensure_ascii=False, indent=2))
        if args.system_graph_route is not None:
            print(json.dumps(agent.system_graph_route(
                args.system_graph_route,
                start_id=args.system_graph_start,
                max_hops=args.system_graph_max_hops,
            ), ensure_ascii=False, indent=2))
        if args.system_graph_export is not None:
            print(json.dumps(agent.export_system_graph(args.system_graph_export, "all"),
                             ensure_ascii=False, indent=2))
        if args.system_graph_export_nodes is not None:
            print(json.dumps(agent.export_system_graph(args.system_graph_export_nodes, "nodes"),
                             ensure_ascii=False, indent=2))
        if args.system_graph_export_edges is not None:
            print(json.dumps(agent.export_system_graph(args.system_graph_export_edges, "edges"),
                             ensure_ascii=False, indent=2))
        if args.cognitive_graph_rebuild:
            print(json.dumps(agent.rebuild_cognitive_graph(), ensure_ascii=False, indent=2))
        if args.cognitive_graph_summary:
            print(json.dumps(agent.cognitive_graph_summary(), ensure_ascii=False, indent=2))
        if args.cognitive_graph_export is not None:
            print(json.dumps(agent.export_cognitive_graph(args.cognitive_graph_export),
                             ensure_ascii=False, indent=2))
        if args.cognitive_graph_query is not None:
            print(json.dumps(agent.cognitive_graph_retrieve(
                args.cognitive_graph_query, domains=args.cognitive_graph_domain or None,
                include_unverified=args.cognitive_graph_include_unverified,
            ), ensure_ascii=False, indent=2))
        if args.cognitive_graph_audit:
            print(json.dumps(agent.cognitive_graph_audit(), ensure_ascii=False, indent=2))
        if args.cognitive_graph_path is not None:
            print(json.dumps(agent.cognitive_graph_trace_path(
                args.cognitive_graph_path[0], args.cognitive_graph_path[1],
                include_unverified=args.cognitive_graph_include_unverified,
            ), ensure_ascii=False, indent=2))
        if args.cognitive_graph_prerequisites is not None:
            print(json.dumps(agent.cognitive_graph_prerequisites(
                args.cognitive_graph_prerequisites,
            ), ensure_ascii=False, indent=2))
        if args.cognitive_graph_contradictions:
            print(json.dumps(agent.cognitive_graph_contradictions(
                include_unverified=True,
            ), ensure_ascii=False, indent=2))
        if args.feedback_audit:
            print(json.dumps(agent.store.feedback_audit_report(), ensure_ascii=False, indent=2))
        if args.source_conflict_audit:
            print(json.dumps(agent.store.source_conflict_audit_report(), ensure_ascii=False, indent=2))
        if (args.cognitive_orchestrator_manifest or args.reflect_repository or args.graph_rebuild or args.graph_summary or args.graph_audit
                or args.graph_export_nodes is not None or args.graph_export_edges is not None
                or args.graph_export_unverified is not None
                or args.system_graph_rebuild or args.system_graph_summary or args.system_graph_audit
                or args.system_graph_export is not None
                or args.system_graph_export_nodes is not None
                or args.system_graph_export_edges is not None
                or args.feedback_audit or args.source_conflict_audit
                or args.preschool_profile or args.preschool_stages or args.preschool_areas
                or args.preschool_lessons or args.preschool_lesson or args.preschool_check
                or args.primary_profile or args.primary_grades or args.primary_subjects
                or args.primary_units or args.primary_unit or args.primary_check
                or args.lower_secondary_profile or args.lower_secondary_grades
                or args.lower_secondary_subjects or args.lower_secondary_units
                or args.lower_secondary_unit or args.lower_secondary_check
                or args.upper_secondary_profile or args.upper_secondary_grades
                or args.upper_secondary_subjects or args.upper_secondary_units
                or args.upper_secondary_unit or args.upper_secondary_plan
                or args.university_profile or args.university_years or args.university_tracks
                or args.university_units or args.university_unit or args.university_learning_path
                or args.lifelong_knowledge_profile or args.lifelong_knowledge_stages
                or args.lifelong_knowledge_domains or args.lifelong_knowledge_units
                or args.lifelong_knowledge_unit or args.lifelong_knowledge_path
                or args.self_model or args.memory_audit or args.learning_audit
                or args.growth_report or args.growth_plan or args.growth_review):
            return 0
        if args.evaluate_datahub_ablation:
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
            if not cases:
                raise ValueError("DataHub ablation requires at least one labelled case")

            # Snapshot the same already-ingested SQLite corpus before either run.
            # Each run gets independent conversation turns and identical labels.
            with tempfile.TemporaryDirectory(prefix="moc-datahub-ablation-") as tmp:
                disabled_db = Path(tmp) / "datahub-disabled.sqlite3"
                with sqlite3.connect(str(disabled_db)) as destination:
                    agent.store.db.backup(destination)
                snapshot_digest = hashlib.sha256(disabled_db.read_bytes()).hexdigest()

                ablated_agent = MocLocalAgent(
                    disabled_db, datahub_ablation=True
                )
                try:
                    def make_benchmark_search(target_agent):
                        def search(query: str):
                            return target_agent.unified_search(query)

                        def prepare_case(case):
                            for seed in case.get("context_seed", []):
                                if not isinstance(seed, dict):
                                    raise ValueError("context_seed entries must be JSON objects")
                                target_agent.store.db.execute(
                                    "INSERT INTO turns(query,answer,intent,evidence_ids) VALUES(?,?,?,?)",
                                    (
                                        str(seed.get("query") or ""),
                                        str(seed.get("answer") or ""),
                                        str(seed.get("intent") or ""),
                                        json.dumps(seed.get("evidence_ids", []), ensure_ascii=False),
                                    ),
                                )
                            if case.get("context_seed"):
                                target_agent.store.db.commit()

                        search.prepare_case = prepare_case
                        return search

                    enabled_report = evaluate_retrieval(
                        make_benchmark_search(agent), cases
                    )
                    disabled_report = evaluate_retrieval(
                        make_benchmark_search(ablated_agent), cases
                    )
                finally:
                    ablated_agent.close()

            if enabled_report["case_count"] != disabled_report["case_count"]:
                raise RuntimeError("DataHub ablation runs did not evaluate the same case count")
            enabled_queries = [case["query"] for case in enabled_report["cases"]]
            disabled_queries = [case["query"] for case in disabled_report["cases"]]
            if enabled_queries != disabled_queries:
                raise RuntimeError("DataHub ablation query order differs between paired runs")
            if enabled_report["datahub_policy"] != "mandatory_on":
                raise RuntimeError("Baseline DataHub run was not fully enabled")
            if disabled_report["datahub_policy"] != "controlled_off":
                raise RuntimeError("Ablation run did not fully disable the metadata lane")

            metric_keys = (
                "recall@1", "recall@3", "record_recall@1", "record_recall@3",
                "work_recall@1", "work_recall@3", "precision@1", "precision@3",
                "answer_evidence_accuracy@1", "answer_evidence_accuracy@3",
                "abstention_accuracy", "false_positive_rate", "mean_latency_ms",
            )
            paired_deltas = {}
            for key in metric_keys:
                on_value = enabled_report["metrics"].get(key)
                off_value = disabled_report["metrics"].get(key)
                paired_deltas[key] = (
                    round(on_value - off_value, 8)
                    if isinstance(on_value, (int, float)) and isinstance(off_value, (int, float))
                    else None
                )

            print(json.dumps({
                "version": "moc.datahub-ablation.v1",
                "mode": "controlled_ci_only",
                "benchmark_case_count": len(cases),
                "corpus_snapshot_sha256": snapshot_digest,
                "label_policy": "inherits supplied fixture; a seed fixture is diagnostic only and is not promoted to human-reviewed ground truth",
                "datahub_enabled": enabled_report,
                "datahub_disabled": disabled_report,
                "paired_delta_enabled_minus_disabled": paired_deltas,
                "interpretation": "paired diagnostic only; no claim of corpus-wide retrieval quality without independently reviewed labels",
            }, ensure_ascii=False, indent=2))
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
            print(json.dumps(agent.ask(args.once).to_public_dict(), ensure_ascii=False, indent=2))
            return 0
        if not args.ingest and not args.ingest_all and not args.ingest_repository and not args.body_sync and not args.stats and not args.self_model and not args.vietnamese_writing_profile and args.vietnamese_writing_review is None and args.vietnamese_writing_prepare is None and not args.vietnamese_writing_lessons and not args.vietnamese_writing_lesson and not args.memory_audit and not args.learning_audit and not args.growth_report and not args.growth_plan and not args.growth_review and not args.graph_rebuild and not args.graph_summary and not args.graph_audit and args.graph_export_nodes is None and args.graph_export_edges is None and args.graph_export_unverified is None:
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
                    if command[0].lower() == "/speech":
                        print(json.dumps(agent.speech_lesson(), ensure_ascii=False, indent=2))
                        continue
                    if command[0].lower() == "/speech-practice":
                        if len(command) < 3 or "|" not in command[2]:
                            print(json.dumps({
                                "error": "Cú pháp: /speech-practice <cụm mẫu> | <phần luyện>"
                            }, ensure_ascii=False))
                            continue
                        expected, submitted = command[2].split("|", 1)
                        print(json.dumps(
                            agent.check_speech_practice(expected.strip(), submitted.strip()),
                            ensure_ascii=False, indent=2
                        ))
                        continue
                    if command[0].lower() == "/stats":
                        print(json.dumps(agent.stats(), ensure_ascii=False))
                        continue
                    if command[0].lower() == "/self":
                        print(json.dumps(agent.self_model_report(), ensure_ascii=False, indent=2))
                        continue
                    if command[0].lower() == "/memory":
                        print(json.dumps(agent.memory_audit_report(), ensure_ascii=False, indent=2))
                        continue
                    if command[0].lower() == "/learning":
                        print(json.dumps(agent.learning_audit_report(), ensure_ascii=False, indent=2))
                        continue
                    if command[0].lower() == "/growth":
                        print(json.dumps(agent.development_report(), ensure_ascii=False, indent=2))
                        continue
                    if command[0].lower() == "/growth-plan":
                        print(json.dumps(agent.development_learning_plan(), ensure_ascii=False, indent=2))
                        continue
                    print(json.dumps(agent.ask(query).to_public_dict(), ensure_ascii=False))
                except (ValueError, OSError) as exc:
                    print(json.dumps({"error": str(exc)}, ensure_ascii=False))
        return 0
    finally:
        agent.close()


if __name__ == "__main__":
    raise SystemExit(main())
