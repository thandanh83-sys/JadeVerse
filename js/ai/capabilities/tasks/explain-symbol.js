/** One task entrypoint: explain-symbol. Keep this module scoped to this task. */
import { PoeticsCapability } from '../poetics.js';
export const taskId = 'explain-symbol';
export function run(input, context = {}) {
    return PoeticsCapability.explainSymbol(input, context, 'symbol');
}
