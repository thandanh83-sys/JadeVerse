const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const label=(value,fallback,max=120)=>typeof value==='string'&&value.trim()?value.trim().slice(0,max):fallback;
const RESERVED_KEY=/^(?:id|.*(?:path|sourcepath|secret|token|password|sourceid|recordid|canonicalid).*)$/i;
export function validateChartSpec(input){
    if(!isRecord(input))throw new TypeError('chart input must be an object');
    const type=input.type||input.chartType||'line';
    if(!['line','bar','scatter','pie'].includes(type))throw new TypeError('unsupported chart type');
    if(!Array.isArray(input.data)||input.data.length<1||input.data.length>1000)throw new RangeError('chart data must contain 1..1000 rows');
    const title=label(input.title,'Biểu đồ',160);
    if(type==='pie'){
        const labelKey=input.labelKey||input.xKey||'label',valueKey=input.valueKey||input.series?.[0]?.key||'value';
        if(RESERVED_KEY.test(labelKey)||RESERVED_KEY.test(valueKey))throw new TypeError('chart keys cannot expose internal identifiers or source metadata');
        const data=input.data.map((row,index)=>{
            if(!isRecord(row)||typeof row[labelKey]!=='string'||!Number.isFinite(row[valueKey])||row[valueKey]<0)throw new TypeError('invalid pie row '+index);
            return {label:row[labelKey].slice(0,120),value:row[valueKey]};
        });
        if(data.reduce((sum,row)=>sum+row.value,0)<=0)throw new RangeError('pie values must sum to a positive number');
        return {type,title,labelKey:'label',valueKey:'value',data};
    }
    const xKey=input.xKey||'x';
    if(RESERVED_KEY.test(xKey))throw new TypeError('xKey cannot expose internal identifiers or source metadata');
    if(!Array.isArray(input.series)||input.series.length<1||input.series.length>8)throw new RangeError('chart requires 1..8 series');
    const series=input.series.map(item=>{
        if(!isRecord(item)||typeof item.key!=='string'||RESERVED_KEY.test(item.key))throw new TypeError('each series requires a safe key');
        return {key:item.key,label:label(item.label,item.key,80)};
    });
    const data=input.data.map((row,index)=>{
        if(!isRecord(row)||!(typeof row[xKey]==='string'||Number.isFinite(row[xKey])))throw new TypeError('invalid x value at row '+index);
        const clean={[xKey]:typeof row[xKey]==='string'?row[xKey].slice(0,120):row[xKey]};
        for(const seriesItem of series){
            const value=row[seriesItem.key];
            if(value!==null&&!Number.isFinite(value))throw new TypeError('series values must be finite numbers or null at row '+index);
            clean[seriesItem.key]=value;
        }
        return clean;
    });
    return {type,title,xKey,xLabel:label(input.xLabel,xKey,80),yLabel:label(input.yLabel,'Giá trị',80),series,data};
}
export function buildDashboardModel(input){
    if(!isRecord(input))throw new TypeError('dashboard input must be an object');
    const kpis=Array.isArray(input.kpis)?input.kpis:[],charts=Array.isArray(input.charts)?input.charts:[];
    if(kpis.length>12||charts.length>6)throw new RangeError('dashboard is limited to 12 KPIs and 6 charts');
    const cleanKpis=kpis.map((item,index)=>{
        if(!isRecord(item)||!Number.isFinite(item.value))throw new TypeError('KPI '+index+' requires a finite numeric value');
        return {label:label(item.label,'KPI '+(index+1),80),value:item.value,unit:label(item.unit,'',24),
            delta:Number.isFinite(item.delta)?item.delta:null,status:['neutral','positive','negative','warning'].includes(item.status)?item.status:'neutral'};
    });
    return {title:label(input.title,'Bảng điều khiển',160),kpis:cleanKpis,charts:charts.map(validateChartSpec),
        sourcePolicy:'caller-supplied data only',generatedMetrics:false};
}
export const VisualizationCapability={
    buildChart(input){
        const chartSpec=validateChartSpec(input);
        return {ok:true,chartSpec,answer:'Đã kiểm tra cấu trúc biểu đồ; dữ liệu được giữ nguyên từ đầu vào.',source:'visualization',meta:[]};
    },
    buildDashboard(input){
        const dashboard=buildDashboardModel(input);
        return {ok:true,dashboard,answer:'Đã dựng dashboard từ KPI và biểu đồ được cung cấp; không tự tạo số liệu.',source:'visualization',meta:[]};
    }
};
VisualizationCapability.capabilityInfo={
    key:'visualization',name:'Biểu đồ và Bảng điều khiển',
    description:'Kiểm tra dữ liệu đầu vào, chuẩn hóa mô hình biểu đồ và dashboard; không tự sinh hoặc ước lượng số liệu.',
    capabilities:{'build-chart':'buildChart','build-dashboard':'buildDashboard'},
    canRead:['caller-supplied-numeric-data'],canDelegate:[]
};
