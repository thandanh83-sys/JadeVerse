"""Self-contained interactive 3D viewer for Mộc's System Graph.

Uses only Python's standard library and browser Canvas 2D. Coordinates are
three-dimensional and projected with perspective; no external JS/CDN is used.
"""
from __future__ import annotations

import json
from pathlib import Path
import sqlite3
from typing import Any


def _json_for_script(value: Any) -> str:
    # Prevent embedded data from closing the script element.
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def _build_moc_intelligence_graph(repository_root: str | Path) -> dict[str, Any]:
    """Build a truthful intelligence view from the canonical catalog and runtime registry."""
    root = Path(repository_root).expanduser().resolve()
    catalog_path = root / "data/ai/capability-catalog.json"
    skills_path = root / "data/ai/claude-skills-index.json"
    registry_path = root / "js/ai/capabilities/index.js"
    missing = [str(path.relative_to(root)) for path in (catalog_path, skills_path, registry_path) if not path.is_file()]
    if missing:
        return {"nodes": [], "edges": [], "status": "incomplete", "missing_sources": missing,
                "counts": {"stages": 0, "capabilities": 0, "skills": 0}}

    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    skill_index = json.loads(skills_path.read_text(encoding="utf-8"))
    registry_source = registry_path.read_text(encoding="utf-8")
    import re

    match = re.search(r"const moduleMap = Object\.freeze\(\{(.*?)\n\}\);", registry_source, re.S)
    if not match:
        raise ValueError("Cannot parse canonical MocCapabilityMap from js/ai/capabilities/index.js")
    capability_map = dict(re.findall(r"^\s*['\"]([^'\"]+)['\"]\s*:\s*(\w+)", match.group(1), re.M))
    capability_ids = list(capability_map)
    imported_modules = dict(re.findall(
        r"import\s+\{\s*(\w+)\s*\}\s+from\s+['\"](\./[^'\"]+)['\"]",
        registry_source,
    ))
    declared_ids = {
        str(item.get("id")) for item in catalog.get("currentNgocThanhCapabilities", [])
        if isinstance(item, dict) and item.get("id")
    }
    if len(capability_ids) != len(set(capability_ids)):
        raise ValueError("Duplicate capability IDs in canonical runtime registry")

    stages = [
        ("input", "Tầng 1 · Tiếp nhận & NLP", "input", "#a855f7",
         ["js/ai/smart-input-parser.js", "js/ai/input-understanding.js", "js/ai/nlp/entity-extractor.js"]),
        ("router", "Tầng 2 · Điều phối Mộc", "router", "#70d6c2",
         ["js/ai/moc-master.js", "moc/agent/cognitive_orchestrator.py", "moc/agent/local_agent.py"]),
        ("rag", "Tầng 3 · RAG & DataHub", "rag", "#f59e0b",
         ["js/runtime/rag-engine.js", "js/network/data-hub.js", "moc/agent/unified_retrieval.py"]),
        ("core", "Tầng 4 · Năng lực native", "core", "#06b6d4",
         ["js/ai/capabilities/index.js"]),
        ("skills", "Tầng 5 · Skills & kiểm soát", "skills", "#f43f5e",
         ["data/ai/claude-skills-index.json", "js/ai/native-skills/", "moc/agent/security.py", "moc/agent/security_skills/"]),
        ("output", "Tầng 6 · Kiểm định, đầu ra & trí nhớ", "output", "#10b981",
         ["js/ai/output-ai.js", "js/ai/memory-engine.js", "moc/agent/evidence_validation.py"]),
    ]
    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []

    def add_node(node_id: str, node_type: str, label: str, properties: dict[str, Any]) -> None:
        nodes.append({"id": node_id, "type": node_type, "label": label,
                      "properties": properties, "graph_mode": "moc-intelligence"})

    def add_edge(source: str, target: str, relation: str, properties: dict[str, Any] | None = None) -> None:
        edges.append({"src_id": source, "dst_id": target, "relation": relation,
                      "properties": properties or {}})

    for stage_id, label, key, color, sources in stages:
        add_node("stage:" + stage_id, "moc_stage", label, {
            "stage": key, "color": color, "source_paths": sources,
            "source_checks": [{"path": path, "exists": (root / path).exists()} for path in sources],
            "status": "architecture-declared",
        })
    add_node("orchestrator:moc", "moc_orchestrator", "Mộc Orchestrator", {
        "owner": "Mộc", "runtime": "moc/agent/cognitive_orchestrator.py",
        "browser_adapter": "js/ai/moc-master.js", "status": "canonical-coordinator",
    })
    for left, right in zip(stages, stages[1:]):
        if left[0] == "router":
            add_edge("stage:router", "orchestrator:moc", "dispatches_through")
            add_edge("orchestrator:moc", "stage:rag", "routes_to_retrieval")
        else:
            add_edge("stage:" + left[0], "stage:" + right[0], "execution_order",
                     {"order": stages.index(right) + 1, "kind": "declared_pipeline"})

    catalog_by_id = {
        str(item.get("id")): item for item in catalog.get("currentNgocThanhCapabilities", [])
        if isinstance(item, dict) and item.get("id")
    }
    for capability_id in capability_ids:
        declaration = catalog_by_id.get(capability_id, {})
        capability_node = "capability:" + capability_id
        add_node(capability_node, "moc_capability",
                 str(declaration.get("name") or capability_id.replace("-", " ").title()), {
                     "id": capability_id,
                     "runtime_registered": True,
                     "catalog_declared": capability_id in declared_ids,
                     "catalog_source": declaration.get("source"),
                     "registry_source": "js/ai/capabilities/index.js",
                     "implementation_module": imported_modules.get(capability_map.get(capability_id), ""),
                     "implementation_exists": bool(imported_modules.get(capability_map.get(capability_id))) and
                         (registry_path.parent / imported_modules[capability_map[capability_id]].removeprefix("./")).is_file(),
                     "status": "registered-in-canonical-runtime",
                 })
        add_edge("stage:core", capability_node, "registers_capability")
        add_edge(capability_node, "stage:skills", "available_to_skill_layer")

    skill_items = skill_index.get("skills", [])
    family_nodes: dict[str, str] = {}
    for item in skill_items if isinstance(skill_items, list) else []:
        if not isinstance(item, dict):
            continue
        skill_id = str(item.get("id") or item.get("name") or "").strip()
        if not skill_id:
            continue
        moc = item.get("moc") if isinstance(item.get("moc"), dict) else {}
        family = str(moc.get("capabilityFamily") or item.get("domain") or "unclassified")
        family_id = family_nodes.get(family)
        if family_id is None:
            family_id = "skill-family:" + family
            family_nodes[family] = family_id
            add_node(family_id, "moc_skill_family", family.replace("-", " ").title(), {
                "family": family, "status": "catalog-grouping",
            })
            add_edge("stage:skills", family_id, "groups_skill_family")
        native_path = str(moc.get("nativeImplementationPath") or "")
        native_status = str(moc.get("activationStatus") or "not-declared")
        add_node("skill:" + skill_id, "moc_skill", str(item.get("name") or skill_id), {
            "id": skill_id, "package_id": skill_id, "domain": item.get("domain"),
            "description": item.get("description"),
            "capability_family": family,
            "activation_status": native_status,
            "native_implementation": bool(moc.get("nativeImplementation")),
            "runtime_execution": moc.get("runtimeExecution"),
            "native_implementation_path": native_path,
            "native_implementation_file_exists": bool(native_path) and (root / native_path).is_file(),
            "source_path": moc.get("sourcePath") or item.get("upstreamPath"),
            "license": item.get("license"),
        })
        add_edge(family_id, "skill:" + skill_id, "contains_skill")
        add_edge("skill:" + skill_id, "stage:output", "skill_result_to_output_review")

    security_root = root / "moc/agent/security_skills"
    security_handler = root / "moc/agent/security.py"
    security_skill_count = 0
    if security_root.is_dir():
        for directory in sorted(path for path in security_root.iterdir() if path.is_dir()):
            security_id = directory.name
            add_node("security-skill:" + security_id, "moc_security_skill",
                     security_id.replace("-", " ").title(), {
                         "id": security_id, "source_directory": str(directory.relative_to(root)),
                         "handler": "moc/agent/security.py",
                         "handler_exists": security_handler.is_file(),
                         "activation_status": "native-defensive-handler" if security_handler.is_file() else "reference-only",
                     })
            add_edge("stage:skills", "security-skill:" + security_id, "registers_defensive_skill")
            add_edge("security-skill:" + security_id, "stage:output", "security_result_to_output_review")
            security_skill_count += 1

    return {
        "nodes": nodes, "edges": edges, "status": "complete",
        "counts": {
            "stages": len(stages), "capabilities": len(capability_ids),
            "catalog_capabilities": len(declared_ids), "skills": sum(1 for n in nodes if n["type"] == "moc_skill"),
            "security_skills": security_skill_count,
            "total_skill_nodes": sum(1 for n in nodes if n["type"] in {"moc_skill", "moc_security_skill"}),
            "skill_families": len(family_nodes),
        },
        "sources": {
            "capability_catalog": "data/ai/capability-catalog.json",
            "capability_runtime_registry": "js/ai/capabilities/index.js",
            "skills_index": "data/ai/claude-skills-index.json",
        },
        "policy": "Catalog and runtime registry are distinct authorities; skills are catalog metadata, not proof of per-request execution.",
    }


