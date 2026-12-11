/** One task entrypoint: define-term. Keep this module scoped to this task. */
import { PoeticsCapability } from '../poetics.js';
export const taskId = 'define-term';
export function run(input, context = {}) {
    return PoeticsCapability.defineTerm(input, context);
}
