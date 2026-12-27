const STAGE_DEFINITIONS = Object.freeze([
    { id: 'input', label: 'Tầng 1 · Tiếp nhận & NLP', color: '#a855f7', sourcePaths: ['js/ai/smart-input-parser.js', 'js/ai/input-understanding.js', 'js/ai/nlp/entity-extractor.js'], summary: 'Tiếp nhận câu hỏi, nhận diện ý định, thực thể và cấu trúc ngôn ngữ.' },
    { id: 'router', label: 'Tầng 2 · Điều phối Mộc', color: '#70d6c2', sourcePaths: ['js/ai/moc-master.js', 'moc/agent/cognitive_orchestrator.py', 'moc/agent/local_agent.py'], summary: 'Mộc điều phối luồng và chọn năng lực phù hợp.' },
    { id: 'rag', label: 'Tầng 3 · RAG & DataHub', color: '#f59e0b', sourcePaths: ['js/runtime/rag-engine.js', 'js/network/data-hub.js', 'moc/agent/unified_retrieval.py'], summary: 'Truy xuất, mở rộng quan hệ và đóng gói ngữ cảnh có nguồn.' },
    { id: 'core', label: 'Tầng 4 · Năng lực native', color: '#06b6d4', sourcePaths: ['js/ai/capabilities/index.js'], summary: 'Registry capability native của Mộc.' },
    { id: 'skills', label: 'Tầng 5 · Skills & kiểm soát', color: '#f43f5e', sourcePaths: ['data/ai/claude-skills-index.json', 'js/ai/native-skills/', 'moc/agent/security.py', 'moc/agent/security_skills/'], summary: 'Skill chuyên sâu, kiểm soát quyền và quy tắc an toàn.' },
    { id: 'output', label: 'Tầng 6 · Kiểm định, đầu ra & trí nhớ', color: '#10b981', sourcePaths: ['js/ai/output-ai.js', 'js/ai/memory-engine.js', 'moc/agent/evidence_validation.py'], summary: 'Kiểm tra bằng chứng, quyền sử dụng, định dạng và lưu ngữ cảnh.' }
]);

const SUBSYSTEM_LABELS = Object.freeze({
    '.github': 'CI/CD & quản trị',
    'assets': 'Tài nguyên',
    'css': 'Giao diện',
    'data': 'Kho dữ liệu',
    'docs': 'Tài liệu',
    'js': 'JavaScript runtime',
    'moc': 'Mộc native runtime',
    'tests': 'Kiểm thử',
    'tools': 'Công cụ bảo trì',
    '(root)': 'Tệp gốc'
});

