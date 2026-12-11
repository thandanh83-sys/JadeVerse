/** One task entrypoint: find-author-info. Keep this module scoped to this task. */
import { KnowledgeCapability } from '../knowledge.js';
export const taskId = 'find-author-info';
export function run(input, context = {}) {
    return KnowledgeCapability.getAuthorInfo(input, context);
}
