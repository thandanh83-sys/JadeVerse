function checkSorted(values){
    if(!Array.isArray(values))throw new TypeError('values must be an array');
    for(let i=0;i<values.length;i++)if(!Number.isFinite(values[i])||(i>0&&values[i]<values[i-1]))throw new RangeError('values must be finite and sorted ascending');
}
export function binarySearch(values,target){
    checkSorted(values);if(!Number.isFinite(target))throw new TypeError('target must be finite');
    let low=0,high=values.length-1;
    while(low<=high){const mid=low+Math.floor((high-low)/2);if(values[mid]===target)return mid;if(values[mid]<target)low=mid+1;else high=mid-1;}
    return -1;
}
export function interpolationSearch(values,target){
    checkSorted(values);if(!Number.isFinite(target))throw new TypeError('target must be finite');
    let low=0,high=values.length-1;
    while(low<=high&&target>=values[low]&&target<=values[high]){
        if(values[low]===values[high])return values[low]===target?low:-1;
        const pos=low+Math.floor((target-values[low])/(values[high]-values[low])*(high-low));
        if(pos<low||pos>high)return -1;
        if(values[pos]===target)return pos;if(values[pos]<target)low=pos+1;else high=pos-1;
    }
    return -1;
}
export function jumpSearch(values,target){
    checkSorted(values);if(!Number.isFinite(target))throw new TypeError('target must be finite');
    const n=values.length;if(!n)return -1;const step=Math.max(1,Math.floor(Math.sqrt(n)));
    let start=0,end=Math.min(step,n);
    while(start<n&&values[end-1]<target){start=end;end=Math.min(end+step,n);if(start>=n)return -1;}
    for(let i=start;i<end;i++){if(values[i]===target)return i;if(values[i]>target)return -1;}
    return -1;
}
export class SparseTableRMQ{
    constructor(values){
        if(!Array.isArray(values)||!values.length||values.length>1_000_000||values.some(x=>!Number.isFinite(x)))throw new TypeError('values must be a non-empty finite array up to one million items');
        this.length=values.length;this.logs=new Uint32Array(this.length+1);for(let i=2;i<=this.length;i++)this.logs[i]=this.logs[Math.floor(i/2)]+1;
        this.minTable=[values.slice()];this.maxTable=[values.slice()];
        for(let level=1;(2**level)<=this.length;level++){
            const half=2**(level-1),span=2**level,min=[],max=[];
            for(let i=0;i+span<=this.length;i++){min.push(Math.min(this.minTable[level-1][i],this.minTable[level-1][i+half]));max.push(Math.max(this.maxTable[level-1][i],this.maxTable[level-1][i+half]));}
            this.minTable.push(min);this.maxTable.push(max);
        }
    }
    queryMin(left,right){return this._query(this.minTable,left,right,Math.min);}
    queryMax(left,right){return this._query(this.maxTable,left,right,Math.max);}
    _query(table,left,right,combine){
        if(!Number.isInteger(left)||!Number.isInteger(right)||left<0||right<left||right>=this.length)throw new RangeError('query interval out of range');
        const level=this.logs[right-left+1],width=2**level;
        return combine(table[level][left],table[level][right-width+1]);
    }
}
export class FenwickTree{
    constructor(sizeOrValues){
        const values=Array.isArray(sizeOrValues)?sizeOrValues:null,size=values?values.length:sizeOrValues;
        if(!Number.isInteger(size)||size<0||size>1_000_000)throw new RangeError('size must be from 0 to 1000000');
        this.size=size;this.tree=new Float64Array(size+1);
        if(values)values.forEach((v,i)=>{if(!Number.isFinite(v))throw new TypeError('values must be finite');this.add(i+1,v);});
    }
    add(index,delta){if(!Number.isInteger(index)||index<1||index>this.size||!Number.isFinite(delta))throw new RangeError('invalid Fenwick update');for(let i=index;i<=this.size;i+=i&-i)this.tree[i]+=delta;}
    prefixSum(index){if(!Number.isInteger(index)||index<0||index>this.size)throw new RangeError('prefix index out of range');let total=0;for(let i=index;i>0;i-=i&-i)total+=this.tree[i];return total;}
    rangeSum(left,right){if(!Number.isInteger(left)||!Number.isInteger(right)||left<1||right<left||right>this.size)throw new RangeError('range out of range');return this.prefixSum(right)-this.prefixSum(left-1);}
}
const DEBRUIJN=0x077CB531,TABLE=new Uint8Array(32);
for(let i=0;i<32;i++)TABLE[(Math.imul((1<<i)>>>0,DEBRUIJN)>>>27)]=i;
export function lowestSetBitIndex32(value){const x=Number(value)>>>0;if(!x)return -1;const low=(x&-x)>>>0;return TABLE[Math.imul(low,DEBRUIJN)>>>27];}
export function popcount32(value){let x=Number(value)>>>0;x=(x-((x>>>1)&0x55555555))>>>0;x=((x&0x33333333)+((x>>>2)&0x33333333))>>>0;return Math.imul((x+(x>>>4))&0x0F0F0F0F,0x01010101)>>>24;}
export function zAlgorithm(input){
    if(typeof input!=='string')throw new TypeError('input must be a string');
    const chars=Array.from(input),n=chars.length,z=new Uint32Array(n);let left=0,right=0;
    for(let i=1;i<n;i++){if(i<=right)z[i]=Math.min(right-i+1,z[i-left]);while(i+z[i]<n&&chars[z[i]]===chars[i+z[i]])z[i]++;if(i+z[i]-1>right){left=i;right=i+z[i]-1;}}
    if(n)z[0]=n;return Array.from(z);
}
