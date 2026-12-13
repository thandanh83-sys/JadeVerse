/** One task entrypoint: open-depth. Keep this module scoped to this task. */
import { GoiMoCapability } from '../goi-mo.js';
export const taskId = 'open-depth';
export function run(input, context = {}) {
    const title = context?.activeEntity?.name || context?.workTitle || context?.title || '';
    return GoiMoCapability.analyze(input, title, context);
}
