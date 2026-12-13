/** One task entrypoint: summarize-work. Keep this module scoped to this task. */
import { LiteratureCapability } from '../literature.js';
export const taskId = 'summarize-work';
export function run(input, context = {}) {
    return LiteratureCapability.summarize(input, context);
}
