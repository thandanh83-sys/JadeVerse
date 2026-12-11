/** One task entrypoint: recommend. Keep this module scoped to this task. */
import { LiteratureCapability } from '../literature.js';
export const taskId = 'recommend';
export function run(input, context = {}) {
    return LiteratureCapability.recommend(input, context);
}
