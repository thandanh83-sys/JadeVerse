/**
 * MỘC ECOSYSTEM — hierarchical specialist groups controlled by Mộc.
 *
 * These are application-level specialist units over existing capabilities,
 * not separate language models or autonomous processes. All execution is
 * invoked through Mộc's capability gateway.
 */

const AI_DEFINITIONS = Object.freeze([
    Object.freeze({
        id: 'van-hoc',
        name: 'AI Văn học',
        masterId: 'master-van-hoc',
        masterName: 'Master Văn học',
        description: 'Nhóm năng lực đọc, tra cứu và cảm thụ văn học.',
        modules: Object.freeze(['literature', 'poetics', 'character', 'khuc-tan-thuong', 'goi-mo', 'fortune'])
    }),
    Object.freeze({
        id: 'ngu-lieu',
        name: 'AI Ngữ liệu',
        masterId: 'master-ngu-lieu',
        masterName: 'Master Ngữ liệu',
        description: 'Nhóm năng lực truy xuất và xử lý quan hệ dữ liệu.',
        modules: Object.freeze(['knowledge', 'history'])
    }),
    Object.freeze({
        id: 'hoc-thuat',
        name: 'AI Học thuật',
        masterId: 'master-hoc-thuat',
        masterName: 'Master Học thuật',
        description: 'Nhóm năng lực phân tích, đối chiếu và chuyển ngữ.',
        modules: Object.freeze(['analysis', 'comparison'])
    }),
    Object.freeze({
        id: 'kiem-dinh',
        name: 'AI Kiểm định',
        masterId: 'master-kiem-dinh',
        masterName: 'Master Kiểm định',
        description: 'Nhóm kiểm tra hợp đồng đầu ra và tính toàn vẹn registry.',
        modules: Object.freeze(['verification'])
    }),
    Object.freeze({
        id: 'suy-luan',
        name: 'AI Suy luận',
        masterId: 'master-suy-luan',
        masterName: 'Master Suy luận',
        description: 'Nhóm suy luận qua adapter mô hình cục bộ do Mộc quản lý.',
        modules: Object.freeze(['inference'])
    }),
    Object.freeze({
        id: 'ngon-ngu',
        name: 'AI Ngôn ngữ',
        masterId: 'master-ngon-ngu',
        masterName: 'Master Ngôn ngữ',
        description: 'Nhóm chuyển ngữ; module hiện tại đang ở trạng thái giới hạn.',
        modules: Object.freeze(['translation'])
    }),
    Object.freeze({
        id: 'game',
        name: 'AI Game',
        masterId: 'master-game',
        masterName: 'Master Game',
        description: 'Nhóm điều hành trò chơi, phiên chơi, câu hỏi và đánh giá.',
        modules: Object.freeze(['games'])
    })
]);

const INTERNAL_MODULES = Object.freeze({
    verification: Object.freeze({
        methods: Object.freeze(['verifyResult', 'validateCapabilityRegistry'])
    }),
    inference: Object.freeze({
        methods: Object.freeze(['infer', 'getStatus'])
    }),
    games: Object.freeze({
        methods: Object.freeze(['getModes', 'start', 'next', 'submit', 'respond', 'finish', 'getSession'])
    })
});

