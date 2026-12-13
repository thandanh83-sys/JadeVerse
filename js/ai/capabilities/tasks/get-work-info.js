/** One task entrypoint: get-work-info. Keep this module scoped to this task. */
import { LiteratureCapability } from '../literature.js';
export const taskId = 'get-work-info';
export function run(input, context = {}) {
    return LiteratureCapability.getWorkInfo(input, context);
}
