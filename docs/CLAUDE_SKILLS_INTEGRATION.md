# Chuyển Claude-Skills thành năng lực nội tại của Mộc

## Mục tiêu kiến trúc

Claude-Skills là **nguồn mã để nghiên cứu và chuyển đổi**, không phải runtime của sản phẩm. Mộc không tải `SKILL.md`, không gọi một Claude-Skills runtime, không chuyển prompt bên ngoài cho mô hình để giả lập năng lực.

Quy tắc chuyển đổi:

1. Đọc mã nguồn, thuật toán, quy tắc, schema, ví dụ và test của từng Skill được chọn.
2. Chuyển logic có thể thực thi thành JavaScript thuộc Ngọc Thanh.
3. Skill trùng với năng lực hiện có phải được hợp nhất vào module hiện hữu; không tạo module hoặc registry trùng lặp.
4. Chỉ tạo năng lực mới khi chức năng thực sự khác biệt và có hợp đồng đầu vào/đầu ra rõ ràng.
5. Mộc vẫn là chủ sở hữu, cổng gọi và bộ điều phối duy nhất.
6. Mỗi phần chuyển đổi phải có test đúng, sai, biên, dữ liệu lỗi và regression.
7. Không tuyên bố một Skill đã hoạt động chỉ vì metadata hoặc tài liệu đã được nhập.

## Nguồn và phạm vi chọn lọc

- Nguồn: https://github.com/borghei/Claude-Skills
- Commit nguồn được ghim: `8af464db1719d78007b18bb60079f805ab857739`
- Phạm vi đã chọn để đánh giá/chuyển đổi: **91/411 Skills** thuộc 11 miền.
- 320 Skill còn lại bị loại khỏi phạm vi Mộc.
- `third_party/claude-skills/` chỉ là bản nguồn ghim để đối chiếu trong quá trình phát triển; không được tải vào runtime hoặc đóng gói lên GitHub Pages.
- Không đưa Python CLI, slash commands, CI workflows hoặc agent prompt vào runtime trình duyệt. Chỉ port logic cần thiết, đã rà soát bảo mật, sang code native.

## Đã chuyển thành code Mộc

### Accessibility Audit — từ `engineering/a11y-audit`

- Mã thực thi: `js/ai/native-skills/a11y-audit.js`; đăng ký trong `js/ai/skills-engine.js`.
- Skill ID nội bộ: `a11y-audit`; chủ quản: `MocAI`; năng lực nền: `practical-execution`.
- API: `auditAccessibility()`, `auditCssContrast()`, `checkColorContrast()`, `runAccessibilityAudit()`.
- API công khai: `MocAI.runNativeSkill("a11y-audit", input)`; metadata qua `MocAI.getNativeSkillInfo()`.
- Kiểm tra tĩnh: lang tài liệu, alt ảnh, cấp heading, nhãn form, tên liên kết chung chung, tabindex dương, một số landmark và cặp màu CSS.
- Bộ tính tương phản hỗ trợ màu hex và rgb(), so với ngưỡng WCAG AA/AAA cho chữ thường/chữ lớn.
- Đây là bản port JavaScript có giới hạn: không xử lý DOM runtime, cascade/inheritance/CSS variables/gradient/ảnh nền, không thay thế kiểm thử bàn phím/trình đọc màn hình và không tuyên bố WCAG conformance.
- Nguồn tham khảo: `engineering/a11y-audit` trong Claude-Skills; logic được triển khai lại theo hợp đồng Mộc, không thực thi Python CLI.

### Evidence calibration — hợp nhất một phần từ `research/dossier` và `research/litreview`

- Code hiện hữu được mở rộng: `calibrateEvidence()` trong `js/ai/skills-engine.js`.
- Bổ sung vào `calibrateEvidence()`: phân biệt nguồn độc lập/phụ thuộc/chưa rõ; nhóm nguồn cùng gốc; loại nguồn bị rút lại khỏi số đếm hỗ trợ; ghi nhận metadata chất lượng còn thiếu; cảnh báo khi tuyên bố quan trọng chưa có hai nguồn độc lập. Mộc gọi phần này qua `MocAI.runCoreCapability('evidence-calibration', input)`.
- Kết quả không chấm điểm nguồn và không tuyên bố sự thật đã được xác minh. Hai Skill này mới được hợp nhất một phần; toàn bộ quy trình tổng quan tài liệu/dossier chưa được port.

### Editorial Review — từ `marketing/copy-editing`

- Mã thực thi: `js/ai/skills-engine.js`
- Skill ID nội bộ của Mộc: `editorial-review`
- Năng lực chủ quản: `language`
- API: `reviewEditorialText()`, `runNativeSkill()`, `getNativeSkillInfo()`
- API qua Mộc: `MocAI.listNativeSkills()`, `MocAI.getNativeSkillInfo()`, `MocAI.runNativeSkill()`

