import { validateChartSpec } from '../ai/capabilities/visualization.js';
const NS='http://www.w3.org/2000/svg',COLORS=['#2e6b54','#b08a4a','#547a9c','#9672a3','#8b6b5d','#5b8c83','#9b9b58','#7c8998'];
function svg(doc,tag,attrs={},text){const node=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));if(text!==undefined)node.textContent=String(text);return node;}
function makeChart(doc,source){
    const spec=validateChartSpec(source),wrap=doc.createElement('section');wrap.className='moc-chart-card';
    wrap.style.cssText='margin:20px 0;padding:16px;border:1px solid var(--border-color,#ddd);border-radius:12px;overflow:hidden;';
    const title=doc.createElement('h3');title.textContent=spec.title;wrap.appendChild(title);
    const width=720,height=360,left=64,right=24,top=24,bottom=56,plotW=width-left-right,plotH=height-top-bottom;
    const drawing=svg(doc,'svg',{viewBox:'0 0 '+width+' '+height,width:'100%',role:'img','aria-label':spec.title});
    const text=(x,y,value,attrs={})=>drawing.appendChild(svg(doc,'text',{x,y,fill:'#65736a','font-size':12,'text-anchor':'middle',...attrs},value));
    if(spec.type==='pie'){
        const total=spec.data.reduce((n,row)=>n+row.value,0),cx=width/2,cy=height/2,r=Math.min(plotW,plotH)*.4;let angle=-Math.PI/2;
        spec.data.forEach((row,i)=>{const sweep=row.value/total*Math.PI*2,end=angle+sweep,x1=cx+r*Math.cos(angle),y1=cy+r*Math.sin(angle),x2=cx+r*Math.cos(end),y2=cy+r*Math.sin(end),large=sweep>Math.PI?1:0;
            drawing.appendChild(svg(doc,'path',{d:'M '+cx+' '+cy+' L '+x1+' '+y1+' A '+r+' '+r+' 0 '+large+' 1 '+x2+' '+y2+' Z',fill:COLORS[i%COLORS.length],stroke:'#fff','stroke-width':2}));angle=end;});
    }else{
        const values=spec.series.flatMap(series=>spec.data.map(row=>row[series.key]).filter(Number.isFinite));if(!values.length)return null;
        let min=Math.min(0,...values),max=Math.max(0,...values);if(min===max){min-=1;max+=1;}
        const y=value=>top+(max-value)/(max-min)*plotH,x=index=>left+(spec.data.length===1?0:index/(spec.data.length-1))*plotW;
        drawing.appendChild(svg(doc,'line',{x1:left,y1:top,x2:left,y2:top+plotH,stroke:'#aab5ad'}));
        drawing.appendChild(svg(doc,'line',{x1:left,y1:top+plotH,x2:left+plotW,y2:top+plotH,stroke:'#aab5ad'}));
        for(let tick=0;tick<=4;tick++){const v=min+(max-min)*tick/4,yy=y(v);drawing.appendChild(svg(doc,'line',{x1:left,y1:yy,x2:left+plotW,y2:yy,stroke:'#e5eae6'}));text(left-28,yy+4,Number(v.toPrecision(4)));}
        [0,Math.floor((spec.data.length-1)/2),spec.data.length-1].filter((v,i,a)=>a.indexOf(v)===i).forEach(i=>text(x(i),height-24,String(spec.data[i][spec.xKey]).slice(0,24)));
        if(spec.type==='bar'){
            const group=plotW/spec.data.length,barW=Math.max(1,group*.72/spec.series.length),zero=y(0);
            spec.series.forEach((series,si)=>spec.data.forEach((row,i)=>{const value=row[series.key];if(!Number.isFinite(value))return;const yy=y(value),xx=left+i*group+group*.14+si*barW;
                drawing.appendChild(svg(doc,'rect',{x:xx,y:Math.min(yy,zero),width:barW*.88,height:Math.max(1,Math.abs(zero-yy)),fill:COLORS[si%COLORS.length],rx:2}));}));
        }else{
            spec.series.forEach((series,si)=>{
                let segment=[];
                const flush=()=>{if(spec.type==='line'&&segment.length>1)drawing.appendChild(svg(doc,'polyline',{points:segment.join(' '),fill:'none',stroke:COLORS[si%COLORS.length],'stroke-width':2.5}));segment=[];};
                spec.data.forEach((row,i)=>{const value=row[series.key];if(!Number.isFinite(value)){flush();return;}const xx=x(i),yy=y(value);if(spec.type==='scatter')drawing.appendChild(svg(doc,'circle',{cx:xx,cy:yy,r:4,fill:COLORS[si%COLORS.length]}));else segment.push(xx+','+yy);});flush();
            });
        }
        text(left+plotW/2,height-5,spec.xLabel);
    }
    wrap.appendChild(drawing);
    const legend=doc.createElement('div');legend.style.cssText='display:flex;gap:12px;flex-wrap:wrap;margin:8px 0;';
    const labels=spec.type==='pie'?spec.data.map(row=>row.label):spec.series.map(row=>row.label);
    labels.forEach((label,i)=>{const item=doc.createElement('span');item.textContent=label;item.style.borderBottom='2px solid '+COLORS[i%COLORS.length];legend.appendChild(item);});wrap.appendChild(legend);
    const details=doc.createElement('details'),summary=doc.createElement('summary');summary.textContent='Xem dữ liệu bảng';details.appendChild(summary);
    const table=doc.createElement('table'),tbody=doc.createElement('tbody'),thead=doc.createElement('thead'),header=doc.createElement('tr');
    const headers=spec.type==='pie'?['Nhãn','Giá trị']:[spec.xLabel,...spec.series.map(item=>item.label)];
    headers.forEach(value=>{const th=doc.createElement('th');th.textContent=value;header.appendChild(th);});thead.appendChild(header);table.appendChild(thead);
    spec.data.forEach(row=>{const tr=doc.createElement('tr'),cells=spec.type==='pie'?[row.label,row.value]:[row[spec.xKey],...spec.series.map(item=>row[item.key])];
        cells.forEach(value=>{const td=doc.createElement('td');td.textContent=value===null||value===undefined?'—':String(value);tr.appendChild(td);});tbody.appendChild(tr);});
    table.appendChild(tbody);details.appendChild(table);wrap.appendChild(details);return wrap;
}
export function renderVisualization(container,result,doc=globalThis.document){
    if(!container||!doc||typeof doc.createElement!=='function')return false;
    const dashboard=result?.dashboard;
    if(dashboard&&Array.isArray(dashboard.charts)){
        const root=doc.createElement('section'),heading=doc.createElement('h2');root.className='moc-dashboard';heading.textContent=String(dashboard.title||'Bảng điều khiển');root.appendChild(heading);
        (dashboard.kpis||[]).forEach(kpi=>{const card=doc.createElement('div'),label=doc.createElement('span'),value=doc.createElement('strong');card.className='moc-dashboard-kpi';label.textContent=kpi.label;value.textContent=String(kpi.value)+(kpi.unit?' '+kpi.unit:'');card.append(label,value);root.appendChild(card);});
        dashboard.charts.forEach(spec=>{const chart=makeChart(doc,spec);if(chart)root.appendChild(chart);});container.appendChild(root);return true;
    }
    const spec=result?.chartSpec||result?.visualization;if(!spec)return false;
    const chart=makeChart(doc,spec);if(!chart)return false;container.appendChild(chart);return true;
}
