/** One task entrypoint: praise-work. Keep this module scoped to this task. */
import { KhucTanThuongCapability } from '../khuc-tan-thuong.js';
export const taskId = 'praise-work';
export function run(input, title = '', options = {}) {
    return KhucTanThuongCapability.analyze(input, title, options);
}