Bản port hiện có các lượt rà soát xác định được bằng quy tắc: độ rõ câu/đoạn, tín hiệu nhất quán xưng hô, từ ngữ khái quát, mệnh đề tuyệt đối cần kiểm chứng và ma sát trong chỉ dẫn giao diện. Với văn bản văn học/học thuật, bỏ qua tối ưu chuyển đổi và gây áp lực cảm xúc. Đây là bộ rà soát heuristic, không tự chứng minh sự thật, không phát hiện tác giả AI và không tự viết lại văn bản.

## Native workflow toolkit — 6 Skills mới

Các Skill sau đã được đọc hướng dẫn nguồn, chuyển thành hàm JavaScript xác định và đăng ký vào Skill Engine:

| Nguồn | API native của Mộc | Phạm vi |
|---|---|---|
| `engineering/agent-harness` | `agent-transcript-evaluation` | Chấm transcript đã ghi, assertion, hồi quy, giới hạn độ trễ/chi phí; không gọi mô hình |
| `engineering/bug-diagnosis` | `bug-diagnosis-validation` | Kiểm tra triệu chứng, tái hiện, giả thuyết có thể bác bỏ, thí nghiệm và regression test |
| `engineering/changelog-generator` | `changelog-generation` | Conventional Commits, phát hiện breaking marker, gợi ý SemVer, changelog Markdown |
| `project-management/discovery/identify-assumptions` | `assumption-mapping` | Điểm rủi ro tác động × (1 − confidence), phân loại Test Now/Proceed/Investigate/Defer |
| `project-management/execution/dependency-map` | `dependency-mapping` | Topological layers, phát hiện dependency thiếu và chu trình |
| `workflow/skill-router` | `skill-intent-routing` | Xếp hạng từ khóa theo tên/tag/domain/mô tả; chỉ gợi ý, không tự kích hoạt |

- Mã triển khai: `js/ai/native-skills/workflow-toolkit.js`.
- Registry: `js/ai/skills-engine.js`.
- API thống nhất: `MocAI.runNativeSkill(skillId, input)`.
- Test: `tests/native-workflow-toolkit.test.mjs`.
- Các hàm là bộ xử lý xác định, có giới hạn dữ liệu đầu vào và nêu rõ giới hạn; không tự gọi shell, Python, mạng hoặc tác vụ có tác động ngoài.

### Discovery and delivery toolkit — 5 Skills mới

| Nguồn | API native | Chức năng đã port |
|---|---|---|
| `project-management/discovery/brainstorm-ideas` | `product-idea-ranking` | Xếp hạng ý tưởng theo 5 tiêu chí có dữ liệu đầu vào |
| `project-management/discovery/interview-synthesis` | `interview-evidence-synthesis` | Nhóm trích dẫn theo theme, số snippet/người tham gia và khoảng trống bằng chứng |
| `project-management/execution/post-mortem` | `blameless-postmortem` | Sắp timeline và kiểm tra action item có owner, tiêu chí nghiệm thu, hạn |
| `project-management/execution/release-notes` | `release-notes` | Phân loại thay đổi, nêu thiếu sót với breaking change |
| `project-management/execution/test-scenarios` | `test-scenario-audit` | Kiểm tra độ phủ nhóm happy/edge/error/empty/accessibility/security và P0 |

Mã dùng chung: `js/ai/native-skills/workflow-toolkit.js`; registry: `js/ai/skills-engine.js`; API thống nhất: `MocAI.runNativeSkill(skillId, input)`. Đây là các hàm xử lý có cấu trúc; phần sinh ý tưởng ngôn ngữ tự nhiên vẫn cần mô hình ngôn ngữ được kết nối.


## Nhóm vận hành và báo cáo tiến độ — Mộc Native

Đã bổ sung một năng lực vận hành riêng, không phải chỉ là Skill mô tả:

- Skill ID: `progress-reporting`
- Mã: `js/ai/native-skills/progress-reporting.js`
- Đăng ký: `js/ai/skills-engine.js`
- Kiểm thử: `tests/native-progress-reporting.test.mjs`
- API: `MocAI.runNativeSkill("progress-reporting", { action, ...input })`

### Các hành động

| Action | Mục đích |
|---|---|
| `start` | Ghi nhận nhiệm vụ, mục tiêu và danh sách bước |
| `updateStep` | Cập nhật bước đang làm/đã xong/bị chặn/thất bại |
| `addBlocker` | Ghi trở ngại, mức độ và người phụ trách |
| `resolveBlocker` | Ghi cách xử lý và đóng trở ngại |
| `verify` | Ghi kiểm chứng, kết quả, nguồn bằng chứng |
| `finish` | Chốt hoàn thành/thất bại/hủy |
| `get` | Xem chi tiết một nhiệm vụ |
| `report` | Tổng hợp trạng thái nhiều nhiệm vụ, tiến độ, bước còn lại và blocker |
| `clear` | Xóa bản ghi nhiệm vụ |

