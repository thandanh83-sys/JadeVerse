import { ProgrammingCapability } from '../programming.js';
export const taskId = 'review-code-diff';
export function run(input, context = {}) { return ProgrammingCapability.reviewCodeDiff(input, context); }
