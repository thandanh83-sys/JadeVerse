/** One task entrypoint: define-genre. Keep this module scoped to this task. */
import { LiteratureCapability } from '../literature.js';
export const taskId = 'define-genre';
export function run(input, context = {}) {
    return LiteratureCapability.defineGenre(input, context);
}
