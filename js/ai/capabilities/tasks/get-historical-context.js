/** One task entrypoint: get-historical-context. Keep this module scoped to this task. */
import { HistoryCapability } from '../history.js';
export const taskId = 'get-historical-context';
export function run(input, context = {}) {
    return HistoryCapability.getHistoricalContext(input, context);
}
