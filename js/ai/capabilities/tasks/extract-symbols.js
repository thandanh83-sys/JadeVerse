/** One task entrypoint: extract-symbols. Keep this module scoped to this task. */
import { PoeticsCapability } from '../poetics.js';
export const taskId = 'extract-symbols';
export function run(input, context = {}) {
    const limit = Number.isInteger(context?.limit) ? Math.max(1, Math.min(context.limit, 50)) : 5;
    return PoeticsCapability.extractSymbols(input, limit);
}