function safeText(value, fallback = '') {
    return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

export function createMocEcosystem({
    capabilityRegistry,
    invokeCapability,
    invokeCapabilitySync,
    verifyResult,
    getGovernanceSnapshot,
    internalModuleHandlers = {}
} = {}) {
    if (!capabilityRegistry || typeof capabilityRegistry.getCapabilityInfo !== 'function') {
        throw new TypeError('MocEcosystem cần capabilityRegistry hợp lệ.');
    }
    if (typeof invokeCapability !== 'function') {
        throw new TypeError('MocEcosystem cần cổng invokeCapability của Mộc.');
    }

    const definitions = new Map(AI_DEFINITIONS.map(item => [item.id, item]));
    const auditLog = [];
    let sequence = 0;

    function record(event) {
        auditLog.push(Object.freeze({
            sequence: ++sequence,
            timestamp: Date.now(),
            ...event
        }));
        if (auditLog.length > 200) auditLog.splice(0, auditLog.length - 200);
    }

    function getModuleInfo(moduleId) {
        if (INTERNAL_MODULES[moduleId]) {
            const names = { verification: 'Bộ kiểm định Mộc', inference: 'Bộ suy luận cục bộ', games: 'Bộ điều hành trò chơi' };
            const handlers = internalModuleHandlers[moduleId] || {};
            const handlersReady = INTERNAL_MODULES[moduleId].methods.every(method => typeof handlers[method] === 'function');
            const runtimeStatus = moduleId === 'inference' && typeof handlers.getStatus === 'function'
                ? handlers.getStatus()
                : null;
            return {
                id: moduleId,
                name: names[moduleId] || moduleId,
                methods: INTERNAL_MODULES[moduleId].methods,
                status: moduleId === 'inference' && !runtimeStatus?.connected
                    ? 'runtime-disconnected'
                    : 'available',
                internal: true,
                available: moduleId === 'verification' || handlersReady
            };
        }
        const info = capabilityRegistry.getCapabilityInfo(moduleId);
        if (!info) return null;
        return {
            id: moduleId,
            name: info.name || moduleId,
            methods: Object.freeze(Object.keys(info.methods || {})),
            status: info.status || 'available',
            internal: false
        };
    }

    function getAgentProfile(agentId) {
        const definition = definitions.get(agentId);
        if (!definition) return null;
        return Object.freeze({
            id: definition.id,
            name: definition.name,
            description: definition.description,
            master: Object.freeze({
                id: definition.masterId,
                name: definition.masterName,
                reportsTo: 'moc'
            }),
            modules: Object.freeze(definition.modules.map(moduleId => {
                const info = getModuleInfo(moduleId);
                return Object.freeze({
                    id: moduleId,
                    name: info?.name || moduleId,
                    methods: info?.methods || Object.freeze([]),
                    status: info?.status || 'available',
                    available: Boolean(info && (info.available ?? true))
                });
            }))
        });
    }

    function listAgents() {
        return AI_DEFINITIONS.map(item => getAgentProfile(item.id));
    }

    function getMaster(agentId) {
        const definition = definitions.get(agentId);
        if (!definition) return null;
        return Object.freeze({
            id: definition.masterId,
            name: definition.masterName,
            reportsTo: 'moc',
            role: 'specialist-master',
            getProfile: () => getAgentProfile(agentId),
            listModules: () => getAgentProfile(agentId)?.modules || [],
            authorize: (moduleId, methodName) => {
                const moduleKey = safeText(moduleId);
                const methodKey = safeText(methodName);
                const allowed = definition.modules.includes(moduleKey);
                const info = allowed ? getModuleInfo(moduleKey) : null;
                const methodAllowed = Boolean(info && info.methods.includes(methodKey));
                return Object.freeze({
                    allowed: allowed && methodAllowed,
                    agentId,
                    masterId: definition.masterId,
                    moduleId: moduleKey,
                    method: methodKey,
                    reason: !allowed ? 'module-out-of-scope' : (!methodAllowed ? 'method-not-registered' : null)
                });
            },
            getStatus: () => {
                const profile = getAgentProfile(agentId);
                return Object.freeze({
                    agentId,
                    masterId: definition.masterId,
                    ready: Boolean(profile && profile.modules.every(module => module.available)),
                    moduleCount: profile?.modules.length || 0
                });
            }
        });
    }

    function findSpecialistForModule(moduleId) {
        const key = safeText(moduleId);
        for (const definition of AI_DEFINITIONS) {
            if (definition.modules.includes(key)) {
                return Object.freeze({ agentId: definition.id, masterId: definition.masterId });
            }
        }
        return null;
    }

    function getStatus() {
        const agents = listAgents();
        const modules = agents.flatMap(agent => agent.modules.map(module => ({
            agentId: agent.id,
            moduleId: module.id,
            available: module.available,
            status: module.status
        })));
        const degradedModules = modules.filter(module => module.status !== 'available');
        const registryReady = modules.every(module => module.available);
        return Object.freeze({
            ok: registryReady,
            operational: registryReady && degradedModules.length === 0,
            degradedModules,
            hierarchy: 'moc > specialist-master > specialist-ai > module',
            root: 'moc',
            agents: agents.map(agent => ({
                id: agent.id,
                name: agent.name,
                master: agent.master.name,
                modules: agent.modules.map(module => module.id),
                ready: agent.modules.every(module => module.available),
                moduleStatuses: agent.modules.map(module => ({ id: module.id, status: module.status }))
            })),
            auditEntries: auditLog.length
        });
    }

    async function delegateFromMoc(agentId, moduleId, methodName, args = [], options = {}) {
        const definition = definitions.get(safeText(agentId));
        const moduleKey = safeText(moduleId);
        const methodKey = safeText(methodName);
        if (!Array.isArray(args)) {
            return { ok: false, status: 'denied', code: 'ARGS_MUST_BE_ARRAY' };
        }
        if (!definition) {
            record({ actor: 'moc', action: 'delegate', status: 'denied', reason: 'unknown-agent', agentId });
            return { ok: false, status: 'denied', code: 'UNKNOWN_AGENT', agentId };
        }
        const authorization = getMaster(agentId).authorize(moduleKey, methodKey);
        if (!authorization.allowed) {
            record({ actor: definition.masterId, action: 'authorize', status: 'denied', reason: authorization.reason, agentId, moduleId: moduleKey, method: methodKey });
            return {
                ok: false,
                status: 'denied',
                code: authorization.reason === 'module-out-of-scope' ? 'MODULE_OUT_OF_SCOPE' : 'METHOD_NOT_REGISTERED',
                agentId,
                moduleId: moduleKey,
                method: methodKey
            };
        }

        const startedAt = Date.now();
        record({
            actor: 'moc',
            action: 'delegate',
            status: 'started',
            agentId,
            masterId: definition.masterId,
            moduleId: moduleKey,
            method: methodKey
        });

        try {
            let result;
            if (moduleKey === 'verification') {
                if (methodKey === 'verifyResult') {
                    if (typeof verifyResult !== 'function') {
                        return { ok: false, status: 'unavailable', code: 'VERIFIER_UNAVAILABLE' };
                    }
                    result = verifyResult(args[0]);
                } else {
                    result = capabilityRegistry.validate();
                }
            } else if (INTERNAL_MODULES[moduleKey]) {
                const handler = internalModuleHandlers[moduleKey]?.[methodKey];
                if (typeof handler !== 'function') {
                    return { ok: false, status: 'unavailable', code: 'INTERNAL_MODULE_HANDLER_UNAVAILABLE', agentId, moduleId: moduleKey, method: methodKey };
                }
                result = await handler(args, options);
            } else {
                result = await invokeCapability(moduleKey, methodKey, args, options);
            }

            record({
                actor: definition.masterId,
                action: 'execute-module',
                status: 'completed',
                agentId,
                moduleId: moduleKey,
                method: methodKey,
                durationMs: Date.now() - startedAt
            });
            return {
                ok: true,
                status: 'completed',
                agentId,
                masterId: definition.masterId,
                moduleId: moduleKey,
                method: methodKey,
                result
            };
        } catch (error) {
            record({
                actor: definition.masterId,
                action: 'execute-module',
                status: 'failed',
                agentId,
                moduleId: moduleKey,
                method: methodKey,
                error: error?.message || 'unknown-error',
                durationMs: Date.now() - startedAt
            });
            return {
                ok: false,
                status: 'failed',
                code: 'SPECIALIST_EXECUTION_FAILED',
                agentId,
                moduleId: moduleKey,
                method: methodKey,
                error: error?.message || 'Lỗi không xác định.'
            };
        }
    }

    function delegateSyncFromMoc(agentId, moduleId, methodName, args = [], options = {}) {
        const definition = definitions.get(safeText(agentId));
        const moduleKey = safeText(moduleId);
        const methodKey = safeText(methodName);
        if (!Array.isArray(args)) return { ok: false, status: 'denied', code: 'ARGS_MUST_BE_ARRAY' };
        if (!definition) return { ok: false, status: 'denied', code: 'UNKNOWN_AGENT', agentId };
        const authorization = getMaster(agentId).authorize(moduleKey, methodKey);
        if (!authorization.allowed) {
            record({ actor: definition.masterId, action: 'authorize-sync', status: 'denied', reason: authorization.reason, agentId, moduleId: moduleKey, method: methodKey });
            return {
                ok: false,
                status: 'denied',
                code: authorization.reason === 'module-out-of-scope' ? 'MODULE_OUT_OF_SCOPE' : 'METHOD_NOT_REGISTERED',
                agentId,
                moduleId: moduleKey,
                method: methodKey
            };
        }
        if (moduleKey === 'verification' || (!INTERNAL_MODULES[moduleKey] && typeof invokeCapabilitySync !== 'function')) {
            return { ok: false, status: 'unavailable', code: 'SYNC_MODULE_UNAVAILABLE' };
        }
        const startedAt = Date.now();
        record({ actor: definition.masterId, action: 'execute-module-sync', status: 'started', agentId, moduleId: moduleKey, method: methodKey });
        try {
            let result;
            if (INTERNAL_MODULES[moduleKey]) {
                const handler = internalModuleHandlers[moduleKey]?.[methodKey];
                if (typeof handler !== 'function') {
                    return { ok: false, status: 'unavailable', code: 'INTERNAL_MODULE_HANDLER_UNAVAILABLE' };
                }
                result = handler(args, options);
                if (result && typeof result.then === 'function') {
                    return { ok: false, status: 'unavailable', code: 'SYNC_MODULE_ASYNC' };
                }
            } else {
                result = invokeCapabilitySync(moduleKey, methodKey, args, options);
            }
            record({ actor: definition.masterId, action: 'execute-module-sync', status: 'completed', agentId, moduleId: moduleKey, method: methodKey, durationMs: Date.now() - startedAt });
            return { ok: true, status: 'completed', agentId, masterId: definition.masterId, moduleId: moduleKey, method: methodKey, result };
        } catch (error) {
            record({ actor: definition.masterId, action: 'execute-module-sync', status: 'failed', agentId, moduleId: moduleKey, method: methodKey, error: error?.message || 'unknown-error', durationMs: Date.now() - startedAt });
            return { ok: false, status: 'failed', code: 'SPECIALIST_EXECUTION_FAILED', error: error?.message || 'Lỗi không xác định.' };
        }
    }

    const masterTruong = Object.freeze({
        id: 'master-truong',
        name: 'Master Trường',
        reportsTo: 'moc',
        role: 'governance-support',
        audit() {
            const snapshot = typeof getGovernanceSnapshot === 'function'
                ? getGovernanceSnapshot()
                : getStatus();
            record({ actor: 'master-truong', action: 'audit', status: 'completed' });
            return snapshot;
        },
        getReport() {
            return Object.freeze({
                hierarchy: getStatus(),
                recentActivity: auditLog.slice(-30).map(item => ({ ...item }))
            });
        }
    });

    return Object.freeze({
        root: Object.freeze({ id: 'moc', name: 'Mộc', role: 'ai-chief', unrestricted: true }),
        masterTruong,
        listAgents,
        getAgent: getAgentProfile,
        getMaster,
        findSpecialistForModule,
        getStatus,
        getAuditLog: () => auditLog.map(item => ({ ...item })),
        delegateFromMoc,
        delegateSyncFromMoc
    });
}

export const MOC_ECOSYSTEM_DEFINITIONS = AI_DEFINITIONS;
