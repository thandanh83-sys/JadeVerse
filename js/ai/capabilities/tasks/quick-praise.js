/** One task entrypoint: quick-praise. Keep this module scoped to this task. */
import { KhucTanThuongCapability } from '../khuc-tan-thuong.js';
export const taskId = 'quick-praise';
export function run(input) {
    return KhucTanThuongCapability.getQuickComment(input);
}
