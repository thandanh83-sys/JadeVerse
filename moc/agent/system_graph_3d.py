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


def export_system_graph_3d(db: sqlite3.Connection, destination: str | Path) -> dict[str, Any]:
    """Write a standalone, offline HTML explorer from the populated System Graph."""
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

    payload = _json_for_script({"nodes": nodes, "edges": edges})
    html = _HTML.replace("__MOC_GRAPH_DATA__", payload)
    path = Path(destination)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(html, encoding="utf-8")
    return {"path": str(path), "node_count": len(nodes), "edge_count": len(edges),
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
</header>
<div id="layout">
 <main id="stage">
  <canvas id="graph" aria-label="Đồ thị tri thức ba chiều tương tác"></canvas>
  <div id="stats"></div>
  <div id="hint">Kéo nền: xoay · Lăn chuột: zoom · Kéo nút: di chuyển · Nhấp nút: xem chi tiết</div>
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
const COLORS={system:'#f5d76e',git_branch:'#f39c6b',subsystem:'#70d6c2',directory:'#8db6ff',file:'#6e9fe8',data_file:'#b39ddb',capability:'#f08db8',data_record:'#9bd18b',unresolved_reference:'#ff7777'};
const $=id=>document.getElementById(id),canvas=$('graph'),ctx=canvas.getContext('2d');
const nodes=DATA.nodes,edges=DATA.edges,nodeById=new Map(nodes.map(n=>[n.id,n]));
const typeNames=[...new Set(nodes.map(n=>n.type))].sort();
const relationNames=[...new Set(edges.map(e=>e.relation))].sort();
for(const relation of relationNames){const o=document.createElement('option');o.value=relation;o.textContent=relation;$('relationFilter').append(o)}
for(const t of typeNames){const o=document.createElement('option');o.value=t;o.textContent=t;$('typeFilter').append(o);const item=document.createElement('div');item.className='legend-item';item.innerHTML='<i class="dot"></i><span></span>';item.querySelector('.dot').style.background=COLORS[t]||'#aaa';item.querySelector('span').textContent=t;$('legend').append(item)}
$('stats').textContent=nodes.length.toLocaleString()+' nút · '+edges.length.toLocaleString()+' cạnh';
const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
const radius={system:0,git_branch:105,subsystem:155,directory:245,file:315,data_file:330,capability:250,data_record:395,unresolved_reference:420};
const groupIndex={system:0,git_branch:1,subsystem:2,directory:3,file:4,data_file:5,capability:6,data_record:7,unresolved_reference:8};
for(const n of nodes){const h=hash(n.id),a=(h%100000)/100000*Math.PI*2,b=((h>>>8)%100000)/100000*Math.PI*2,r=radius[n.type]??300;const spread=n.type==='system'?0:1;
 n.p=[Math.cos(a)*Math.sin(b)*r*spread,Math.sin(a)*Math.sin(b)*r*spread,Math.cos(b)*r*spread];n.base=n.p.slice();n.screen=null}
let yaw=.55,pitch=-.22,zoom=1,selected=null,hovered=null,drag=null,filteredType='',filteredRelation='',searchTerm='',showEdges=true,neighborsOnly=false,width=1,height=1,dpr=1;
const adjacentIds=()=>{const ids=new Set(selected?[selected.id]:[]);if(selected)for(const e of edges){if(e.src_id===selected.id)ids.add(e.dst_id);if(e.dst_id===selected.id)ids.add(e.src_id)}return ids};
const project=p=>{const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);const x=p[0]*cy-p[2]*sy,z=p[0]*sy+p[2]*cy,y=p[1]*cp-z*sp,zz=p[1]*sp+z*cp;const perspective=850/(850+zz);return{x:width/2+x*perspective*zoom,y:height/2+y*perspective*zoom,z:zz,scale:perspective*zoom}};
function visible(n){return(!filteredType||n.type===filteredType)&&(!searchTerm||(n.label+' '+n.id).toLowerCase().includes(searchTerm))&&(!neighborsOnly||!selected||adjacentIds().has(n.id))}
function resize(){const r=canvas.getBoundingClientRect();dpr=Math.min(devicePixelRatio||1,2);width=r.width;height=r.height;canvas.width=Math.max(1,Math.round(width*dpr));canvas.height=Math.max(1,Math.round(height*dpr));ctx.setTransform(dpr,0,0,dpr,0,0);draw()}
function draw(){
 ctx.clearRect(0,0,width,height);const glow=ctx.createRadialGradient(width*.5,height*.48,5,width*.5,height*.48,Math.max(width,height)*.75);glow.addColorStop(0,'#14253a');glow.addColorStop(1,'#080e18');ctx.fillStyle=glow;ctx.fillRect(0,0,width,height);
 const projected=nodes.map(n=>{const q=project(n.p);n.screen=q;return n}).sort((a,b)=>b.screen.z-a.screen.z);
 ctx.lineWidth=1;
 if(showEdges)for(const e of edges){if(filteredRelation&&e.relation!==filteredRelation)continue;const a=nodeById.get(e.src_id),b=nodeById.get(e.dst_id);if(!a||!b||!a.screen||!b.screen)continue;const hot=selected&&(e.src_id===selected.id||e.dst_id===selected.id);if(neighborsOnly&&selected&&!hot)continue;if(selected&&!hot)continue;ctx.strokeStyle=hot?'rgba(112,214,194,.72)':'rgba(104,139,177,.13)';ctx.lineWidth=hot?1.5:.65;ctx.beginPath();ctx.moveTo(a.screen.x,a.screen.y);ctx.lineTo(b.screen.x,b.screen.y);ctx.stroke()}
 for(const n of projected){if(!visible(n))continue;const q=n.screen,base=n.type==='system'?9:n.type==='subsystem'?6:n.type==='git_branch'?6:3.2;const r=Math.max(1.4,base*q.scale);const active=n===selected||n===hovered;ctx.beginPath();ctx.arc(q.x,q.y,r+(active?3:0),0,Math.PI*2);ctx.fillStyle=COLORS[n.type]||'#aaa';ctx.globalAlpha=Math.max(.38,Math.min(1,1-q.z/1400));ctx.fill();ctx.globalAlpha=1;if(active){ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.stroke();ctx.font='12px system-ui';ctx.fillStyle='#f3f7ff';ctx.fillText(n.label.slice(0,60),q.x+10,q.y-9)}}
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
window.addEventListener('resize',resize);resize();select(null);
</script>
</body>
</html>
"""