### Quy tắc báo cáo

1. Phần trăm tiến độ = số bước đã hoàn thành / tổng số bước được khai báo. Không tự ước lượng.
2. Không cho chốt `completed` nếu còn bước chưa xong, blocker chưa xử lý hoặc chưa có ít nhất một kiểm chứng đạt.
3. Báo cáo phân biệt `queued`, `in_progress`, `blocked`, `completed`, `failed`, `cancelled`.
4. Mỗi thay đổi được ghi thành sự kiện có thời điểm; báo cáo có thể kèm lịch sử.
5. Phân biệt kết quả đã xác minh với nội dung chỉ do người thực hiện tự khai báo.

### Giới hạn cần nói rõ

Tracker hiện lưu trong bộ nhớ phiên trang. Tải lại trang sẽ mất dữ liệu nếu host chưa xuất và lưu lại. Nó chỉ theo dõi tác vụ đã được đăng ký qua API này; chưa tự động gắn vào mọi luồng điều phối hiện hữu, mọi skill hoặc CI. Vì vậy, đây là nền tảng báo cáo native đã có mã và test, chưa phải hệ thống tự quan sát toàn bộ hoạt động của Mộc.

## Trạng thái thực tế

- Đã chọn: **91 Skills**.
- Đã chuyển thành native Mộc Skill độc lập: **13** (2 chuyển đổi trước đó + 6 trong workflow toolkit).
- Đã hợp nhất một phần vào năng lực hiện có: **2** (`research/dossier`, `research/litreview` → `evidence-calibration`).
- Còn chờ đọc, hợp nhất hoặc port: **76**.
- Tổng số source Skill đã có phần triển khai/merge: **15/91**; hai mục hợp nhất một phần chưa được tính là hoàn chỉnh.
- Claude-Skills runtime và static bundle: **không dùng trong sản phẩm**.
- Python CLI tools đã kích hoạt: **0**; không chạy mã Python tùy ý trong trình duyệt.
- Claude-Skills Agents độc lập đã port: **0**; Mộc vẫn là orchestrator duy nhất.
- Kết nối mô hình AI cục bộ: **chưa được xác nhận trong batch này**.

## Kế hoạch port theo cụm năng lực

| Nguồn Claude-Skills | Nơi hợp nhất trong Mộc |
|---|---|
| Copy editing, UX writing, editorial review | Skill Engine / language / literature |
| Dossier, literature review, research summarizer | knowledge / history / evidence synthesis |
| Data analyst, statistical analyst, survey analyzer | calculation / evidence calibration / data analysis |
| Learning workspace, study workflows | question answering / reading comprehension / learning |
| Knowledge ops, process mapping | knowledge / information management / coordination |
| Markdown review, document toolkits | presentation / document validation |
| Code review, bug diagnosis, QA, prompt engineering | Mộc platform engineering and test capabilities |
| Agent workflow and skill routing | MocAI orchestration; không tạo orchestrator thứ hai |

Bảng này là bản đồ chuyển đổi, không phải tuyên bố các nhóm đã hoàn thành.

## Giấy phép và ghi nhận

Nguồn kết hợp MIT và Commons Clause. Giữ thông báo bản quyền/giấy phép cho mọi đoạn mã được sao chép hoặc phái sinh đáng kể; rà soát điều kiện Commons Clause trước khi phân phối. Ưu tiên chuyển thuật toán và viết lại bằng JavaScript theo hợp đồng Mộc thay vì sao chép nguyên trạng các CLI/tool không phù hợp trình duyệt.

## Batch 3 — Project operations (2026-12-09)

Đã đọc hướng dẫn nguồn của ba Skill và chuyển các quy tắc kiểm tra có thể thực thi sang JavaScript nội tại:

| Skill nguồn | Skill ID Mộc | Mã thực thi | Phạm vi |
|---|---|---|---|
| `project-management/execution/status-update-generator` | `project-status-update` | `generateProjectStatusUpdate()` | Báo cáo Highlights / Blockers / Risks / Asks / What's Next; yêu cầu trạng thái R/Y/G được cung cấp tường minh; phát hiện watermelon status và trường dữ kiện thiếu |
| `project-management/execution/issue-triage` | `issue-triage-audit` | `auditIssueTriage()` | Kiểm tra state machine, transition, bug chưa tái hiện, brief bàn giao, duplicate và needs-info quá hạn |
| `project-management/execution/summarize-meeting` | `meeting-summary` | `summarizeMeeting()` | Chuẩn hóa ghi chú thành quyết định, action item, owner/ngày hạn và câu hỏi mở |

