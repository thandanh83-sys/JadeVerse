import { ProgrammingCapability } from '../programming.js';
export const taskId='audit-code-security';
export function run(input,options={}){return ProgrammingCapability.auditCodeSecurity(input,options);}
