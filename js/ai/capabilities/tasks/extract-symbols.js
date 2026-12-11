/** One task entrypoint: extract-symbols. Keep this module scoped to this task. */
import { PoeticsCapability } from '../poetics.js';
export const taskId = 'extract-symbols';
export function run(input, limit = 5) {
    return PoeticsCapability.extractSymbols(input, limit);
}