- Cả ba hàm được đặt trong `js/ai/native-skills/workflow-toolkit.js` và đăng ký trong `js/ai/skills-engine.js`.
- API gọi thống nhất: `MocAI.runNativeSkill(skillId, input)`.
- Kiểm thử mới: `tests/native-project-operations.test.mjs`.
- Các hàm không gọi Jira/Linear/GitHub, không cập nhật issue bên ngoài, không gửi báo cáo hoặc email. Meeting summary là bản nháp có cờ cần người dự họp rà soát.
- R/Y/G không được tự suy ra; dữ liệu thiếu được báo thành finding thay vì bịa.
- Các Python CLI của nguồn không được kích hoạt trong browser runtime.

Trạng thái danh mục sau batch:
- **16/91** source Skills có triển khai native hoàn chỉnh.
- **2/91** source Skills đang hợp nhất một phần vào evidence calibration.
- **73/91** source Skills còn chờ chuyển đổi.
- Tổng source Skills đã được xử lý ít nhất một phần: **18/91**; không tính 2 mục partial là hoàn thành.

## Batch 4 — Discovery and planning (2026-12-09)

Đã đọc hướng dẫn nguồn và chuyển các quy tắc kiểm tra sang JavaScript:

| Skill nguồn | Skill ID Mộc | Chức năng |
|---|---|---|
| `project-management/discovery/brainstorm-experiments` | `experiment-design` | Kiểm tra giả thuyết XYZ, ngưỡng pass, phân khúc, hành động, timebox, counter-metric, cỡ mẫu tối thiểu; gợi ý phương pháp thử |
| `project-management/discovery/plan-grilling` | `plan-decision-audit` | Kiểm tra dependency graph, câu hỏi ở frontier hiện tại, nguồn cho dữ kiện, recommendation, giả định được xác nhận và quyết định còn mở |
| Cùng nguồn `plan-grilling` | `workflow-spec-audit` | Kiểm tra workflow spec có trigger, actor, checkpoint, output destination, done criteria và không còn câu hỏi mở |

- Mã: `js/ai/native-skills/workflow-toolkit.js`; registry: `js/ai/skills-engine.js`.
- Test: `tests/native-discovery-planning.test.mjs`.
- `plan-grilling` là một source Skill với hai cổng kiểm tra nội tại, vì vậy chỉ tính một source Skill hoàn thành.
- Method matching của experiment là heuristic từ khóa; không tính statistical power, không chạy thử nghiệm và không kết nối analytics.
- Decision/workflow auditors kiểm tra cấu trúc dữ liệu, không chứng minh chất lượng quyết định hoặc khả năng vận hành thực tế.

Trạng thái sau batch:
- **18/91** source Skills native hoàn chỉnh.
- **0/91** partial merge.
- **71/91** còn chờ.
- Tổng source Skills đã xử lý ít nhất một phần: **20/91**.

## Batch 5 — AI engineering and code-quality tools (2026-12-09)

Đã chuyển 7 Skill nguồn; 6 đăng ký API native mới và một Skill hợp nhất vào chức năng dependency mapper hiện hữu.

| Skill nguồn | Đích native Mộc | Chức năng / ranh giới |
|---|---|---|
| `engineering/agent-designer` | `agent-system-design` | Blueprint hệ thống theo một Mộc orchestrator; các vai trò chuyên môn là capability, không sinh agent độc lập |
| `engineering/agent-protocol` | `tool-protocol-schema` | Sinh MCP tool schema, OpenAI function schema và A2A Agent Card có URL/version hợp lệ |
| `engineering/agent-workflow-designer` | Hợp nhất vào `dependency-mapping` | DAG, pattern, retry/timeout/idempotency gates; không dựng swarm hoặc worker runtime |
| `engineering/agentic-evaluation-framework` | `agent-evaluation` | Weighted rubric, pairwise ranking từ điểm người chấm, tỷ lệ đồng thuận đơn giản |
| `engineering/ai-security` | `ai-security-audit` | Static pattern scan trên nội dung file/prompt/tool; không thay thế AST, dataflow hay pentest |
| `engineering/code-reviewer` | `code-review-precheck` | Heuristic review các dòng thêm trong unified diff; không thay thế review logic/spec |
| `engineering/focused-fix` | `focused-fix-scope` | Kiểm tra phạm vi file/dòng, allowlist và regression-test gate; không tự sửa code |

Implementation: `js/ai/native-skills/workflow-toolkit.js`; registry: `js/ai/skills-engine.js`; tests: `tests/native-agent-engineering.test.mjs`.

