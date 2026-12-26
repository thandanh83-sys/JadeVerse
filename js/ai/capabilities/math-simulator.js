import { calculateExpression } from '../skills-engine.js';
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const readExpression=input=>typeof input==='string'?input:(isRecord(input)?input.expression:null);
function gcd(a,b){while(b!==0n)[a,b]=[b,a%b];return a<0n?-a:a;}
function decimalFraction(value){
    const match=/^(\d+)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(String(value));
    if(!match)throw new TypeError('p must be a finite decimal probability');
    const fraction=match[2]||'',exponent=Number(match[3]||0);
    let numerator=BigInt(match[1]+fraction),scale=fraction.length-exponent,denominator=1n;
    if(scale>=0)denominator=10n**BigInt(scale);else numerator*=10n**BigInt(-scale);
    const divisor=gcd(numerator,denominator);
    return {numerator:numerator/divisor,denominator:denominator/divisor};
}
function choose(n,k){
    let value=1n;
    for(let i=1;i<=Math.min(k,n-k);i++)value=value*BigInt(n-Math.min(k,n-k)+i)/BigInt(i);
    return value;
}
function decimalString(numerator,denominator,digits=20){
    const whole=numerator/denominator;let remainder=numerator%denominator,fraction='';
    for(let i=0;i<digits&&remainder!==0n;i++){remainder*=10n;fraction+=String(remainder/denominator);remainder%=denominator;}
    return fraction?whole+'.'+fraction:String(whole);
}
export const MathSimulatorCapability={
    evaluateExpression(input,context={}){
        const expression=readExpression(input);
        const variables=isRecord(input)&&isRecord(input.variables)?input.variables:{};
        return calculateExpression(expression,variables);
    },
    simulate(input,context={}){
        if(!isRecord(input))throw new TypeError('simulation input must be an object');
        const expression=input.expression,min=input.minX??input.min??-10,max=input.maxX??input.max??10,pointCount=input.points??input.sampleCount??101;
        if(typeof expression!=='string'||!expression.trim())throw new TypeError('expression is required');
        if(!Number.isFinite(min)||!Number.isFinite(max)||min>=max)throw new RangeError('simulation range must be finite and minX < maxX');
        if(!Number.isInteger(pointCount)||pointCount<2||pointCount>500)throw new RangeError('points must be an integer from 2 to 500');
        const rows=[];let invalidSamples=0;
        for(let index=0;index<pointCount;index++){
            const x=min+(max-min)*index/(pointCount-1);
            try{rows.push({x,y:calculateExpression(expression,{x}).value});}
            catch{rows.push({x,y:null});invalidSamples++;}
        }
        const valid=rows.filter(row=>row.y!==null);
        if(!valid.length)return {ok:false,status:'invalid',code:'NO_FINITE_SAMPLES',expression,invalidSamples,answer:'Không có điểm hữu hạn trong miền đã chọn.',source:'math-simulator',meta:[]};
        return {
            ok:true,status:invalidSamples?'partial':'complete',expression,domain:{min,max},sampleCount:pointCount,
            validSamples:valid.length,invalidSamples,
            range:{minY:Math.min(...valid.map(row=>row.y)),maxY:Math.max(...valid.map(row=>row.y))},
            chartSpec:{type:'line',title:typeof input.title==='string'?input.title.slice(0,160):'Đồ thị hàm số',xKey:'x',xLabel:'x',yLabel:'f(x)',series:[{key:'y',label:'f(x)'}],data:rows},
            answer:'Đã lấy mẫu '+valid.length+'/'+pointCount+' điểm hữu hạn cho f(x) = '+expression+'.',
            detail:invalidSamples?'Các điểm không xác định được giữ thành khoảng trống.':'Mọi điểm lấy mẫu đều hữu hạn.',
            source:'math-simulator',meta:[]
        };
    },
    exactBinomialProbability(input){
        if(!isRecord(input))throw new TypeError('binomial input must be an object');
        const {n,k,p}=input;
        if(!Number.isInteger(n)||n<0||n>1000||!Number.isInteger(k)||k<0||k>n)throw new RangeError('n must be 0..1000 and k must satisfy 0 <= k <= n');
        if(typeof p!=='number'||!Number.isFinite(p)||p<0||p>1)throw new RangeError('p must be between 0 and 1');
        const fraction=decimalFraction(p),q=fraction.denominator-fraction.numerator;
        let numerator=choose(n,k)*(fraction.numerator**BigInt(k))*(q**BigInt(n-k));
        let denominator=fraction.denominator**BigInt(n);
        const divisor=gcd(numerator,denominator);numerator/=divisor;denominator/=divisor;
        return {ok:true,method:'exact-rational-binomial',n,k,p,
            exact:{numerator:numerator.toString(),denominator:denominator.toString()},
            decimalTruncated:decimalString(numerator,denominator,20),decimalDigits:20,
            limitation:'Phân số chính xác khi p được biểu diễn bằng số thập phân hữu hạn; chuỗi thập phân chỉ là giá trị cắt sau 20 chữ số.'};
    }
};
MathSimulatorCapability.capabilityInfo={
    key:'math-simulator',name:'Mô phỏng Toán học Tất định',
    description:'Tính biểu thức an toàn, lấy mẫu hàm một biến và tính xác suất nhị thức dưới dạng phân số BigInt.',
    capabilities:{'evaluate-expression':'evaluateExpression','simulate-math':'simulate','exact-binomial-probability':'exactBinomialProbability'},
    canRead:[],canDelegate:[]
};
