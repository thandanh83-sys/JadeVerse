/** One task entrypoint: find-common-thread. Keep this module scoped to this task. */
import { ComparisonCapability } from '../comparison.js';
export const taskId = 'find-common-thread';
export function run(input) {
    return ComparisonCapability.findCommonThread(input);
}