function normalizePath(value) {
    return String(value || '').replace(/^\.?\//, '').replace(/\/+$/, '');
}

function subsystemFor(path) {
    const value = normalizePath(path);
    const first = value.includes('/') ? value.split('/')[0] : '(root)';
    return { id: 'subsystem:' + first, key: first, label: SUBSYSTEM_LABELS[first] || first };
}

function addNode(graph, node) {
    if (!node || !node.id || graph.nodeById.has(node.id)) return;
    graph.nodeById.set(node.id, node);
    graph.nodes.push(node);
}

function addEdge(graph, from, to, relation, properties = {}) {
    if (!graph.nodeById.has(from) || !graph.nodeById.has(to) || from === to) return;
    const key = from + '|' + relation + '|' + to;
    if (graph.edgeKeys.has(key)) return;
    graph.edgeKeys.add(key);
    graph.edges.push({ id: key, from, to, relation, properties });
}

function createGraphBuilder() {
    return { nodes: [], edges: [], nodeById: new Map(), edgeKeys: new Set() };
}

export function buildFileGraph({ fileMap, dataMap }) {
    if (!fileMap || !Array.isArray(fileMap.files) || !Array.isArray(fileMap.directories)) {
        throw new TypeError('Repository file map không hợp lệ.');
    }
    const graph = createGraphBuilder();
    const dataFileById = new Map((dataMap?.files || []).map(item => [item.id, item]));
    addNode(graph, {
        id: 'system:jadeverse', type: 'system', label: 'JADEVERSE',
        summary: 'Snapshot repository được tạo từ repository-file-map.json và system-map.json.',
        properties: { source: 'docs/repository-file-map.json', fileCount: fileMap.files.length }
    });

    const subsystemIds = new Map();
    const ensureSubsystem = path => {
        const item = subsystemFor(path);
        if (!subsystemIds.has(item.id)) {
            subsystemIds.set(item.id, item);
            addNode(graph, { id: item.id, type: 'subsystem', label: item.label, summary: 'Phân hệ repository: ' + item.key, properties: { key: item.key } });
            addEdge(graph, 'system:jadeverse', item.id, 'has_subsystem');
        }
        return item.id;
    };

    for (const item of fileMap.directories) {
        const path = normalizePath(item.path);
        if (!path) continue;
        const id = item.id || 'dir:./' + path;
        const parent = path.includes('/') ? 'dir:./' + path.slice(0, path.lastIndexOf('/')) : '';
        const subsystemId = ensureSubsystem(path);
        addNode(graph, {
            id, type: 'directory', label: path.split('/').filter(Boolean).slice(-1)[0] || path,
            summary: path, properties: { path, mocFootprint: item.mocFootprint || null }
        });
        if (parent && graph.nodeById.has(parent)) addEdge(graph, parent, id, 'contains_directory');
        else addEdge(graph, subsystemId, id, 'contains_directory');
    }

    for (const item of fileMap.files) {
        const path = normalizePath(item.path);
        if (!path) continue;
        const id = item.id || 'file:./' + path;
        const directory = path.includes('/') ? 'dir:./' + path.slice(0, path.lastIndexOf('/')) : '';
        const mappedData = dataFileById.get(id);
        const subsystemId = ensureSubsystem(path);
        addNode(graph, {
            id, type: mappedData ? 'data_file' : 'file', label: path.split('/').pop(),
            summary: path, properties: {
                path, category: item.category || 'unknown', format: item.format || '',
                bytes: item.bytes || 0, sha256: item.sha256 || '',
                mocFootprint: item.mocFootprint || null,
                recordCount: mappedData?.recordCount ?? null,
                dataMapCategory: mappedData?.category || null
            }
        });
        if (directory && graph.nodeById.has(directory)) addEdge(graph, directory, id, 'contains_file');
        else addEdge(graph, subsystemId, id, 'contains_file');
    }

    for (const item of dataMap?.files || []) {
        if (graph.nodeById.has(item.id)) continue;
        const path = normalizePath(item.path || item.id);
        addNode(graph, {
            id: item.id, type: 'data_file', label: path.split('/').pop(),
            summary: path, properties: { path, category: item.category, recordCount: item.recordCount, sha256: item.sha256 }
        });
        addEdge(graph, ensureSubsystem(path), item.id, 'contains_data_file');
    }

    for (const item of dataMap?.records || []) {
        if (!item || !item.id) continue;
        addNode(graph, {
            id: item.id, type: 'data_record', label: item.label || item.recordId || item.id,
            summary: item.recordType || 'Bản ghi dữ liệu',
            properties: { recordType: item.recordType, recordId: item.recordId, sourceFile: item.sourceFile, fields: item.fields || [] }
        });
        const sourcePath = normalizePath(item.sourceFile);
        const sourceId = sourcePath ? 'file:./' + sourcePath : '';
        if (sourceId && graph.nodeById.has(sourceId)) addEdge(graph, sourceId, item.id, 'contains_record');
        else addEdge(graph, 'system:jadeverse', item.id, 'contains_record_unresolved_source');
    }

    for (const item of fileMap.references || []) {
        addEdge(graph, item.from, item.to, 'static_reference', { sourceRelation: item.relation, specifier: item.specifier || '' });
    }
    for (const item of dataMap?.edges || []) {
        addEdge(graph, item.from, item.to, 'data_relation', { sourceRelation: item.relation, field: item.field || '' });
    }
    for (const item of dataMap?.unresolvedReferences || []) {
        const id = 'unresolved:data:' + graph.nodes.length;
        addNode(graph, { id, type: 'unresolved_reference', label: item.record || item.type || id, summary: 'Tham chiếu chưa được phân giải', properties: item });
        addEdge(graph, 'system:jadeverse', id, 'has_unresolved_reference');
    }

    return {
        nodes: graph.nodes,
        edges: graph.edges,
        stats: {
            files: fileMap.files.length,
            directories: fileMap.directories.length,
            dataRecords: (dataMap?.records || []).length,
            references: (fileMap.references || []).length,
            dataRelations: (dataMap?.edges || []).length
        },
        sources: ['docs/repository-file-map.json', 'data/manifests/system-map.json']
    };
}

export function parseSecuritySkillIds(markdown) {
    const result = [];
    const pattern = /^\s*\d+\.\s+\x60([^\x60]+)\x60/gm;
    let match;
    while ((match = pattern.exec(String(markdown || '')))) result.push(match[1]);
    return [...new Set(result)];
}

export function buildMocIntelligenceGraph({ capabilityIds, getCapabilityInfo, catalog, skillIndex, securitySkillIds = [], repositoryPaths = [] }) {
    if (!Array.isArray(capabilityIds) || typeof getCapabilityInfo !== 'function') {
        throw new TypeError('Thiếu capability runtime registry.');
    }
    const graph = createGraphBuilder();
    const repositoryPathSet = new Set(repositoryPaths.map(normalizePath));
    const catalogItems = new Map((catalog?.currentNgocThanhCapabilities || []).filter(Boolean).map(item => [item.id, item]));
    const stages = STAGE_DEFINITIONS;
    for (const stage of stages) {
        addNode(graph, {
            id: 'stage:' + stage.id, type: 'moc_stage', label: stage.label,
            summary: stage.summary, properties: {
                stage: stage.id, color: stage.color, sourcePaths: stage.sourcePaths,
                sourceChecks: stage.sourcePaths.map(path => ({ path, exists: repositoryPathSet.has(normalizePath(path)) })),
                sourceStatus: 'architecture-declared'
            }
        });
    }
    addNode(graph, {
        id: 'orchestrator:moc', type: 'moc_orchestrator', label: 'Mộc Orchestrator',
        summary: 'Bộ điều phối sản xuất duy nhất; một danh tính, hai adapter xác định.',
        properties: { owner: 'Mộc', runtime: 'moc/agent/cognitive_orchestrator.py', browserAdapter: 'js/ai/moc-master.js', color: '#70d6c2' }
    });
    addEdge(graph, 'stage:input', 'stage:router', 'stage_transition');
    addEdge(graph, 'stage:router', 'orchestrator:moc', 'dispatches_through');
    addEdge(graph, 'orchestrator:moc', 'stage:rag', 'routes_to_retrieval');
    addEdge(graph, 'stage:rag', 'stage:core', 'retrieval_to_capability');
    addEdge(graph, 'stage:skills', 'stage:output', 'skills_to_output_validation');

    for (const [index, id] of capabilityIds.entries()) {
        const info = getCapabilityInfo(id) || {};
        const declaration = catalogItems.get(id) || {};
        const nodeId = 'capability:' + id;
        addNode(graph, {
            id: nodeId, type: 'moc_capability', label: info.name || declaration.name || id,
            summary: info.description || declaration.description || 'Năng lực native đã đăng ký.',
            properties: {
                id, color: '#06b6d4', runtimeRegistered: true,
                catalogDeclared: catalogItems.has(id), catalogSource: declaration.source || '',
                registrySource: 'js/ai/capabilities/index.js',
                methods: info.methods || {},
                dataScopes: info.dataScopes || [],
                status: 'registered-in-canonical-runtime'
            }
        });
        addEdge(graph, 'stage:core', nodeId, 'registers_capability', { order: index });
        addEdge(graph, nodeId, 'stage:skills', 'capability_stage_bridge', { scope: 'architecture-declared-not-per-request-telemetry' });
    }

    const skills = Array.isArray(skillIndex?.skills) ? skillIndex.skills : [];
    const families = new Map();
    for (const item of skills) {
        if (!item || typeof item !== 'object') continue;
        const id = String(item.id || item.name || '').trim();
        if (!id) continue;
        const moc = item.moc && typeof item.moc === 'object' ? item.moc : {};
        const family = String(moc.capabilityFamily || item.domain || 'unclassified');
        let familyId = families.get(family);
        if (!familyId) {
            familyId = 'skill-family:' + family;
            families.set(family, familyId);
            addNode(graph, { id: familyId, type: 'moc_skill_family', label: family.replace(/-/g, ' '), summary: 'Nhóm kỹ năng theo metadata nguồn.', properties: { family, color: '#f43f5e' } });
            addEdge(graph, 'stage:skills', familyId, 'groups_skill_family');
        }
        addNode(graph, {
            id: 'skill:' + id, type: 'moc_skill', label: item.name || id,
            summary: item.description || 'Skill descriptor trong catalog.',
            properties: {
                id, domain: item.domain || '', family,
                activationStatus: moc.activationStatus || 'not-declared',
                nativeImplementation: Boolean(moc.nativeImplementation),
                runtimeExecution: moc.runtimeExecution || '',
                nativeImplementationPath: moc.nativeImplementationPath || '',
                nativeImplementationFileExists: Boolean(moc.nativeImplementationPath) && repositoryPathSet.has(normalizePath(moc.nativeImplementationPath)),
                sourcePath: moc.sourcePath || item.upstreamPath || '',
                sourcePathExists: Boolean(moc.sourcePath) && repositoryPathSet.has(normalizePath(moc.sourcePath)),
                license: item.license || ''
            }
        });
        addEdge(graph, familyId, 'skill:' + id, 'contains_skill');
        addEdge(graph, 'skill:' + id, 'stage:output', 'skill_result_to_output_review');
    }

    let securityCount = 0;
    for (const id of securitySkillIds) {
        const nodeId = 'security-skill:' + id;
        addNode(graph, {
            id: nodeId, type: 'moc_security_skill', label: id.replace(/-/g, ' '),
            summary: 'Kỹ năng phòng thủ nội bộ; không phải skill văn học công khai.',
            properties: { id, sourceDirectory: 'moc/agent/security_skills/' + id, handler: 'moc/agent/security.py', activationStatus: 'native-defensive-handler', color: '#f43f5e' }
        });
        addEdge(graph, 'stage:skills', nodeId, 'registers_defensive_skill');
        addEdge(graph, nodeId, 'stage:output', 'security_result_to_output_review');
        securityCount++;
    }

    return {
        nodes: graph.nodes,
        edges: graph.edges,
        stats: {
            stages: stages.length,
            capabilities: capabilityIds.length,
            catalogCapabilities: catalogItems.size,
            skills: skills.length,
            skillFamilies: families.size,
            securitySkills: securityCount,
            totalNodes: graph.nodes.length,
            totalEdges: graph.edges.length
        },
        sources: ['data/ai/capability-catalog.json', 'data/ai/claude-skills-index.json', 'js/ai/capabilities/index.js', 'moc/agent/security_skills/README.md']
    };
}

export async function loadGraphData() {
    const readJson = async url => {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Không đọc được dữ liệu đồ thị: ' + url + ' (' + response.status + ')');
        return response.json();
    };
    const readText = async url => {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Không đọc được danh mục skill bảo mật (' + response.status + ')');
        return response.text();
    };
    const urls = {
        fileMap: new URL('../docs/repository-file-map.json', import.meta.url),
        dataMap: new URL('../data/manifests/system-map.json', import.meta.url),
        catalog: new URL('../data/ai/capability-catalog.json', import.meta.url),
        skills: new URL('../data/ai/claude-skills-index.json', import.meta.url),
        security: new URL('../moc/agent/security_skills/README.md', import.meta.url)
    };
    const results = await Promise.all([
        readJson(urls.fileMap), readJson(urls.dataMap), readJson(urls.catalog),
        readJson(urls.skills), readText(urls.security), import('./ai/capabilities/index.js')
    ]);
    const fileGraph = buildFileGraph({ fileMap: results[0], dataMap: results[1] });
    const registry = results[5].MocCapabilityRegistry;
    const capabilityIds = registry.getAllCapabilityIds();
    const mocGraph = buildMocIntelligenceGraph({
        capabilityIds,
        getCapabilityInfo: id => registry.getCapabilityInfo(id),
        catalog: results[2],
        skillIndex: results[3],
        securitySkillIds: parseSecuritySkillIds(results[4]),
        repositoryPaths: [
            ...results[0].files.map(item => item.path),
            ...results[0].directories.map(item => item.path)
        ]
    });
    return {
        files: fileGraph,
        moc: mocGraph,
        catalog: results[2],
        skills: results[3],
        fileMap: results[0],
        dataMap: results[1]
    };
}

export { STAGE_DEFINITIONS };
