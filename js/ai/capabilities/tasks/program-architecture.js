import { ProgrammingCapability } from '../programming.js';
export const taskId = 'program-architecture';
export function run(input, context = {}) { return ProgrammingCapability.designArchitecture(input || context); }
