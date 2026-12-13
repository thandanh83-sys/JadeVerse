/** One task entrypoint: find-authors-by-era. Keep this module scoped to this task. */
import { HistoryCapability } from '../history.js';
export const taskId = 'find-authors-by-era';
export function run(input, context = {}) {
    return HistoryCapability.findAuthorsByEra(input, context);
}