def export_system_graph_3d(
    db: sqlite3.Connection, destination: str | Path, repository_root: str | Path = "."
) -> dict[str, Any]:
    """Write a standalone, offline 3D explorer with file and Mộc intelligence modes."""
    db.row_factory = sqlite3.Row
    nodes = []
    for row in db.execute(
        "SELECT node_id,node_type,label,properties_json,source_sha256 "
        "FROM moc_system_graph_nodes ORDER BY node_type,node_id"
    ):
        nodes.append({
            "id": row["node_id"], "type": row["node_type"], "label": row["label"],
            "properties": json.loads(row["properties_json"]),
            "source_sha256": row["source_sha256"],
        })
    edges = [dict(row) for row in db.execute(
        "SELECT src_id,dst_id,relation,properties_json "
        "FROM moc_system_graph_edges ORDER BY src_id,relation,dst_id"
    )]
    for edge in edges:
        edge["properties"] = json.loads(edge.pop("properties_json"))

    intelligence = _build_moc_intelligence_graph(repository_root)
    payload = _json_for_script({"nodes": nodes, "edges": edges, "intelligence": intelligence})
    html = _HTML.replace("__MOC_GRAPH_DATA__", payload)
    path = Path(destination)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(html, encoding="utf-8")
    return {"path": str(path), "node_count": len(nodes), "edge_count": len(edges),
            "intelligence_counts": intelligence.get("counts", {}),
            "intelligence_status": intelligence.get("status", "unavailable"),
            "format": "standalone-html", "external_dependencies": 0}


