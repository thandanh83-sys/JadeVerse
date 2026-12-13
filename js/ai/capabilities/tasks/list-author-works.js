/** One task entrypoint: list-author-works. Keep this module scoped to this task. */
import { KnowledgeCapability } from '../knowledge.js';
export const taskId = 'list-author-works';
export function run(input, context = {}) {
    return KnowledgeCapability.listAuthorWorks(input, context);
}
