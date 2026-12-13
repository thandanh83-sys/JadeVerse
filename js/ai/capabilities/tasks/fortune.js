/** One task entrypoint: fortune. Keep this module scoped to this task. */
import { FortuneCapability } from '../fortune.js';
export const taskId = 'fortune';
export function run(input) {
    return FortuneCapability.getFortune(input);
}
