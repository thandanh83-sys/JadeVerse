/**
 * Mộc task registry. Every public task has its own module and one run entrypoint.
 * Shared internal helpers remain in the owning implementation modules.
 */
import { run as task0 } from './summarize-work.js';
import { run as task1 } from './find-author-of.js';
import { run as task2 } from './recommend.js';
import { run as task3 } from './get-work-info.js';
import { run as task4 } from './define-genre.js';
import { run as task5 } from './search-literature.js';
import { run as task6 } from './explain-symbol.js';
import { run as task7 } from './explain-allusion.js';
import { run as task8 } from './define-term.js';
import { run as task9 } from './extract-symbols.js';
import { run as task10 } from './find-related.js';
import { run as task11 } from './find-author-info.js';
import { run as task12 } from './list-author-works.js';
import { run as task13 } from './find-authors-by-nationality.js';
import { run as task14 } from './find-authors-by-style.js';
import { run as task15 } from './explore.js';
import { run as task16 } from './find-works-by-era.js';
import { run as task17 } from './find-authors-by-era.js';
import { run as task18 } from './get-historical-context.js';
import { run as task19 } from './compare-entities.js';
import { run as task20 } from './find-common-thread.js';
import { run as task21 } from './praise-work.js';
import { run as task22 } from './quick-praise.js';
import { run as task23 } from './open-depth.js';
import { run as task24 } from './quick-open-depth.js';
import { run as task25 } from './analyze-work.js';
import { run as task26 } from './fortune.js';
import { run as task27 } from './translate-work.js';
import { run as task28 } from './get-character-info.js';

const tasks = Object.freeze({
    'summarize-work': Object.freeze({ id: 'summarize-work', run: task0 }),
    'find-author-of': Object.freeze({ id: 'find-author-of', run: task1 }),
    'recommend': Object.freeze({ id: 'recommend', run: task2 }),
    'get-work-info': Object.freeze({ id: 'get-work-info', run: task3 }),
    'define-genre': Object.freeze({ id: 'define-genre', run: task4 }),
    'search-literature': Object.freeze({ id: 'search-literature', run: task5 }),
    'explain-symbol': Object.freeze({ id: 'explain-symbol', run: task6 }),
    'explain-allusion': Object.freeze({ id: 'explain-allusion', run: task7 }),
    'define-term': Object.freeze({ id: 'define-term', run: task8 }),
    'extract-symbols': Object.freeze({ id: 'extract-symbols', run: task9 }),
    'find-related': Object.freeze({ id: 'find-related', run: task10 }),
    'find-author-info': Object.freeze({ id: 'find-author-info', run: task11 }),
    'list-author-works': Object.freeze({ id: 'list-author-works', run: task12 }),
    'find-authors-by-nationality': Object.freeze({ id: 'find-authors-by-nationality', run: task13 }),
    'find-authors-by-style': Object.freeze({ id: 'find-authors-by-style', run: task14 }),
    'explore': Object.freeze({ id: 'explore', run: task15 }),
    'find-works-by-era': Object.freeze({ id: 'find-works-by-era', run: task16 }),
    'find-authors-by-era': Object.freeze({ id: 'find-authors-by-era', run: task17 }),
    'get-historical-context': Object.freeze({ id: 'get-historical-context', run: task18 }),
    'compare-entities': Object.freeze({ id: 'compare-entities', run: task19 }),
    'find-common-thread': Object.freeze({ id: 'find-common-thread', run: task20 }),
    'praise-work': Object.freeze({ id: 'praise-work', run: task21 }),
    'quick-praise': Object.freeze({ id: 'quick-praise', run: task22 }),
    'open-depth': Object.freeze({ id: 'open-depth', run: task23 }),
    'quick-open-depth': Object.freeze({ id: 'quick-open-depth', run: task24 }),
    'analyze-work': Object.freeze({ id: 'analyze-work', run: task25 }),
    'fortune': Object.freeze({ id: 'fortune', run: task26 }),
    'translate-work': Object.freeze({ id: 'translate-work', run: task27 }),
    'get-character-info': Object.freeze({ id: 'get-character-info', run: task28 })
});

export const MocTaskRegistry = Object.freeze({
    getAllTaskIds() { return Object.keys(tasks); },
    getTaskInfo(id) { return typeof id === 'string' ? tasks[id.trim()] || null : null; },
    run(taskId, ...args) {
        const task = typeof taskId === 'string' ? tasks[taskId.trim()] : null;
        if (!task) return { ok: false, status: 'unavailable', code: 'TASK_NOT_REGISTERED', taskId };
        return task.run(...args);
    },
    validate() {
        const invalid = Object.entries(tasks).filter(([id, task]) => task.id !== id || typeof task.run !== 'function').map(([id]) => id);
        return { totalTasks: Object.keys(tasks).length, invalid };
    }
});

export function runMocTask(taskId, ...args) { return MocTaskRegistry.run(taskId, ...args); }
export function getAllMocTaskIds() { return MocTaskRegistry.getAllTaskIds(); }
