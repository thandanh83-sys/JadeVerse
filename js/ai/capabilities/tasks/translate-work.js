/** One task entrypoint: translate-work. Keep this module scoped to this task. */
import { TranslationCapability } from '../translation.js';
export const taskId = 'translate-work';
export function run(input) {
    return TranslationCapability.translate(input);
}
