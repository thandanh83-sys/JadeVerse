/** One task entrypoint: search. Keep this module scoped to this task. */
import { LiteratureCapability } from '../literature.js';
export const taskId = 'search';
export function run(input, context = {}) {
    return LiteratureCapability.search(input, context);
}
