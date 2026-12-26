/**
 * Mộc task registry. Every public task has its own module and one run entrypoint.
 * Each task record also declares the single legacy implementation method it adapts.
 */
import { run as task0 } from './summarize-work.js';
import { run as task1 } from './find-author-of.js';
import { run as task2 } from './recommend.js';
import { run as task3 } from './get-work-info.js';
import { run as task4 } from './define-genre.js';
import { run as task5 } from './search.js';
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
import { run as task23 } from './open-depth.js';
import { run as task25 } from './analyze-work.js';
import { run as task26 } from './fortune.js';
import { run as task27 } from './translate-work.js';
import { run as task28 } from './get-character-info.js';
import { run as task29 } from './quick-literary-comment.js';
import { run as task30 } from './program-architecture.js';
import { run as task31 } from './review-code-diff.js';
import { run as task32 } from './map-code-dependencies.js';
import { run as task33 } from './audit-code-security.js';
import { run as task34 } from './evaluate-expression.js';
import { run as task35 } from './simulate-math.js';
import { run as task36 } from './build-chart.js';
import { run as task37 } from './build-dashboard.js';
import { run as task38 } from './exact-binomial-probability.js';

const taskAliases = Object.freeze({
    'quick-praise': Object.freeze({ target: 'quick-literary-comment', mode: 'praise' }),
    'quick-open-depth': Object.freeze({ target: 'quick-literary-comment', mode: 'open-depth' })
});

const tasks = Object.freeze({
    'summarize-work': Object.freeze({ id: 'summarize-work', run: task0, capabilityId: 'literature', methodName: 'summarize' }),
    'find-author-of': Object.freeze({ id: 'find-author-of', run: task1, capabilityId: 'literature', methodName: 'findAuthor' }),
    'recommend': Object.freeze({ id: 'recommend', run: task2, capabilityId: 'literature', methodName: 'recommend' }),
    'get-work-info': Object.freeze({ id: 'get-work-info', run: task3, capabilityId: 'literature', methodName: 'getWorkInfo' }),
    'define-genre': Object.freeze({ id: 'define-genre', run: task4, capabilityId: 'literature', methodName: 'defineGenre' }),
    'search': Object.freeze({ id: 'search', run: task5, capabilityId: 'literature', methodName: 'search' }),
    'explain-symbol': Object.freeze({ id: 'explain-symbol', run: task6, capabilityId: 'poetics', methodName: 'explainSymbol' }),
    'explain-allusion': Object.freeze({ id: 'explain-allusion', run: task7, capabilityId: 'poetics', methodName: 'explainAllusion' }),
    'define-term': Object.freeze({ id: 'define-term', run: task8, capabilityId: 'poetics', methodName: 'defineTerm' }),
    'extract-symbols': Object.freeze({ id: 'extract-symbols', run: task9, capabilityId: 'poetics', methodName: 'extractSymbols' }),
    'find-related': Object.freeze({ id: 'find-related', run: task10, capabilityId: 'knowledge', methodName: 'findRelated' }),
    'find-author-info': Object.freeze({ id: 'find-author-info', run: task11, capabilityId: 'knowledge', methodName: 'getAuthorInfo' }),
    'list-author-works': Object.freeze({ id: 'list-author-works', run: task12, capabilityId: 'knowledge', methodName: 'listAuthorWorks' }),
    'find-authors-by-nationality': Object.freeze({ id: 'find-authors-by-nationality', run: task13, capabilityId: 'knowledge', methodName: 'findAuthorsByNationality' }),
    'find-authors-by-style': Object.freeze({ id: 'find-authors-by-style', run: task14, capabilityId: 'knowledge', methodName: 'findAuthorsByStyle' }),
    'explore': Object.freeze({ id: 'explore', run: task15, capabilityId: 'knowledge', methodName: 'exploreEntity' }),
    'find-works-by-era': Object.freeze({ id: 'find-works-by-era', run: task16, capabilityId: 'history', methodName: 'findWorksByEra' }),
    'find-authors-by-era': Object.freeze({ id: 'find-authors-by-era', run: task17, capabilityId: 'history', methodName: 'findAuthorsByEra' }),
    'get-historical-context': Object.freeze({ id: 'get-historical-context', run: task18, capabilityId: 'history', methodName: 'getHistoricalContext' }),
    'compare-entities': Object.freeze({ id: 'compare-entities', run: task19, capabilityId: 'comparison', methodName: 'compare' }),
    'find-common-thread': Object.freeze({ id: 'find-common-thread', run: task20, capabilityId: 'comparison', methodName: 'findCommonThread' }),
    'praise-work': Object.freeze({ id: 'praise-work', run: task21, capabilityId: 'khuc-tan-thuong', methodName: 'analyze' }),
    'open-depth': Object.freeze({ id: 'open-depth', run: task23, capabilityId: 'goi-mo', methodName: 'analyze' }),
    'analyze-work': Object.freeze({ id: 'analyze-work', run: task25, capabilityId: 'analysis', methodName: 'analyze' }),
    'fortune': Object.freeze({ id: 'fortune', run: task26, capabilityId: 'fortune', methodName: 'getFortune' }),
    'translate-work': Object.freeze({ id: 'translate-work', run: task27, capabilityId: 'translation', methodName: 'translate' }),
    'get-character-info': Object.freeze({ id: 'get-character-info', run: task28, capabilityId: 'character', methodName: 'getCharacterInfo' }),
    'quick-literary-comment': Object.freeze({ id: 'quick-literary-comment', run: task29, capabilityId: 'literature', methodName: 'quickComment' }),
    'program-architecture': Object.freeze({ id: 'program-architecture', run: task30, capabilityId: 'programming', methodName: 'designArchitecture' }),
    'review-code-diff': Object.freeze({ id: 'review-code-diff', run: task31, capabilityId: 'programming', methodName: 'reviewCodeDiff' }),
    'map-code-dependencies': Object.freeze({ id: 'map-code-dependencies', run: task32, capabilityId: 'programming', methodName: 'mapDependencies' }),
    'audit-code-security': Object.freeze({ id: 'audit-code-security', run: task33, capabilityId: 'programming', methodName: 'auditCodeSecurity' }),
    'evaluate-expression': Object.freeze({ id: 'evaluate-expression', run: task34, capabilityId: 'math-simulator', methodName: 'evaluateExpression' }),
    'simulate-math': Object.freeze({ id: 'simulate-math', run: task35, capabilityId: 'math-simulator', methodName: 'simulate' }),
    'build-chart': Object.freeze({ id: 'build-chart', run: task36, capabilityId: 'visualization', methodName: 'buildChart' }),
    'build-dashboard': Object.freeze({ id: 'build-dashboard', run: task37, capabilityId: 'visualization', methodName: 'buildDashboard' }),
    'exact-binomial-probability': Object.freeze({ id: 'exact-binomial-probability', run: task38, capabilityId: 'math-simulator', methodName: 'exactBinomialProbability' })
});

