/**
 * MỘC CAPABILITY REGISTRY
 *
 * Mộc quản lý một bản đồ năng lực thống nhất. Trong giai đoạn chuyển tiếp,
 * các module chuyên môn hiện hữu được bọc thành capability adapter để giữ
 * nguyên hành vi và chữ ký hàm; chúng không tự điều phối hoặc tạo luồng AI
 * độc lập.
 */
import { AgentMap, AgentRegistry } from '../agents/index.js';

const moduleMap = Object.create(null);
const capabilityRecords = Object.create(null);
const intentPatterns = Object.create(null);

function createCapabilityAdapter(id, implementation, sourceInfo) {
    const adapter = {};

    for (const [name, value] of Object.entries(implementation)) {
        if (name === 'agentInfo') continue;
        adapter[name] = typeof value === 'function'
            ? (...args) => {
                // Resolve the implementation at call time so instrumentation,
                // tests and controlled runtime patches keep the original contract.
                const current = implementation[name];
                if (typeof current !== 'function') {
                    throw new TypeError(`Capability "${id}" method "${name}" is not callable.`);
                }
                return current.apply(implementation, args);
            }
            : value;
    }

    const methods = sourceInfo.capabilities && typeof sourceInfo.capabilities === 'object'
        ? { ...sourceInfo.capabilities }
        : {};
    const delegatedCapabilities = Array.isArray(sourceInfo.canDelegate)
        ? [...sourceInfo.canDelegate]
        : [];
    const dataScopes = Array.isArray(sourceInfo.canRead)
        ? [...sourceInfo.canRead]
        : [];

    adapter.capabilityInfo = Object.freeze({
        id,
        key: id,
        name: sourceInfo.name || id,
        description: sourceInfo.description || '',
        methods: Object.freeze(methods),
        dataScopes: Object.freeze(dataScopes),
        delegatedCapabilities: Object.freeze(delegatedCapabilities)
    });

    return adapter;
}

for (const id of AgentRegistry.getAllAgentKeys()) {
    const implementation = AgentMap[id];
    const sourceInfo = implementation?.agentInfo || AgentRegistry.getAgentInfo(id);
    if (!implementation || !sourceInfo || typeof sourceInfo !== 'object') continue;

    const adapter = createCapabilityAdapter(id, implementation, sourceInfo);
    moduleMap[id] = adapter;
    capabilityRecords[id] = adapter.capabilityInfo;

    const patterns = implementation.agentInfo?.intentPatterns;
    if (patterns && typeof patterns === 'object') {
        for (const [intent, values] of Object.entries(patterns)) {
            if (!Array.isArray(values)) continue;
            const valid = values.filter(value => typeof value === 'string' && value.trim())
                .map(value => value.trim());
            if (valid.length) {
                intentPatterns[intent] = [...new Set([...(intentPatterns[intent] || []), ...valid])];
            }
        }
    }
}

export const MocCapabilityMap = moduleMap;
export const MocCapabilityIntentPatterns = intentPatterns;

export const MocCapabilityRegistry = {
    getCapabilityInfo(id) {
        return typeof id === 'string' ? capabilityRecords[id.trim()] || null : null;
    },

    getAllCapabilityIds() {
        return Object.keys(capabilityRecords);
    },

    findCapabilityForTask(task) {
        if (typeof task !== 'string' || !task.trim()) return null;
        return this.getAllCapabilityIds().find(id => {
            const info = this.getCapabilityInfo(id);
            return Boolean(info?.methods[task.trim()]);
        }) || null;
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

            for (const [task, methodName] of Object.entries(info.methods)) {
                if (typeof methodName !== 'string' || !methodName
                    || typeof implementation[methodName] !== 'function') {
                    invalid.push(id);
                    reasons[id] = `Task "${task}" trỏ tới method không tồn tại.`;
                    break;
                }
            }
        }

        const sourceValidation = AgentRegistry.validate();
        for (const id of sourceValidation.invalid || []) {
            if (!invalid.includes(id)) invalid.push(id);
            reasons[id] = sourceValidation.reasons?.[id] || 'Agent registry nguồn không hợp lệ.';
        }

        return {
            totalCapabilities: this.getAllCapabilityIds().length,
            invalid: [...new Set(invalid)],
            reasons
        };
    }
};

export function getMocCapabilityInfo(id) {
    return MocCapabilityRegistry.getCapabilityInfo(id);
}
