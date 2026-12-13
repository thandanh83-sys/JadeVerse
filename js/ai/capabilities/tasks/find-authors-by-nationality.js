/** One task entrypoint: find-authors-by-nationality. Keep this module scoped to this task. */
import { KnowledgeCapability } from '../knowledge.js';
export const taskId = 'find-authors-by-nationality';
export function run(input, context = {}) {
    return KnowledgeCapability.findAuthorsByNationality(input, context);
}
