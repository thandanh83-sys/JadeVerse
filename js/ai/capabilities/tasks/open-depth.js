/** One task entrypoint: open-depth. Keep this module scoped to this task. */
import { GoiMoCapability } from '../goi-mo.js';
export const taskId = 'open-depth';
export function run(input, title = '', options = {}) {
    return GoiMoCapability.analyze(input, title, options);
}