Sau batch:
- **25/91** source Skills native hoàn chỉnh theo phạm vi chuyển đổi đã ghi.
- **0/91** partial merge.
- **64/91** còn chờ.
- `agent-workflow-designer` chia sẻ native ID `dependency-mapping`; không nhân đôi registry.
- Tổng registry native có **26** mục vì bao gồm hai năng lực nội bộ Mộc không thuộc 91 source Skills (`workflow-spec-audit`, `progress-reporting`).

Giới hạn: các bộ quét và evaluator là deterministic/heuristic. Chúng không khởi chạy agent, không gọi LLM judge, không chạy lệnh shell và không kết nối dịch vụ tracker hay security scanner bên ngoài.

## Batch 6 — Platform operations, analysis and governance (2026-12-09)

Đã chuyển thêm 8 Skill nguồn thành JavaScript native:

| Skill nguồn | Skill ID Mộc | Chức năng |
|---|---|---|
| `engineering/ci-cd-pipeline-builder` | `pipeline-audit` | Quét text pipeline cho mutable action ref, secret, quyền quá rộng, timeout và production gate |
| `engineering/dependency-auditor` | `dependency-inventory-audit` | Kiểm tra inventory, license family và khoảng cách SemVer |
| `engineering/performance-profiler` | `performance-analysis` | So sánh benchmark, p95/p99 endpoint, N+1 signal và resource trend |
| `engineering/playwright-pro` | `playwright-report-audit` | Tổng hợp Playwright JSON report, flaky/failed tests và độ phủ flow |
| `engineering/prompt-governance` | `prompt-governance-audit` | Pattern audit prompt theo injection, safety, bias, quality |
| `engineering/spec-driven-workflow` | `spec-requirements-audit` | Trích yêu cầu normative, baseline ID và trace coverage |
| `engineering/context-engine` | `context-budget-plan` | Ước lượng token và lập kế hoạch giữ/loại nội dung theo priority |
| `engineering/runbook-generator` | `runbook-audit` | Kiểm tra cấu trúc, VERIFY, rollback, escalation, credential marker và ngày xác minh |

Implementation: `js/ai/native-skills/workflow-toolkit.js`; registry: `js/ai/skills-engine.js`; test: `tests/native-operations-analysis.test.mjs`.

Giới hạn quan trọng:
- Pipeline linter là line-oriented, không thực thi CI.
- Dependency audit không tra cứu CVE live; vulnerability status luôn được ghi là chưa kiểm tra.
- Performance analyzer dùng benchmark/log/snapshot có sẵn; không chạy profiler hay load test.
- Playwright analyzer không mở browser; mapping flow dùng lexical match.
- Prompt auditor chỉ dò pattern; không đảm bảo prompt an toàn.
- Spec parser và context sizing là heuristic.
- Runbook auditor không chạy lệnh hay dry-run production.

Trạng thái sau batch:
- **33/91** native source Skills.
- **0/91** partial merge.
- **56/91** còn chờ.

## Batch 7 — Security, architecture, QA and engineering governance (2026-12-09)

Đã chuyển thêm 9 source Skills, trong đó các chức năng trùng được hợp nhất vào handler đã có:

| Skill nguồn | API native Mộc | Phạm vi |
|---|---|---|
| `engineering/security-audit` | `security-audit-ledger` | Kiểm định coverage ledger và trạng thái provenance của findings; không tự pentest |
| `engineering/senior-architect` | `architecture-review` | Cycle, fan-out, layer violation, Mermaid graph và ADR từ inventory |
| `engineering/senior-qa` + `engineering/tdd-guide` | `test-quality-audit` | Assertion, fixed sleeps, LCOV và cổng RED/GREEN/REFACTOR |
| `engineering/skill-security-auditor` | Mở rộng `ai-security-audit` | Thêm pattern hidden injection, obfuscation, inline install, unpinned dependency |
| `engineering/skill-tester` + `engineering/write-a-skill` | `skill-package-audit` | Frontmatter, activation description, tài liệu dài và collision |
| `engineering/tech-debt-tracker` | `technical-debt-plan` | Xếp hạng inventory theo cost-of-delay/WSJF/RICE, capacity plan |
| `engineering/tech-stack-evaluator` | `tech-stack-evaluation` | So sánh có trọng số, yêu cầu evidence và TCO 5 năm |

Mã thực thi: `js/ai/native-skills/workflow-toolkit.js`; registry: `js/ai/skills-engine.js`; test: `tests/native-architecture-qa-governance.test.mjs`.

Các phần này là deterministic/heuristic dựa trên dữ liệu đưa vào. Không có agent độc lập, LLM judge, CVE lookup live, AST parser toàn diện hoặc scan repo tự động.

