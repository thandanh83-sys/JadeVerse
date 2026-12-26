import { ProgrammingCapability } from '../programming.js';
export const taskId = 'audit-code-security';
export function run(input, context = {}) { return ProgrammingCapability.auditCodeSecurity(input, context); }