_HTML = r"""<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mộc — System Graph 3D</title>
<style>
:root{color-scheme:dark;--bg:#080e18;--panel:#101a29;--line:#26364c;--muted:#91a4bd;--text:#e8f0fb;--accent:#70d6c2}
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:var(--bg);color:var(--text);font:14px/1.45 system-ui,Segoe UI,sans-serif}
#app{height:100%;display:grid;grid-template-rows:auto 1fr}.top{display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid var(--line);background:#0c1421;z-index:2}
.brand{font-weight:750;letter-spacing:.02em;white-space:nowrap}.brand small{display:block;color:var(--muted);font-weight:400;font-size:11px}
input,select,button{background:#111f30;border:1px solid #30435c;border-radius:8px;color:var(--text);padding:8px 10px;font:inherit}
input{min-width:180px;flex:1}button{cursor:pointer}button:hover{border-color:var(--accent)}button[aria-pressed="true"]{border-color:var(--accent);background:#173b3a}
#layout{min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 290px}#stage{position:relative;min-width:0;min-height:0}
canvas{width:100%;height:100%;display:block;cursor:grab}canvas.dragging{cursor:grabbing}
#hint{position:absolute;left:14px;bottom:12px;color:#9aabc0;background:#0c1421cc;border:1px solid #26364c;padding:8px 10px;border-radius:8px;pointer-events:none;font-size:12px}
#stats{position:absolute;right:14px;top:12px;background:#0c1421cc;border:1px solid #26364c;padding:7px 10px;border-radius:8px;color:#b9c8d9;font-size:12px}
aside{overflow:auto;background:var(--panel);border-left:1px solid var(--line);padding:16px}
h1{font-size:16px;margin:0 0 14px}h2{font-size:13px;color:var(--accent);margin:18px 0 7px}
.muted{color:var(--muted)}.kv{font-size:12px;overflow-wrap:anywhere;margin:7px 0}.kv b{display:block;color:#a8bad0;font-weight:600;margin-bottom:2px}
#details{white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 ui-monospace,Consolas,monospace;background:#0b1320;padding:10px;border-radius:8px;max-height:42vh;overflow:auto}
#legend{display:grid;grid-template-columns:1fr 1fr;gap:7px;font-size:11px}.legend-item{display:flex;align-items:center;gap:7px;color:#b8c7d9}.dot{width:9px;height:9px;border-radius:50%;display:inline-block}
#matches{max-height:160px;overflow:auto}.match{display:block;width:100%;text-align:left;margin:4px 0;font-size:12px}
 .mode-switch{display:flex;gap:4px}.mode-switch button{font-size:12px;padding:6px 8px}
#simDock{position:absolute;left:12px;right:12px;bottom:10px;z-index:3;background:#09131eec;border:1px solid #31505a;border-radius:12px;padding:9px 11px;box-shadow:0 8px 32px #0008}
#simDock[hidden]{display:none}.sim-head,.sim-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.sim-head{justify-content:space-between;color:var(--accent);font-size:11px;letter-spacing:.08em}.sim-controls{margin-top:7px}.sim-controls select{min-width:190px;flex:1}.sim-controls button{font-size:12px}.sim-controls #simStatus{font:11px ui-monospace,monospace;color:#b9c8d9;flex:1;min-width:180px}
@media(max-width:760px){#layout{grid-template-columns:minmax(0,1fr)}aside{position:absolute;right:8px;top:66px;bottom:8px;width:min(290px,82vw);z-index:1;border:1px solid var(--line);border-radius:12px;box-shadow:0 10px 40px #0008}#stats{top:auto;bottom:55px;right:12px}.top{gap:7px}.brand{font-size:12px}input{min-width:90px}}
</style>
</head>
<body>
<div id="app">
<header class="top">
 <div class="brand">MỘC · SYSTEM GRAPH 3D<small>Đồ thị kiến trúc, mã nguồn, năng lực và dữ liệu</small></div>
 <input id="search" type="search" placeholder="Tìm nút theo tên hoặc ID…" aria-label="Tìm nút">
 <select id="typeFilter" aria-label="Lọc loại nút"><option value="">Tất cả loại nút</option></select>
 <select id="relationFilter" aria-label="Lọc quan hệ"><option value="">Tất cả quan hệ</option></select>
 <button id="zoomIn" type="button" title="Phóng to">＋</button><button id="zoomOut" type="button" title="Thu nhỏ">－</button>
 <button id="neighbors" type="button" aria-pressed="false">Nút lân cận</button>
 <button id="toggleEdges" type="button" aria-pressed="true">Ẩn cạnh</button>
 <button id="centerSelected" type="button">Tập trung nút</button>
 <button id="clearSelection" type="button">Bỏ chọn</button>
 <button id="exportJson" type="button">Xuất JSON</button><button id="exportPng" type="button">Lưu ảnh</button>
 <button id="reset" type="button">Đặt lại</button>
 <span class="mode-switch" role="group" aria-label="Chế độ đồ thị">
  <button id="modeFiles" type="button" aria-pressed="true">Toàn bộ tệp</button>
  <button id="modeMoc" type="button" aria-pressed="false">Trí tuệ Mộc</button>
 </span>
</header>
<div id="layout">
 <main id="stage">
  <canvas id="graph" aria-label="Đồ thị tri thức ba chiều tương tác"></canvas>
  <div id="stats"></div>
  <div id="hint">Kéo nền: xoay · Lăn chuột: zoom · Kéo nút: di chuyển · Nhấp nút: xem chi tiết</div>
  <section id="simDock" aria-label="Mô phỏng luồng thực thi" hidden>
   <div class="sim-head"><strong>MỘC · EXECUTION SIMULATOR</strong><button id="dockCollapse" type="button" aria-expanded="true">Thu gọn</button></div>
   <div class="sim-controls">
    <select id="scenario" aria-label="Câu hỏi mẫu">
     <option value="fortune">Bói một bài thơ</option>
     <option value="analysis">Bình giảng Truyện Kiều</option>
     <option value="literary-knowledge">Truy vấn điển tích Hàn Mặc Tử</option>
    </select>
    <button id="simPlay" type="button">▶ Chạy mô phỏng</button>
    <button id="simPrev" type="button">⏮ Bước trước</button>
    <button id="simNext" type="button">⏭ Bước sau</button>
    <span id="simStatus">Sẵn sàng · chưa chạy request thật</span>
   </div>
  </section>
 </main>
 <aside>
  <h1>Thông tin nút</h1>
  <div id="selection" class="muted">Chọn một nút trong không gian 3D.</div>
  <div id="details"></div>
  <h2>Loại nút</h2><div id="legend"></div>
  <h2>Kết quả tìm kiếm</h2><div id="matches" class="muted">Nhập từ khóa để lọc.</div>
  <h2>Điều khiển</h2>
  <div class="muted">Đồ thị được tạo từ System Graph SQLite. Tệp HTML này chạy ngoại tuyến; dữ liệu hiển thị là snapshot tại thời điểm xuất.</div>
</aside>
</div>
</div>
<script>
'use strict';
const DATA=__MOC_GRAPH_DATA__;
const COLORS={system:'#f5d76e',git_branch:'#f39c6b',subsystem:'#70d6c2',directory:'#8db6ff',file:'#6e9fe8',data_file:'#b39ddb',capability:'#f08db8',data_record:'#9bd18b',unresolved_reference:'#ff7777',moc_stage:'#70d6c2',moc_orchestrator:'#70d6c2',moc_capability:'#06b6d4',moc_skill_family:'#f43f5e',moc_skill:'#f59e0b',moc_security_skill:'#f43f5e'};
const $=id=>document.getElementById(id),canvas=$('graph'),ctx=canvas.getContext('2d');
let activeMode='files',nodes=DATA.nodes,edges=DATA.edges,nodeById=new Map(nodes.map(n=>[n.id,n]));
const allNodes=[...DATA.nodes,...(DATA.intelligence?.nodes||[])],allEdges=[...DATA.edges,...(DATA.intelligence?.edges||[])];
const typeNames=[...new Set(allNodes.map(n=>n.type))].sort();
const relationNames=[...new Set(allEdges.map(e=>e.relation))].sort();
let simulationPlaying=false,simulationStartedAt=0,simulationProgress=0,simulationStep=0,simulationPath=[],simulationFrame=0;
const SIM_DURATION=1050;

for(const relation of relationNames){const o=document.createElement('option');o.value=relation;o.textContent=relation;$('relationFilter').append(o)}
for(const t of typeNames){const o=document.createElement('option');o.value=t;o.textContent=t;$('typeFilter').append(o);const item=document.createElement('div');item.className='legend-item';item.innerHTML='<i class="dot"></i><span></span>';item.querySelector('.dot').style.background=COLORS[t]||'#aaa';item.querySelector('span').textContent=t;$('legend').append(item)}
function updateStats(){$('stats').textContent=nodes.length.toLocaleString()+' nút · '+edges.length.toLocaleString()+' cạnh';$('modeFiles').textContent='Toàn bộ tệp ('+DATA.nodes.filter(n=>n.type==='file'||n.type==='data_file').length.toLocaleString()+')';$('modeMoc').textContent='Trí tuệ Mộc ('+(DATA.intelligence?.nodes?.length||0).toLocaleString()+')';}
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
const radius={system:0,git_branch:105,subsystem:155,directory:245,file:315,data_file:330,capability:250,data_record:395,unresolved_reference:420,moc_stage:120,moc_orchestrator:0,moc_capability:245,moc_skill_family:325,moc_skill:405,moc_security_skill:375};
const groupIndex={system:0,git_branch:1,subsystem:2,directory:3,file:4,data_file:5,capability:6,data_record:7,unresolved_reference:8,moc_stage:0,moc_orchestrator:0,moc_capability:1,moc_skill_family:2,moc_skill:3,moc_security_skill:4};
function seedPositions(list){for(const n of list){const h=hash(n.id),a=(h%100000)/100000*Math.PI*2,b=((h>>>8)%100000)/100000*Math.PI*2,r=radius[n.type]??300;const spread=n.type==='system'?0:1;
 n.p=[Math.cos(a)*Math.sin(b)*r*spread,Math.sin(a)*Math.sin(b)*r*spread,Math.cos(b)*r*spread];n.base=n.p.slice();n.screen=null}}
seedPositions(nodes);
let yaw=.55,pitch=-.22,zoom=1,selected=null,hovered=null,drag=null,filteredType='',filteredRelation='',searchTerm='',showEdges=true,neighborsOnly=false,width=1,height=1,dpr=1;
const adjacentIds=()=>{const ids=new Set(selected?[selected.id]:[]);if(selected)for(const e of edges){if(e.src_id===selected.id)ids.add(e.dst_id);if(e.dst_id===selected.id)ids.add(e.src_id)}return ids};
const project=p=>{const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);const x=p[0]*cy-p[2]*sy,z=p[0]*sy+p[2]*cy,y=p[1]*cp-z*sp,zz=p[1]*sp+z*cp;const perspective=850/(850+zz);return{x:width/2+x*perspective*zoom,y:height/2+y*perspective*zoom,z:zz,scale:perspective*zoom}};
function visible(n){return(!filteredType||n.type===filteredType)&&(!searchTerm||(n.label+' '+n.id).toLowerCase().includes(searchTerm))&&(!neighborsOnly||!selected||adjacentIds().has(n.id))}
function resize(){const r=canvas.getBoundingClientRect();dpr=Math.min(devicePixelRatio||1,2);width=r.width;height=r.height;canvas.width=Math.max(1,Math.round(width*dpr));canvas.height=Math.max(1,Math.round(height*dpr));ctx.setTransform(dpr,0,0,dpr,0,0);draw()}
function draw(){
 ctx.clearRect(0,0,width,height);const glow=ctx.createRadialGradient(width*.5,height*.48,5,width*.5,height*.48,Math.max(width,height)*.75);glow.addColorStop(0,activeMode==='moc'?'#0c2427':'#14253a');glow.addColorStop(1,'#080e18');ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
 if(activeMode==='moc'){ctx.save();ctx.translate(width/2,height/2);for(let ring=0;ring<6;ring++){ctx.beginPath();ctx.arc(0,0,54+ring*42,0,Math.PI*2);ctx.strokeStyle=['rgba(168,85,247,.22)','rgba(112,214,194,.25)','rgba(245,158,11,.24)','rgba(6,182,212,.22)','rgba(244,63,94,.20)','rgba(16,185,129,.22)'][ring];ctx.lineWidth=1;ctx.stroke()}ctx.restore()}
 const projected=nodes.map(n=>{const q=project(n.p);n.screen=q;return n}).sort((a,b)=>b.screen.z-a.screen.z);
 ctx.lineWidth=1;
 if(showEdges)for(const e of edges){if(filteredRelation&&e.relation!==filteredRelation)continue;const a=nodeById.get(e.src_id),b=nodeById.get(e.dst_id);if(!a||!b||!a.screen||!b.screen)continue;const hot=selected&&(e.src_id===selected.id||e.dst_id===selected.id);if(neighborsOnly&&selected&&!hot)continue;if(selected&&!hot)continue;ctx.strokeStyle=hot?'rgba(112,214,194,.72)':'rgba(104,139,177,.13)';ctx.lineWidth=hot?1.5:.65;ctx.beginPath();ctx.moveTo(a.screen.x,a.screen.y);ctx.lineTo(b.screen.x,b.screen.y);ctx.stroke()}
 if(activeMode==='moc'&&simulationPath.length>1&&simulationStep<simulationPath.length-1){const a=nodeById.get(simulationPath[simulationStep]),b=nodeById.get(simulationPath[simulationStep+1]);if(a?.screen&&b?.screen){const t=Math.max(0,Math.min(1,simulationProgress)),dx=b.screen.x-a.screen.x,dy=b.screen.y-a.screen.y,x=a.screen.x+dx*t,y=a.screen.y+dy*t;ctx.save();for(let trail=6;trail>=0;trail--){const at=Math.max(0,t-trail*.035),tx=a.screen.x+dx*at,ty=a.screen.y+dy*at;ctx.globalAlpha=(7-trail)/9;ctx.shadowBlur=trail===0?24:8;ctx.shadowColor='#70d6c2';ctx.fillStyle=trail===0?'#eafffb':'#70d6c2';ctx.beginPath();ctx.arc(tx,ty,trail===0?4.5:Math.max(1,3-trail*.25),0,Math.PI*2);ctx.fill()}ctx.restore()}}
 for(const n of projected){if(!visible(n))continue;const q=n.screen,base=n.type==='system'?9:n.type==='subsystem'?6:n.type==='git_branch'?6:3.2;const r=Math.max(1.4,base*q.scale);const active=n===selected||n===hovered;ctx.beginPath();ctx.arc(q.x,q.y,r+(active?3:0),0,Math.PI*2);ctx.fillStyle=n.properties?.color||COLORS[n.type]||'#aaa';ctx.globalAlpha=Math.max(.38,Math.min(1,1-q.z/1400));ctx.fill();ctx.globalAlpha=1;if(active){ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();ctx.font='12px system-ui';ctx.fillStyle='#f3f7ff';ctx.fillText(n.label.slice(0,60),q.x+10,q.y-9)}}
}
function select(n){selected=n;if(!n){$('selection').textContent='Chọn một nút trong không gian 3D.';$('details').textContent='';draw();return}
 $('selection').textContent=n.label;$('details').textContent=JSON.stringify({id:n.id,type:n.type,properties:n.properties,source_sha256:n.source_sha256,relations:{incoming:edges.filter(e=>e.dst_id===n.id).length,outgoing:edges.filter(e=>e.src_id===n.id).length}},null,2);draw()}
function hit(x,y){let best=null,dist=18;for(const n of nodes){if(!visible(n)||!n.screen)continue;const d=Math.hypot(n.screen.x-x,n.screen.y-y);if(d<dist){dist=d;best=n}}return best}
function point(ev){const r=canvas.getBoundingClientRect();return{x:ev.clientX-r.left,y:ev.clientY-r.top}}
canvas.addEventListener('pointerdown',ev=>{const p=point(ev),n=hit(p.x,p.y);drag={x:p.x,y:p.y,lastX:p.x,lastY:p.y,node:n,moved:false};canvas.setPointerCapture(ev.pointerId);canvas.classList.add('dragging')});
canvas.addEventListener('pointermove',ev=>{const p=point(ev);hovered=hit(p.x,p.y);if(drag){const dx=p.x-drag.lastX,dy=p.y-drag.lastY;if(Math.abs(p.x-drag.x)+Math.abs(p.y-drag.y)>3)drag.moved=true;if(drag.node&&drag.moved){const n=drag.node,scale=Math.max(.2,n.screen.scale);n.p[0]+=dx/(scale*zoom);n.p[1]+=dy/(scale*zoom)}else if(!drag.node){yaw+=dx*.008;pitch=Math.max(-1.45,Math.min(1.45,pitch+dy*.008))}drag.lastX=p.x;drag.lastY=p.y}draw()});
canvas.addEventListener('pointerup',()=>{if(drag&&!drag.moved&&drag.node)select(drag.node);drag=null;canvas.classList.remove('dragging')});
canvas.addEventListener('wheel',ev=>{ev.preventDefault();zoom=Math.max(.25,Math.min(3.5,zoom*(ev.deltaY<0?1.1:.9)));draw()},{passive:false});
canvas.addEventListener('dblclick',ev=>{const p=point(ev),n=hit(p.x,p.y);if(n){select(n);const k=n.p.map(v=>-v);yaw=Math.atan2(k[0],k[2]);pitch=Math.atan2(k[1],Math.hypot(k[0],k[2]));draw()}});
$('search').addEventListener('input',ev=>{searchTerm=ev.target.value.trim().toLowerCase();const matches=nodes.filter(visible).slice(0,30);$('matches').replaceChildren();if(!searchTerm){$('matches').textContent='Nhập từ khóa để lọc.';draw();return}for(const n of matches){const b=document.createElement('button');b.className='match';b.textContent=n.label+' · '+n.type;b.onclick=()=>{select(n);yaw=Math.atan2(n.p[0],n.p[2]);pitch=Math.atan2(n.p[1],Math.hypot(n.p[0],n.p[2]));draw()};$('matches').append(b)}if(!matches.length)$('matches').textContent='Không tìm thấy nút phù hợp.';draw()});
$('typeFilter').addEventListener('change',ev=>{filteredType=ev.target.value;draw()});
$('relationFilter').addEventListener('change',ev=>{filteredRelation=ev.target.value;draw()});
$('zoomIn').addEventListener('click',()=>{zoom=Math.min(3.5,zoom*1.2);draw()});
$('zoomOut').addEventListener('click',()=>{zoom=Math.max(.25,zoom/1.2);draw()});
$('neighbors').addEventListener('click',()=>{neighborsOnly=!neighborsOnly;$('neighbors').setAttribute('aria-pressed',String(neighborsOnly));$('neighbors').textContent=neighborsOnly?'Hiện tất cả nút':'Nút lân cận';draw()});
$('toggleEdges').addEventListener('click',()=>{showEdges=!showEdges;$('toggleEdges').setAttribute('aria-pressed',String(showEdges));$('toggleEdges').textContent=showEdges?'Ẩn cạnh':'Hiện cạnh';draw()});
$('centerSelected').addEventListener('click',()=>{if(!selected)return;const p=selected.p;yaw=Math.atan2(p[0],p[2]);pitch=Math.atan2(p[1],Math.hypot(p[0],p[2]));zoom=Math.max(zoom,1.25);draw()});
$('clearSelection').addEventListener('click',()=>{neighborsOnly=false;$('neighbors').setAttribute('aria-pressed','false');$('neighbors').textContent='Nút lân cận';select(null)});
function download(name,type,content){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}
$('exportJson').addEventListener('click',()=>download('moc-system-graph.json','application/json;charset=utf-8',JSON.stringify(DATA,null,2)));
$('exportPng').addEventListener('click',()=>{const a=document.createElement('a');a.download='moc-system-graph.png';a.href=canvas.toDataURL('image/png');a.click()});
$('reset').addEventListener('click',()=>{yaw=.55;pitch=-.22;zoom=1;for(const n of nodes)n.p=n.base.slice();neighborsOnly=false;showEdges=true;filteredType='';filteredRelation='';$('typeFilter').value='';$('relationFilter').value='';$('neighbors').setAttribute('aria-pressed','false');$('neighbors').textContent='Nút lân cận';$('toggleEdges').setAttribute('aria-pressed','true');$('toggleEdges').textContent='Ẩn cạnh';select(null);draw()});
function setMode(mode){stopSimulation();activeMode=mode;nodes=mode==='moc'?(DATA.intelligence?.nodes||[]):DATA.nodes;edges=mode==='moc'?(DATA.intelligence?.edges||[]):DATA.edges;nodeById=new Map(nodes.map(n=>[n.id,n]));seedPositions(nodes);selected=null;hovered=null;filteredType='';filteredRelation='';searchTerm='';$('search').value='';$('typeFilter').value='';$('relationFilter').value='';$('modeFiles').setAttribute('aria-pressed',String(mode==='files'));$('modeMoc').setAttribute('aria-pressed',String(mode==='moc'));$('simDock').hidden=mode!=='moc';$('hint').textContent=mode==='moc'?'Đồ thị năng lực: kéo để xoay · nhấp nút để xem nguồn và trạng thái':'Kéo nền: xoay · Lăn chuột: zoom · Kéo nút: di chuyển · Nhấp nút: xem chi tiết';updateStats();select(null);draw()}
function setScenario(){
 const value=$('scenario').value;
 const capability=value==='fortune'?'fortune':value==='analysis'?'analysis':'literary-knowledge';
 const runtimeCapability=value==='literary-knowledge'?'knowledge':capability;
 const capNode='capability:'+runtimeCapability;
 const candidates=nodes.filter(n=>n.type==='moc_skill');
 const wanted=value==='fortune'?/poetry|creative|writing|reflection/i:value==='analysis'?/research|analysis|literature/i:/research|knowledge|search/i;
 const skill=candidates.find(n=>wanted.test((n.id+' '+n.label+' '+(n.properties?.description||''))));
 const family=skill?nodes.find(n=>n.id==='skill-family:'+skill.properties.capability_family):null;
 simulationPath=['stage:input','stage:router','orchestrator:moc','stage:rag','stage:core',capNode,'stage:skills',...(family?[family.id]:[]),...(skill?[skill.id]:[]),'stage:output'].filter(id=>nodeById.has(id));
 simulationStep=0;simulationProgress=0;
 $('simStatus').textContent='Kịch bản minh họa · chưa chạy request thật';
 draw();
}
function stopSimulation(){simulationPlaying=false;if(simulationFrame)cancelAnimationFrame(simulationFrame);simulationFrame=0;$('simPlay').textContent='▶ Chạy mô phỏng'}
function animateSimulation(){if(!simulationPlaying)return;const elapsed=performance.now()-simulationStartedAt;simulationProgress=Math.min(1,elapsed/SIM_DURATION);if(simulationProgress>=1){simulationProgress=0;simulationStep++;if(simulationStep>=simulationPath.length-1){stopSimulation();simulationStep=simulationPath.length-1;$('simStatus').textContent='Hoàn tất mô phỏng minh họa';draw();return}simulationStartedAt=performance.now()}draw();simulationFrame=requestAnimationFrame(animateSimulation)}
$('modeFiles').addEventListener('click',()=>setMode('files'));$('modeMoc').addEventListener('click',()=>setMode('moc'));
$('scenario').addEventListener('change',setScenario);
$('simPlay').addEventListener('click',()=>{if(activeMode!=='moc')setMode('moc');if(simulationPlaying){stopSimulation();$('simStatus').textContent='Đã tạm dừng mô phỏng';return}if(!simulationPath.length)setScenario();if(simulationStep>=simulationPath.length-1){simulationStep=0;simulationProgress=0}simulationPlaying=true;simulationStartedAt=performance.now()-simulationProgress*SIM_DURATION;$('simPlay').textContent='Ⅱ Tạm dừng';$('simStatus').textContent='Đang phát luồng minh họa · không phải telemetry runtime';simulationFrame=requestAnimationFrame(animateSimulation)});
$('simNext').addEventListener('click',()=>{if(!simulationPath.length)setScenario();stopSimulation();simulationStep=Math.min(Math.max(0,simulationPath.length-2),simulationStep+1);simulationProgress=0;$('simStatus').textContent='Bước '+(simulationStep+1)+' / '+Math.max(1,simulationPath.length-1);draw()});
$('simPrev').addEventListener('click',()=>{if(!simulationPath.length)setScenario();stopSimulation();simulationStep=Math.max(0,simulationStep-1);simulationProgress=0;$('simStatus').textContent='Bước '+(simulationStep+1)+' / '+Math.max(1,simulationPath.length-1);draw()});
$('dockCollapse').addEventListener('click',()=>{const dock=$('simDock'),collapsed=dock.classList.toggle('collapsed');$('simStatus').hidden=collapsed;$('scenario').hidden=collapsed;$('simPlay').hidden=collapsed;$('simPrev').hidden=collapsed;$('simNext').hidden=collapsed;$('dockCollapse').textContent=collapsed?'Mở điều khiển':'Thu gọn';$('dockCollapse').setAttribute('aria-expanded',String(!collapsed));if(collapsed){$('simDock').style.padding='6px 10px'}else{$('simDock').style.padding='9px 11px'}});
function initFilters(){for(const relation of relationNames){const o=document.createElement('option');o.value=relation;o.textContent=relation;$('relationFilter').append(o)}for(const t of typeNames){const o=document.createElement('option');o.value=t;o.textContent=t;$('typeFilter').append(o);const item=document.createElement('div');item.className='legend-item';item.innerHTML='<i class="dot"></i><span></span>';item.querySelector('.dot').style.background=COLORS[t]||'#aaa';item.querySelector('span').textContent=t;$('legend').append(item)}}
initFilters();updateStats();setMode('files');window.addEventListener('resize',resize);resize();select(null);
</script>
</body>
</html>
"""