## Batch 8 — Developer experience, data quality and documentation governance (2026-12-09)

Đã chuyển thêm 8 source Skills:

| Skill nguồn | Skill ID Mộc | Chức năng |
|---|---|---|
| `engineering/code-tour` | `code-tour` | Kiểm tra thứ tự tour, why-notes và anchor |
| `engineering/codebase-onboarding` | `codebase-onboarding` | Tạo onboarding draft, đánh dấu TODO cho thông tin thiếu |
| `engineering/data-quality-auditor` | `data-quality-audit` | Rule checks, freshness, schema drift |
| `engineering/deep-module-design` | `module-depth-analysis` | Heuristic module depth, pass-through/leaky, interface review |
| `engineering/design-auditor` | `design-system-audit` | Color tokens, unmanaged colors, contrast AA và image alt tĩnh |
| `engineering/doc-drift-detector` | `documentation-drift-audit` | Broken links, stale symbol candidates, ngày review |
| `engineering/domain-modeling` | `domain-glossary-audit` | Canonical term, banned alias, owner và ADR fields |
| `engineering/git-guardrails` | `git-command-safety` | Preflight kiểm tra lệnh Git nguy hiểm và protected branch |

Mã dùng chung: `js/ai/native-skills/workflow-toolkit.js`; registry: `js/ai/skills-engine.js`; test: `tests/native-developer-experience-data-governance.test.mjs`.

Ranh giới: functions dùng file inventory, rows, metrics, anchors và paths do caller cung cấp; không đọc filesystem, không cài Git hooks, không chạy lệnh Git, không kết nối warehouse, không AST parse hoặc render đầy đủ CSS cascade.

Trạng thái sau batch 8:
- **50/91** source Skills native hoàn chỉnh.
- **0/91** partial merge.
- **39/91** còn chờ chuyển đổi.
- Có **48** native Skill registry entries; số này thấp hơn source count do các source Skills được hợp nhất vào cùng handlers, đồng thời có các Skill nội bộ Mộc ngoài danh sách 91.

## Batch 9 — PR, prompt, QA, RAG, release and product planning (2026-12-09)

Đã chuyển thêm 10 source Skills; các chức năng gần nhau được hợp nhất vào handler hiện hữu:

| Skill nguồn | API native Mộc | Phạm vi |
|---|---|---|
| `engineering/interface-refinement` | `interface-refinement-audit` | Static UI patterns, scope boundaries, preserve list và verification plan |
| `engineering/pr-description-writer` | `pr-description` | Tạo PR body, suy loại merge-risk từ diff/path và yêu cầu rollback khi một chiều |
| `engineering/pr-review-expert` | `pr-review-analysis` | Blast radius từ graph đầu vào, diff pattern và contract/test deltas |
| `engineering/prompt-engineer-toolkit` | Mở rộng `prompt-governance-audit` | So prompt versions, phát hiện constraint/format bị rơi, chấm recorded output suite |
| `engineering/qa-browser-automation` | Mở rộng `playwright-report-audit` | Nhận visual-diff metrics, findings và saved HTML để audit tĩnh |
| `engineering/rag-architect` | `rag-pipeline-design` | Blueprint chunking/retrieval/grounding, eval cases và capacity estimate |
| `engineering/release-manager` | `release-management` | Conventional Commits, SemVer, release gates, rollback và communication owner |
| `project-management/execution/roadmap-communication` | `roadmap-communication` | Internal/executive/customer variants và policy ngày hứa |
| `project-management/execution/story-mapping` | `story-map` | Journey backbone, story body, walking-skeleton checks |
| `product-team/agile-product-owner` | `agile-product-owner` | User story, INVEST, Given-When-Then, story sizing và sprint capacity |

Implementation và registry: `js/ai/native-skills/workflow-toolkit.js`, `js/ai/skills-engine.js`.
Regression suite: `tests/native-pr-rag-release-product.test.mjs`.

Ranh giới: PR analyzers không tạo PR; prompt evaluator dùng output đã ghi, không gọi model; browser QA không khởi chạy browser/screenshot engine; RAG là blueprint, không tạo embeddings/vector index; release planner không tag/deploy; roadmap/product planning dùng dữ kiện do caller cung cấp.

Trạng thái sau batch:
- **60/91** source Skills native hoàn chỉnh.
- **0/91** partial merge.
- **29/91** còn chờ chuyển đổi.
- **56** native registry entries, bao gồm hai chức năng nội bộ Mộc ngoài 91 và các Skill-source merge vào handler hiện hữu.

## Batch 10 — Product design, UX research and product strategy (2026-12-09)

Đã chuyển 11 Skill nguồn thành JavaScript native; những phần trùng lặp được nhập vào handler hiện có.

