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
        id: 'trich-xuat',
        name: 'AI Trích xuất dữ liệu',
        masterId: 'master-trich-xuat',
        masterName: 'Master Trích xuất',
        description: 'Nhóm trích xuất, lọc, chiếu trường và kiểm tra cấu trúc dữ liệu qua DataHub.',
        modules: Object.freeze(['data-extraction'])
    }),
    Object.freeze({
        id: 'hoc-thuat',
        name: 'AI Học thuật',
        masterId: 'master-hoc-thuat',
        masterName: 'Master Học thuật',
        description: 'Nhóm năng lực phân tích và đối chiếu chuyên môn.',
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

const COLLABORATION_GUIDANCE = Object.freeze({
    'van-hoc': 'Phối hợp: nhận dữ liệu và ID nguồn từ AI Ngữ liệu; nhờ AI Học thuật kiểm tra lập luận; nhờ AI Ngôn ngữ rà soát diễn đạt; gửi khẳng định quan trọng cho AI Kiểm định. Tách dữ kiện khỏi diễn giải.',
    'ngu-lieu': 'Phối hợp: cung cấp bản ghi, ID, trường dữ liệu, nguồn và trạng thái xác minh cho các nhóm; dùng AI Trích xuất dữ liệu khi cần lọc hoặc lấy tập trường có cấu trúc; không tự điền dữ liệu thiếu; báo rõ không tìm thấy.',
    'trich-xuat': 'Trích xuất bản ghi và trường dữ liệu qua API DataHub được cho phép; giữ nguyên ID và giá trị nguồn; hỗ trợ AI Ngữ liệu tạo tập dữ liệu có cấu trúc; không tự suy ra trường thiếu, không sửa hoặc ghi đè dữ liệu gốc; báo rõ số bản ghi, phân trang, lỗi và giới hạn.',
    'hoc-thuat': 'Phối hợp: dùng dữ liệu do AI Ngữ liệu cung cấp và phân tích chuyên môn từ AI Văn học; kiểm tra logic, nêu giả định và giới hạn; không biến giả thuyết thành sự kiện.',
    'suy-luan': 'Phối hợp: phân rã vấn đề, nối kết kết quả trước, phát hiện giả định và mâu thuẫn; chỉ dùng model adapter Mộc đã gắn; báo unavailable nếu runtime không kết nối.',
    'game': 'Phối hợp: dùng dữ liệu đã xác minh từ AI Văn học/Ngữ liệu cho thử thách kiến thức; nhờ AI Học thuật thiết kế thử thách và AI Kiểm định rà đáp án. Với chế độ sáng tác, ghi rõ nội dung mới do Mộc tạo; không gán nó thành trích dẫn hoặc dữ kiện của tác phẩm. Không dùng dữ kiện chưa xác minh làm đáp án đúng.',
    'kiem-dinh': 'Phối hợp: kiểm tra cấu trúc, ID nguồn, trạng thái bằng chứng và tính nhất quán; nêu chính xác phạm vi đã kiểm tra; không tuyên bố xác minh sự thật nếu chỉ kiểm tra schema.',
    'ngon-ngu': 'Phối hợp: rà soát ngữ pháp, chính tả, thuật ngữ và sắc thái trên nội dung do nhóm chuyên môn cung cấp; giữ nguyên ý nghĩa; báo giới hạn nếu thiếu công cụ dịch.'
});

const COLLABORATION_RULES = Object.freeze([
    'Chỉ giao tiếp với nhóm khác thông qua AI Điều phối; không gọi trực tiếp AI khác.',
    'Phân biệt dữ kiện, suy luận, giả thuyết và nội dung chưa xác minh.',
    'Không bịa dữ liệu, nguồn, ID hoặc kết quả khi thiếu bằng chứng.',
    'Phản biện bằng căn cứ; nêu mâu thuẫn thay vì tự sửa dữ liệu nguồn.',
    'Báo cáo kết quả, giới hạn và nhu cầu hỗ trợ về Mộc.'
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
    }),
    'data-extraction': Object.freeze({
        methods: Object.freeze(['getDatasetSummary', 'extractRecords', 'extractRecordById', 'extractDetailById', 'validateExtractedRecords'])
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
            const names = { verification: 'Bộ kiểm định Mộc', inference: 'Bộ suy luận cục bộ', games: 'Bộ điều hành trò chơi', 'data-extraction': 'Bộ trích xuất dữ liệu' };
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
            methods: Object.freeze(Object.values(info.methods || {})),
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
            collaborationGuidance: COLLABORATION_GUIDANCE[definition.id],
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

    // AI Điều phối is a Mộc-owned communication broker, not an additional
    // specialist AI or a second root. Only Mộc can start collaboration or relay messages.
    const collaborationMessages = [];
    let collaborationSequence = 0;

    function sendMessageFromMoc({ fromAgentId = 'moc', toAgentId, taskId, message, context = {} } = {}) {
        const recipient = definitions.get(safeText(toAgentId));
        const content = safeText(message);
        // Messages are authored by Mộc's broker only; specialists cannot impersonate one another.
        if (fromAgentId !== 'moc' || !recipient || !content) {
            return { ok: false, status: 'denied', code: 'INVALID_COLLABORATION_MESSAGE' };
        }
        const envelope = Object.freeze({
            id: ++collaborationSequence,
            taskId: safeText(taskId, `collab-${Date.now()}`),
            from: 'moc',
            to: recipient.id,
            channel: 'ai-dieu-phoi',
            message: content,
            context,
            timestamp: Date.now()
        });
        collaborationMessages.push(envelope);
        if (collaborationMessages.length > 300) collaborationMessages.splice(0, collaborationMessages.length - 300);
        record({ actor: 'ai-dieu-phoi', action: 'relay-message', status: 'completed', from: envelope.from, to: envelope.to, taskId: envelope.taskId });
        return { ok: true, message: envelope };
    }

    function getMessagesForAgent(agentId) {
        if (!definitions.has(safeText(agentId))) return [];
        return collaborationMessages
            .filter(item => item.to === agentId)
            .map(item => ({ ...item }));
    }

    async function coordinateFromMoc({ task, participants, context = {}, options = {} } = {}) {
        const taskText = safeText(task);
        if (!taskText || !Array.isArray(participants) || participants.length < 1 || participants.length > AI_DEFINITIONS.length) {
            return { ok: false, status: 'denied', code: 'INVALID_COLLABORATION_PLAN' };
        }
        const seenAgents = new Set();
        const plan = [];
        for (const participant of participants) {
            const agentId = safeText(participant?.agentId);
            const moduleId = safeText(participant?.moduleId);
            const methodName = safeText(participant?.methodName);
            const definition = definitions.get(agentId);
            if (!definition || seenAgents.has(agentId) || !Array.isArray(participant?.args)) {
                return { ok: false, status: 'denied', code: 'INVALID_COLLABORATION_PARTICIPANT', agentId };
            }
            const authorization = getMaster(agentId).authorize(moduleId, methodName);
            if (!authorization.allowed) {
                return { ok: false, status: 'denied', code: 'COLLABORATION_PLAN_NOT_AUTHORIZED', agentId, moduleId, methodName, reason: authorization.reason };
            }
            seenAgents.add(agentId);
            plan.push({ agentId, moduleId, methodName, args: participant.args });
        }

        const taskId = safeText(options.taskId, `collab-${Date.now()}-${++collaborationSequence}`);
        const results = [];
        record({ actor: 'ai-dieu-phoi', action: 'collaboration', status: 'started', taskId, participants: plan.map(item => item.agentId) });

        for (let index = 0; index < plan.length; index += 1) {
            const step = plan[index];
            sendMessageFromMoc({
                toAgentId: step.agentId,
                taskId,
                message: taskText,
                context: { ...context, step: index + 1, totalSteps: plan.length, role: 'specialist-contributor', sharedRules: COLLABORATION_RULES, instructions: COLLABORATION_GUIDANCE[step.agentId] }
            });
            const response = await delegateFromMoc(
                step.agentId,
                step.moduleId,
                step.methodName,
                step.args,
                {
                    ...options,
                    collaboration: {
                        coordinator: 'ai-dieu-phoi',
                        taskId,
                        task: taskText,
                        context,
                        step: index + 1,
                        totalSteps: plan.length,
                        previousResults: results.map(item => ({ agentId: item.agentId, result: item.result })),
                        sharedRules: COLLABORATION_RULES,
                        instructions: COLLABORATION_GUIDANCE[step.agentId]
                    }
                }
            );
            results.push({
                agentId: step.agentId,
                moduleId: step.moduleId,
                methodName: step.methodName,
                ok: Boolean(response?.ok),
                status: response?.status || 'failed',
                result: response?.result,
                error: response?.error || response?.code || null
            });
            record({ actor: 'ai-dieu-phoi', action: 'collaboration-step', status: response?.ok ? 'completed' : 'failed', taskId, agentId: step.agentId, step: index + 1 });
            if (!response?.ok) {
                record({ actor: 'ai-dieu-phoi', action: 'collaboration', status: 'failed', taskId, failedAgentId: step.agentId });
                return { ok: false, status: 'partial', taskId, coordinator: 'ai-dieu-phoi', results };
            }
        }

        record({ actor: 'ai-dieu-phoi', action: 'collaboration', status: 'completed', taskId, participants: plan.map(item => item.agentId) });
        return { ok: true, status: 'completed', taskId, coordinator: 'ai-dieu-phoi', results };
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
        delegateSyncFromMoc,
        coordinateFromMoc,
        sendMessageFromMoc,
        getMessagesForAgent
    });
}

export const MOC_ECOSYSTEM_DEFINITIONS = AI_DEFINITIONS;
