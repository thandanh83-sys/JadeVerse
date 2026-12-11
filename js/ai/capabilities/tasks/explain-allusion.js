/** One task entrypoint: explain-allusion. Keep this module scoped to this task. */
import { PoeticsCapability } from '../poetics.js';
export const taskId = 'explain-allusion';
export function run(input, context = {}) {
    return PoeticsCapability.explainAllusion(input, context);
}
