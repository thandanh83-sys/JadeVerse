/** One canonical task: quick-literary-comment. */
import { LiteratureCapability } from '../literature.js';

export const taskId = 'quick-literary-comment';

export function run(input, context = {}) {
    const mode = context?.mode === 'open-depth' ? 'open-depth' : 'praise';
    return LiteratureCapability.quickComment(input, { mode });
}
