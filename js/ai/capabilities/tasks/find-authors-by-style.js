/** One task entrypoint: find-authors-by-style. Keep this module scoped to this task. */
import { KnowledgeCapability } from '../knowledge.js';
export const taskId = 'find-authors-by-style';
export function run(input, context = {}) {
    return KnowledgeCapability.findAuthorsByStyle(input, context);
}