| Skill nguồn | API native Mộc | Phạm vi |
|---|---|---|
| `product-team/design-direction` | `design-direction-spec` | Đề xuất direction, palette, typography, motion và chart theo brief; tính contrast từ màu hex |
| `product-team/design-system-lead` + `product-team/ui-design-system` | `design-token-system` | Sinh primitive/semantic/component tokens và CSS foundation; không phải full design compiler |
| `product-team/product-designer` + `product-team/ux-researcher-designer` | `user-research-design` | Persona từ dữ liệu tham gia, journey có evidence, SUS và usability task metrics |
| `product-team/product-manager-toolkit` | `product-management-toolkit` | RICE, capacity planning, interview-question lint và PRD completeness |
| `product-team/product-strategist` | `product-strategy-audit` | OKR/KR linkage, PESTEL evidence, kiểm tra TAM/SAM/SOM |
| `product-team/research-summarizer` | Hợp nhất vào `interview-evidence-synthesis` | Grade insight keep/refine/demote từ source counts, segment coverage, disconfirming evidence và bias review |
| `product-team/roadmap-communicator` | Hợp nhất vào `roadmap-communication` | Dùng chung audience variants, không tạo registry trùng |
| `product-team/spec-to-repo` | `spec-to-repo-plan` | Phân rã capability thành tickets, dependency waves, branch audit và PR scope |
| `product-team/ux-writing` | `ux-copy-audit` | Rà soát blame, CTA mơ hồ, error recovery, empty state, glossary, casing và translation budget |

Implementation: `js/ai/native-skills/workflow-toolkit.js`; registry: `js/ai/skills-engine.js`.
Regression tests: `tests/native-product-design-research.test.mjs`.

### Conversion counts
- **73/91** source Skills native hoàn chỉnh.
- **0/91** partial merge.
- **18/91** còn chờ.
- Native registry: **63** entries (bao gồm internal utilities; 11 source Skills có 7 registry IDs mới do các nguồn overlap được gộp).

### Giới hạn
- Design output là bản đề xuất tạo bằng quy tắc màu và style presets; cần designer review và test giao diện thực tế.
- Personas chỉ tổng hợp dữ liệu được cung cấp và dẫn lại participant IDs; không tự suy diễn demographic.
- Journey emotion và usability observations do caller nhập; SUS được tính từ 10 câu trả lời thô.
- RICE, OKR, TAM/SAM/SOM và PESTEL dùng input/evidence do caller cung cấp; không có nghiên cứu thị trường live.
- Spec-to-repo không tạo issue/branch/PR.
- UX copy audit quét string literal trích được, không thay thế AST parser cho mọi framework.


## Batch 11 — Merge research skills into one evidence workbench (2026-12-09)

Đã hoàn tất hợp nhất hai source Skills còn được ghi nhận là partial:
- `research/dossier` → chế độ `dossier` của `evidence-research-workbench`.
- `research/litreview` → chế độ `literature-review` của cùng workbench.

Thay đổi:
- Một native registry entry duy nhất: `evidence-research-workbench`.
- Ba chế độ: `dossier`, `literature-review`, `combined`.
- Giữ tương thích ngược hai ID `research-dossier` và `literature-review` qua alias; caller cũ không phải đổi ngay.
- Giữ nguyên các hàm chuyên biệt và kiểm định nguồn hiện có; không gộp mất logic dossier hoặc literature review.
- Cập nhật capability catalog để cả hai source Skills trỏ về cùng implementation.
- Thêm regression test cho registry duy nhất, hai alias và chế độ kết hợp.

Counts sau hợp nhất: **73/91 native hoàn chỉnh / 0 partial / 18 pending**. Registry native sau hợp nhất có **81** định nghĩa; hai ID cũ là alias nên không tạo mục registry trùng. Hợp nhất mã không có nghĩa là live research, tìm kiếm bài báo hoặc kiểm chứng độc lập được kích hoạt; các giới hạn đầu vào vẫn giữ nguyên.


## Batch 12 — Canonicalize every duplicate Skill mapping (2026-12-09)

Đã chuẩn hóa toàn bộ mapping trùng trong 91 source Skills:
- 79 canonical native handlers cho 91 source Skills.
- 12 nhóm hợp nhất; 12 source mappings dư được gộp vào handler chuẩn.
- Giữ nguyên 91 source records, source paths, provenance và mô tả nguồn trong index.
- Hai source Skills `research/dossier` và `research/litreview` cùng trỏ về `evidence-research-workbench`; API cũ `research-dossier` và `literature-review` vẫn là alias tương thích với mode riêng.
- Registry/catalog chỉ liệt kê một implementation cho mỗi native Skill ID; không tạo handler trùng.
- Cập nhật integration test để kiểm tra 79 ID chuẩn, 12 merge groups và 91 source records.

