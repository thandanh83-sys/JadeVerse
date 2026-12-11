/** One task entrypoint: search-literature. Keep this module scoped to this task. */
import { LiteratureCapability } from '../literature.js';
export const taskId = 'search-literature';
export function run(input, context = {}) {
    return LiteratureCapability.search(input, context);
}
