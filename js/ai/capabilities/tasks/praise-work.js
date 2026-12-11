/** One task entrypoint: praise-work. Keep this module scoped to this task. */
import { KhucTanThuongCapability } from '../khuc-tan-thuong.js';
export const taskId = 'praise-work';
export function run(input, context = {}) {
    const title = context?.activeEntity?.name || context?.workTitle || context?.title || '';
    return KhucTanThuongCapability.analyze(input, title, context);
}
