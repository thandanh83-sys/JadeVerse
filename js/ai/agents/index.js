/**
 * Compatibility facade for the former Agent registry.
 * Canonical implementations and metadata now live in ../capabilities/.
 */
import { MocCapabilityMap, MocCapabilityRegistry, MocCapabilityIntentPatterns } from '../capabilities/index.js';
import { AnalysisAgent } from '../capabilities/analysis.js';
import { CharacterAgent } from '../capabilities/character.js';
import { ComparisonAgent } from '../capabilities/comparison.js';
import { FortuneAgent } from '../capabilities/fortune.js';
import { GoiMoAgent } from '../capabilities/goi-mo.js';
import { HistoryAgent } from '../capabilities/history.js';
import { KhucTanThuongAgent } from '../capabilities/khuc-tan-thuong.js';
import { KnowledgeAgent } from '../capabilities/knowledge.js';
import { LiteratureAgent } from '../capabilities/literature.js';
import { PoeticsAgent } from '../capabilities/poetics.js';
import { TranslationAgent } from '../capabilities/translation.js';
export { AnalysisAgent, CharacterAgent, ComparisonAgent, FortuneAgent, GoiMoAgent, HistoryAgent, KhucTanThuongAgent, KnowledgeAgent, LiteratureAgent, PoeticsAgent, TranslationAgent };
export const AgentMap = MocCapabilityMap;
export const DynamicIntentPatterns = MocCapabilityIntentPatterns;
const agents = Object.create(null);
for (const id of MocCapabilityRegistry.getAllCapabilityIds()) {
    const info = MocCapabilityRegistry.getCapabilityInfo(id);
    agents[id] = {
        id: 'agent:' + id, key: id, name: info.name, description: info.description,
        capabilities: { ...info.methods }, canRead: [...info.dataScopes],
        canDelegate: [...info.delegatedCapabilities]
    };
    Object.defineProperty(agents[id], 'specialDetector', {
        enumerable: true,
        configurable: true,
        get() { return info.specialDetector; },
        set(value) { info.specialDetector = typeof value === 'function' ? value : null; }
    });
}
export const AgentRegistry = {
    agents,
    getAllAgentKeys() { return MocCapabilityRegistry.getAllCapabilityIds(); },
    getAgentInfo(id) { return agents[id] || null; },
    findAgentForTask(task) { return MocCapabilityRegistry.findCapabilityForTask(task); },
    getMethodName(id, task) { return MocCapabilityRegistry.getMethodName(id, task); },
    canDelegate(fromId, toId) { return MocCapabilityRegistry.canDelegateWithin(fromId, toId); },
    validate() {
        const result = MocCapabilityRegistry.validate();
        return { totalAgents: result.totalCapabilities, invalid: result.invalid, reasons: result.reasons };
    }
};