export const MocTaskRegistry = Object.freeze({
    getAllTaskIds() { return Object.keys(tasks); },
    getTaskInfo(id) {
        if (typeof id !== 'string') return null;
        const key = id.trim();
        const alias = taskAliases[key];
        const task = tasks[alias?.target || key];
        if (!task) return null;
        return alias
            ? {
                ...task,
                id: key,
                canonicalId: task.id,
                aliasOf: task.id,
                mode: alias.mode,
                run: (input, context = {}) => task.run(input, { ...context, mode: alias.mode })
            }
            : task;
    },
    getTaskRoute(id) {
        const task = this.getTaskInfo(id);
        return task ? { taskId: task.canonicalId || task.id, requestedTaskId: task.canonicalId ? task.id : undefined, capabilityId: task.capabilityId, methodName: task.methodName, ...(task.mode ? { mode: task.mode, aliasOf: task.aliasOf } : {}) } : null;
    },
    run(taskId, ...args) {
        const key = typeof taskId === 'string' ? taskId.trim() : '';
        const alias = taskAliases[key];
        const task = tasks[alias?.target || key];
        if (!task) return { ok: false, status: 'unavailable', code: 'TASK_NOT_REGISTERED', taskId };
        if (alias) {
            const input = args[0];
            const context = args[1] && typeof args[1] === 'object' && !Array.isArray(args[1]) ? args[1] : {};
            return task.run(input, { ...context, mode: alias.mode });
        }
        return task.run(...args);
    },
    validate() {
        const invalid = [];
        const handlers = new Map();
        for (const [id, task] of Object.entries(tasks)) {
            if (task.id !== id || typeof task.run !== 'function'
                || typeof task.capabilityId !== 'string' || !task.capabilityId
                || typeof task.methodName !== 'string' || !task.methodName) {
                invalid.push({ id, reason: 'task-contract-invalid' });
                continue;
            }
            const previous = handlers.get(task.run);
            if (previous) {
                invalid.push({ id, reason: 'task-handler-reused', sharedWith: previous });
            } else {
                handlers.set(task.run, id);
            }
        }
        return {
            totalTasks: Object.keys(tasks).length,
            uniqueHandlers: handlers.size,
            invalid,
            totalAliases: Object.keys(taskAliases).length,
            invalidAliases: Object.entries(taskAliases).filter(([id, alias]) => !id || !tasks[alias.target] || !['praise', 'open-depth'].includes(alias.mode)).map(([id]) => id)
        };
    }
});

export function runMocTask(taskId, ...args) { return MocTaskRegistry.run(taskId, ...args); }
export function getAllMocTaskIds() { return MocTaskRegistry.getAllTaskIds(); }
