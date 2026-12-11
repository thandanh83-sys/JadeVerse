/** One task entrypoint: find-works-by-era. Keep this module scoped to this task. */
import { HistoryCapability } from '../history.js';
export const taskId = 'find-works-by-era';
export function run(input, context = {}) {
    return HistoryCapability.findWorksByEra(input, context);
}
