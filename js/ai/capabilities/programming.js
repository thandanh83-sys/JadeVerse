import { runNativeSkill } from '../skills-engine.js';
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const asObject=(input,key)=>{
    if(isRecord(input)) return input;
    if(typeof input==='string') return {[key]:input};
    throw new TypeError('input must be an object or a string');
};
export const ProgrammingCapability={
    designArchitecture(input,context={}) { return runNativeSkill('agent-system-design',asObject(input,'goal')); },
    mapDependencies(input,context={}) { return runNativeSkill('dependency-mapping',asObject(input,'tasks')); },
    reviewCodeDiff(input,context={}) { return runNativeSkill('code-review-precheck',asObject(input,'diff')); },
    auditCodeSecurity(input,context={}) {
        const value=asObject(input,'content');
        if(typeof value.content==='string'&&!Array.isArray(value.files)) value.files=[{content:value.content,path:value.path}];
        return runNativeSkill('ai-security-audit',value);
    }
};
ProgrammingCapability.capabilityInfo={
    key:'programming',name:'Lập trình và Kiến trúc',
    description:'Thiết kế kiến trúc, ánh xạ phụ thuộc, rà soát diff và quét mẫu an ninh tĩnh trên nội dung được cung cấp; không tự chạy mã hoặc ghi tệp.',
    capabilities:{'program-architecture':'designArchitecture','map-code-dependencies':'mapDependencies','review-code-diff':'reviewCodeDiff','audit-code-security':'auditCodeSecurity'},
    canRead:['user-supplied-source','user-supplied-diff'],canDelegate:[]
};
