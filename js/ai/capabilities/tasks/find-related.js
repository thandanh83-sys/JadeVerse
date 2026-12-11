/** One task entrypoint: find-related. Keep this module scoped to this task. */
import { KnowledgeCapability } from '../knowledge.js';
export const taskId = 'find-related';
export function run(input, context = {}) {
    return KnowledgeCapability.findRelated(input, context);
}
