/** One task entrypoint: compare-entities. Keep this module scoped to this task. */
import { ComparisonCapability } from '../comparison.js';
export const taskId = 'compare-entities';
export function run(input, context = {}) {
    return ComparisonCapability.compare(input, context);
}
