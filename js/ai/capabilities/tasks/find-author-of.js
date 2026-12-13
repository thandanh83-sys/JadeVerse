/** One task entrypoint: find-author-of. Keep this module scoped to this task. */
import { LiteratureCapability } from '../literature.js';
export const taskId = 'find-author-of';
export function run(input, context = {}) {
    return LiteratureCapability.findAuthor(input, context);
}
