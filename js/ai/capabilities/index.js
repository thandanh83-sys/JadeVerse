/**
 * MỘC CAPABILITY REGISTRY — canonical implementation surface.
 * Canonical specialist capability implementations owned by Mộc live here.
 */
import { LiteratureCapability } from './literature.js';
import { PoeticsCapability } from './poetics.js';
import { AnalysisCapability } from './analysis.js';
import { FortuneCapability } from './fortune.js';
import { KnowledgeCapability } from './knowledge.js';
import { HistoryCapability } from './history.js';
import { TranslationCapability } from './translation.js';
import { CharacterCapability } from './character.js';
import { ComparisonCapability } from './comparison.js';
import { KhucTanThuongCapability } from './khuc-tan-thuong.js';
import { GoiMoCapability } from './goi-mo.js';
import { ProgrammingCapability } from './programming.js';
import { MathSimulatorCapability } from './math-simulator.js';
import { VisualizationCapability } from './visualization.js';
import { MocTaskRegistry } from './tasks/index.js';
const moduleMap = Object.freeze({
    'literature': LiteratureCapability,
    'poetics': PoeticsCapability,
    'analysis': AnalysisCapability,
    'fortune': FortuneCapability,
    'knowledge': KnowledgeCapability,
    'history': HistoryCapability,
    'translation': TranslationCapability,
    'character': CharacterCapability,
    'comparison': ComparisonCapability,
    'khuc-tan-thuong': KhucTanThuongCapability,
    'goi-mo': GoiMoCapability,
    'programming': ProgrammingCapability,
    'math-simulator': MathSimulatorCapability,
    'visualization': VisualizationCapability,
});
const capabilityRecords = Object.create(null);
const intentPatterns = Object.create(null);
for (const [id, implementation] of Object.entries(moduleMap)) {
    const info = implementation && implementation.capabilityInfo;
    if (!info || typeof info !== 'object') continue;
    const methods = info.capabilities && typeof info.capabilities === 'object' ? { ...info.capabilities } : {};
    const specialDetector = typeof info.specialDetector === 'function' ? info.specialDetector : null;
    capabilityRecords[id] = {
        id, key: id, name: info.name || id, description: info.description || '',
        methods: Object.freeze(methods),
        dataScopes: Object.freeze(Array.isArray(info.canRead) ? [...info.canRead] : []),
        delegatedCapabilities: Object.freeze(Array.isArray(info.canDelegate) ? [...info.canDelegate] : []),
        specialDetector, intentDetector: specialDetector
    };
    if (info.intentPatterns && typeof info.intentPatterns === 'object') {
        for (const [intent, values] of Object.entries(info.intentPatterns)) {
            if (!Array.isArray(values)) continue;
            const valid = values.filter(value => typeof value === 'string' && value.trim()).map(value => value.trim());
            if (valid.length) intentPatterns[intent] = [...new Set([...(intentPatterns[intent] || []), ...valid])];
        }
    }
}
export const MocCapabilityMap = moduleMap;
export const MocCapabilityIntentPatterns = Object.freeze(intentPatterns);
export const MocCapabilityRegistry = {
    getCapabilityInfo(id) { return typeof id === 'string' ? capabilityRecords[id.trim()] || null : null; },
    getAllCapabilityIds() { return Object.keys(capabilityRecords); },
    findCapabilityForTask(task) {
        if (typeof task !== 'string' || !task.trim()) return null;
        return this.getAllCapabilityIds().find(id => Boolean(this.getCapabilityInfo(id)?.methods[task.trim()])) || null;
    },
    getMethodName(id, task) {
        if (typeof task !== 'string' || !task.trim()) return null;
        return this.getCapabilityInfo(id)?.methods[task.trim()] || null;
    },
    canDelegateWithin(fromId, toId) {
        return this.getCapabilityInfo(fromId)?.delegatedCapabilities.includes(toId) || false;
    },
    validate() {
        const invalid = [];
        const invalidTasks = [];
        const reasons = {};
        const capabilityIds = this.getAllCapabilityIds();
        const taskIds = MocTaskRegistry.getAllTaskIds();

        for (const id of capabilityIds) {
            const info = this.getCapabilityInfo(id);
            const implementation = MocCapabilityMap[id];
            if (!implementation) {
                invalid.push(id);
                reasons[id] = 'Không có module triển khai năng lực.';
                continue;
            }
            if (!info || Object.keys(info.methods).length === 0) {
                invalid.push(id);
                reasons[id] = 'Năng lực không khai báo method.';
                continue;
            }
            for (const [taskId, methodName] of Object.entries(info.methods)) {
                if (typeof methodName !== 'string' || !methodName || typeof implementation[methodName] !== 'function') {
                    invalid.push(id);
                    reasons[id] = 'Task "' + taskId + '" trỏ tới method không tồn tại.';
                    continue;
                }
                const route = MocTaskRegistry.getTaskRoute(taskId);
                if (!route) {
                    invalidTasks.push({ id: taskId, reason: 'task-route-missing', capabilityId: id, methodName });
                } else if (route.capabilityId !== id || route.methodName !== methodName) {
                    invalidTasks.push({ id: taskId, reason: 'task-route-mismatch', expected: { capabilityId: id, methodName }, actual: route });
                }
            }
        }

        for (const taskId of taskIds) {
            const route = MocTaskRegistry.getTaskRoute(taskId);
            const implementation = route ? MocCapabilityMap[route.capabilityId] : null;
            if (!route || !implementation || typeof implementation[route.methodName] !== 'function') {
                invalidTasks.push({ id: taskId, reason: 'task-target-missing' });
                continue;
            }
            const declaredMethod = this.getCapabilityInfo(route.capabilityId)?.methods[taskId];
            if (declaredMethod !== route.methodName) {
                invalidTasks.push({ id: taskId, reason: 'task-not-declared-by-capability' });
            }
        }

        return {
            ok: invalid.length === 0 && invalidTasks.length === 0,
            totalCapabilities: capabilityIds.length,
            totalTasks: taskIds.length,
            invalid: [...new Set(invalid)],
            invalidTasks,
            reasons
        };
    }
};
export function getMocCapabilityInfo(id) { return MocCapabilityRegistry.getCapabilityInfo(id); }

export { MocTaskRegistry, runMocTask, getAllMocTaskIds } from './tasks/index.js';
