import { ProgrammingCapability } from '../programming.js';
export const taskId = 'map-code-dependencies';
export function run(input, context = {}) { return ProgrammingCapability.mapDependencies(input, context); }
