/**
 * MỘC CAPABILITY REGISTRY — canonical implementation surface.
 * Specialist implementations live here; legacy Agent APIs are derived facades.
 */
import { AnalysisAgent } from './analysis.js';
import { CharacterAgent } from './character.js';
import { ComparisonAgent } from './comparison.js';
import { FortuneAgent } from './fortune.js';
import { GoiMoAgent } from './goi-mo.js';
import { HistoryAgent } from './history.js';
import { KhucTanThuongAgent } from './khuc-tan-thuong.js';
import { KnowledgeAgent } from './knowledge.js';
import { LiteratureAgent } from './literature.js';
import { PoeticsAgent } from './poetics.js';
import { TranslationAgent } from './translation.js';
const moduleMap = Object.freeze({
    'analysis': AnalysisAgent,
    'character': CharacterAgent,
    'comparison': ComparisonAgent,
    'fortune': FortuneAgent,
    'goi-mo': GoiMoAgent,
    'history': HistoryAgent,
    'khuc-tan-thuong': KhucTanThuongAgent,
    'knowledge': KnowledgeAgent,
    'literature': LiteratureAgent,
    'poetics': PoeticsAgent,
    'translation': TranslationAgent,
});
const capabilityRecords = Object.create(null);
const intentPatterns = Object.create(null);
for (const [id, implementation] of Object.entries(moduleMap)) {
    const info = implementation && implementation.agentInfo;
    if (!info || typeof info !== 'object') continue;
    const methods = info.capabilities && typeof info.capabilities === 'object' ? { ...info.capabilities } : {};
    const specialDetector = typeof info.specialDetector === 'function' ? info.specialDetector : null;
    capabilityRecords[id] = Object.freeze({
        id, key: id, name: info.name || id, description: info.description || '',
        methods: Object.freeze(methods),
        dataScopes: Object.freeze(Array.isArray(info.canRead) ? [...info.canRead] : []),
        delegatedCapabilities: Object.freeze(Array.isArray(info.canDelegate) ? [...info.canDelegate] : []),
        specialDetector, intentDetector: specialDetector
    });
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
        const reasons = {};
        for (const id of this.getAllCapabilityIds()) {
            const info = this.getCapabilityInfo(id);
            const implementation = MocCapabilityMap[id];
            if (!implementation) { invalid.push(id); reasons[id] = 'Không có module triển khai năng lực.'; continue; }
            if (!info || Object.keys(info.methods).length === 0) { invalid.push(id); reasons[id] = 'Năng lực không khai báo method.'; continue; }
            for (const [task, methodName] of Object.entries(info.methods)) {
                if (typeof methodName !== 'string' || !methodName || typeof implementation[methodName] !== 'function') {
                    invalid.push(id); reasons[id] = 'Task "' + task + '" trỏ tới method không tồn tại.'; break;
                }
            }
        }
        return { totalCapabilities: this.getAllCapabilityIds().length, invalid: [...new Set(invalid)], reasons };
    }
};
export function getMocCapabilityInfo(id) { return MocCapabilityRegistry.getCapabilityInfo(id); }
