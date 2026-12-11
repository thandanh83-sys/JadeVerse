/** One task entrypoint: quick-open-depth. Keep this module scoped to this task. */
import { GoiMoCapability } from '../goi-mo.js';
export const taskId = 'quick-open-depth';
export function run(input) {
    return GoiMoCapability.getQuickComment(input);
}
