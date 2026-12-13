/** One task entrypoint: explore. Keep this module scoped to this task. */
import { KnowledgeCapability } from '../knowledge.js';
export const taskId = 'explore';
export function run(input, context = {}) {
    return KnowledgeCapability.exploreEntity(input, context);
}