Các nhóm hợp nhất: dependency mapping; AI security audit; design-system audit; Playwright report audit; prompt governance; test quality; skill package audit; interview evidence synthesis; roadmap communication; design-token system; user-research design; evidence research workbench.

Phạm vi xác nhận: hợp nhất mapping và implementation ownership trong mã nguồn; không tuyên bố các giới hạn heuristic của từng handler đã được loại bỏ. CI/regression cần chạy sau commit để xác nhận runtime.


### CI verification follow-up — Batch 12

Trên commit `f04b957617af1a934fc6c581bc4a6ace443e8980`:
- Browser E2E: **success** (run 353).
- Data validation: **success** (run 3118).
- JavaScript regression: **849 passed / 2 failed / 851 total**. Hai lỗi còn lại thuộc các hợp đồng poem reflection và standalone poem analysis đã tồn tại trước batch hợp nhất Skills; không nằm trong 12 nhóm Skill được hợp nhất.
- Kiểm tra cú pháp và relative imports hoàn tất trước bước regression.
- Deployment bị hủy do concurrency; chưa xác nhận deploy mới từ batch này.

Các kiểm tra migration riêng đã xác nhận 91 source records ánh xạ tới 79 canonical IDs; catalog và index có cùng tập ID, 12 merge groups, 0 partial và 0 pending.


## Batch 13 — Activate source-path compatibility for all duplicate Skills (2026-12-09)

Đã bổ sung lớp alias tương thích ngay trong Skill Engine để mọi source path thuộc 12 nhóm trùng đều gọi được canonical native handler, thay vì chỉ được ghi nhận trong catalog.

- 12 nhóm / 24 source paths được ánh xạ về 12 canonical native IDs.
- `research/dossier` và `research/litreview` tiếp tục giữ mode riêng (`dossier`, `literature-review`) trên `evidence-research-workbench`.
- Hai alias cũ `research-dossier` và `literature-review` vẫn được giữ để không phá caller hiện hữu.
- Các alias chỉ định tuyến vào handler JavaScript đã đăng ký; không tải Skill bên ngoài, không bật Python CLI, không tạo agent/orchestrator thứ hai.
- Mã: `js/ai/skills-engine.js`.
- Regression: `tests/moc-claude-skills-import.test.mjs` kiểm tra đủ 12 nhóm và 24 source paths.

**Phân biệt trạng thái:** 79 canonical handlers đã được đăng ký trong Skill Engine; 24 source-path aliases là đường gọi tương thích, không phải 24 implementation mới. `runtimeLoaderEnabled=false` và `staticBundleEnabled=false` vẫn là chủ đích bảo mật: Mộc chạy mã native đã kiểm duyệt, không nạp runtime Skill từ thư viện ngoài. Việc xác nhận toàn bộ regression vẫn phụ thuộc kết quả CI của commit triển khai.


## Batch 14 — Reconcile and verify all selected Skills as native JavaScript (2026-12-09)

Đối chiếu lại trạng thái thực tế trên `main` thay vì dùng số liệu lịch sử của Batch 10/11:

- Danh sách đã chọn gồm **91/91 source Skills**; tất cả đều có `nativeSkillId`, implementation path trong `js/ai/` và ánh xạ tới handler đã đăng ký.
- 91 source Skills quy về **79 canonical native handlers**; 12 nhóm trùng được hợp nhất, không tạo handler lặp.
- Đã sửa metadata còn thiếu của `marketing/copy-editing`: `editorial-review` đã có implementation `reviewEditorialText()` trong `js/ai/skills-engine.js`, nay được đánh dấu `portStatus: complete` và `runtimeExecution: native-js`.
- Thêm regression invariant để kiểm tra đủ 91 source records, 79 native IDs, implementation files tồn tại, mọi ID có trong SkillEngine và Mộc truy xuất được handler; thêm smoke test cho `editorial-review`.
- Số liệu **73/91 và 18 pending** ở Batch 10/11 là trạng thái lịch sử, không còn là trạng thái hiện tại. Index hiện ghi 91 native implemented, 0 pending và 0 partial.
- Trong inventory upstream 411 Skills, **320 Skills vẫn nằm ngoài selection đã duyệt**; batch này không tự ý mở rộng phạm vi sang 320 Skills đó.

Phạm vi kiểm chứng: xác nhận chuyển mã/đăng ký JavaScript và khả năng truy xuất handler. Không đồng nghĩa mọi Skill đạt feature parity tuyệt đối với toàn bộ Python scripts/upstream assets; giới hạn heuristic, đầu vào caller-supplied và chức năng không có filesystem/browser/model runtime vẫn được ghi nhận theo từng handler. Không bật external Skill loader hay Python execution trong runtime.
