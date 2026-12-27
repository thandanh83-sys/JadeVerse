import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { loadGraphData } from './graph3d-moc-data.js';
import { mountGraphUI } from './graph3d-ui.js';

const NODE_COLORS = Object.freeze({
    system: '#f5d76e',
    subsystem: '#70d6c2',
    directory: '#8db6ff',
    file: '#6e9fe8',
    data_file: '#b39ddb',
    data_record: '#9bd18b',
    unresolved_reference: '#ff7777',
    moc_stage: '#70d6c2',
    moc_orchestrator: '#70d6c2',
    moc_capability: '#06b6d4',
    moc_skill_family: '#f43f5e',
    moc_skill: '#f59e0b',
    moc_security_skill: '#f43f5e'
});

const NODE_RADII = Object.freeze({
    system: 0.19, subsystem: 0.15, directory: 0.075, file: 0.045,
    data_file: 0.06, data_record: 0.055, unresolved_reference: 0.07,
    moc_stage: 0.22, moc_orchestrator: 0.24, moc_capability: 0.105,
    moc_skill_family: 0.085, moc_skill: 0.052, moc_security_skill: 0.075
});

function normalizePath(value) {
    return String(value || '').replace(/^\.\/|^\/+/, '').replace(/\/+$/, '');
}

function deterministicUnit(value) {
    let hash = 2166136261;
    for (let i = 0; i < String(value).length; i++) {
        hash ^= String(value).charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) / 4294967295;
}

function polarPosition(radius, angle, height) {
    return new THREE.Vector3(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
}

function layoutGraph(graph, mode) {
    const nodes = graph.nodes.map((node, index) => ({ ...node, position: new THREE.Vector3() }));
    const byId = new Map(nodes.map(node => [node.id, node]));
    if (mode === 'moc') {
        const stageOrder = ['input', 'router', 'rag', 'core', 'skills', 'output'];
        const capabilityNodes = nodes.filter(node => node.type === 'moc_capability');
        const familyNodes = nodes.filter(node => node.type === 'moc_skill_family');
        const skillNodes = nodes.filter(node => node.type === 'moc_skill');
        const securityNodes = nodes.filter(node => node.type === 'moc_security_skill');
        const stageNodes = nodes.filter(node => node.type === 'moc_stage');
        for (const node of stageNodes) {
            const order = Math.max(0, stageOrder.indexOf(node.properties.stage));
            const angle = -Math.PI / 2 + (order / stageOrder.length) * Math.PI * 2;
            node.position.copy(polarPosition(4.7 + order * 0.27, angle, 1.35 + Math.sin(angle) * 0.55));
        }
        const orchestrator = byId.get('orchestrator:moc');
        if (orchestrator) orchestrator.position.set(0, 1.35, 0);
        capabilityNodes.forEach((node, index) => {
            const angle = -Math.PI / 2 + index / Math.max(1, capabilityNodes.length) * Math.PI * 2;
            node.position.copy(polarPosition(6.6, angle, 1.25 + Math.sin(angle * 2) * 0.35));
        });
        familyNodes.forEach((node, index) => {
            const angle = -Math.PI / 2 + index / Math.max(1, familyNodes.length) * Math.PI * 2;
            node.position.copy(polarPosition(8.5, angle, 1.1 + Math.cos(angle * 3) * 0.35));
        });
        skillNodes.forEach((node, index) => {
            const familyIndex = familyNodes.findIndex(item => item.id === 'skill-family:' + node.properties.family);
            const familyCount = Math.max(1, skillNodes.filter(item => item.properties.family === node.properties.family).length);
            const siblings = skillNodes.filter(item => item.properties.family === node.properties.family);
            const localIndex = siblings.findIndex(item => item.id === node.id);
            const familyAngle = -Math.PI / 2 + Math.max(0, familyIndex) / Math.max(1, familyNodes.length) * Math.PI * 2;
            const spread = ((localIndex + 0.5) / familyCount - 0.5) * 0.82;
            node.position.copy(polarPosition(10.9, familyAngle + spread, 0.85 + Math.sin(index * 0.47) * 0.65));
        });
        securityNodes.forEach((node, index) => {
            const angle = index / Math.max(1, securityNodes.length) * Math.PI * 2;
            node.position.copy(polarPosition(9.5, angle, 2.25));
        });
    } else {
        const subsystems = nodes.filter(node => node.type === 'subsystem');
        const directories = nodes.filter(node => node.type === 'directory');
        const fileNodes = nodes.filter(node => node.type === 'file' || node.type === 'data_file');
        const recordNodes = nodes.filter(node => node.type === 'data_record');
        const subsystemOrder = new Map(subsystems.map((node, index) => [node.id, index]));
        nodes.forEach(node => {
            if (node.type === 'system') node.position.set(0, 1.35, 0);
        });
        subsystems.forEach((node, index) => {
            const angle = -Math.PI / 2 + index / Math.max(1, subsystems.length) * Math.PI * 2;
            node.position.copy(polarPosition(4.2, angle, 1.25 + Math.sin(angle * 2) * 0.5));
        });
        directories.forEach((node, index) => {
            const path = node.properties.path || node.id;
            const normalizedPath = normalizePath(path);
            const subsystem = 'subsystem:' + (normalizedPath.includes('/') ? normalizedPath.split('/')[0] : normalizedPath || '(root)');
            const group = subsystemOrder.get(subsystem) ?? index % Math.max(1, subsystems.length);
            const angle = -Math.PI / 2 + group / Math.max(1, subsystems.length) * Math.PI * 2 + (deterministicUnit(node.id) - 0.5) * 0.85;
            node.position.copy(polarPosition(7.4 + deterministicUnit(node.id + 'r') * 1.2, angle, 1.1 + (deterministicUnit(node.id + 'y') - 0.5) * 2));
        });
        fileNodes.forEach(node => {
            const path = node.properties.path || node.id;
            const normalizedPath = normalizePath(path);
            const subsystem = 'subsystem:' + (normalizedPath.includes('/') ? normalizedPath.split('/')[0] : '(root)');
            const group = subsystemOrder.get(subsystem) ?? indexFallback(node.id, subsystems.length);
            const angle = -Math.PI / 2 + group / Math.max(1, subsystems.length) * Math.PI * 2 + (deterministicUnit(node.id) - 0.5) * 1.05;
            node.position.copy(polarPosition(11.5 + deterministicUnit(node.id + 'r') * 4.2, angle, 1.0 + (deterministicUnit(node.id + 'y') - 0.5) * 3.4));
        });
        recordNodes.forEach((node, index) => {
            const angle = -Math.PI / 2 + index / Math.max(1, recordNodes.length) * Math.PI * 2;
            node.position.copy(polarPosition(17.4 + deterministicUnit(node.id) * 2.0, angle, 1.15 + Math.sin(angle * 5) * 1.0));
        });
        const root = byId.get('system:jadeverse');
        if (root) root.position.set(0, 1.25, 0);
    }
    return { nodes, byId };
}

function indexFallback(value, count) {
    return Math.floor(deterministicUnit(value) * Math.max(1, count));
}

const BODY_FUNCTIONS = Object.freeze({
    head: {
        label: 'Đầu · nhận thức và điều phối',
        role: 'Điều phối nhận thức, suy luận, quyết định và tự kiểm tra.',
        components: ['CognitiveOrchestrator', 'BrainEngine', 'CognitiveCore', 'MocCognitiveReasoner'],
        sourcePaths: ['moc/agent/cognitive_orchestrator.py', 'moc/agent/brain.py', 'moc/agent/cognitive_core.py', 'moc/agent/cognitive_reasoning.py']
    },
    senses: {
        label: 'Giác quan · tiếp nhận văn bản',
        role: 'Tiếp nhận văn bản, nhận diện tín hiệu ngôn ngữ và rà soát nội dung không tin cậy. Không biểu thị năng lực nhận ảnh/âm thanh.',
        components: ['HumanCognition', 'InputContract', 'UntrustedContentScanner'],
        sourcePaths: ['moc/agent/human_cognition.py', 'moc/agent/input_contract.py', 'moc/agent/security.py']
    },
    torso: {
        label: 'Thân · trục điều phối trung tâm',
        role: 'Giữ vòng đời yêu cầu, trạng thái phiên và kết nối các thành phần hiện có.',
        components: ['MocLocalAgent', 'LocalStore', 'CognitiveOrchestrator'],
        sourcePaths: ['moc/agent/local_agent.py', 'moc/agent/store.py', 'moc/agent/cognitive_orchestrator.py']
    },
    neck: {
        label: 'Cổ · kết nối tín hiệu',
        role: 'Chuyển hợp đồng đầu vào, trạng thái và ngữ cảnh giữa tiếp nhận với điều phối.',
        components: ['InputContract', 'CognitiveOrchestrator'],
        sourcePaths: ['moc/agent/input_contract.py', 'moc/agent/cognitive_orchestrator.py']
    },
    left_arm: {
        label: 'Tay trái · truy xuất và đọc',
        role: 'Đọc dữ liệu cục bộ thông qua công cụ được cho phép và luồng truy xuất hợp nhất.',
        components: ['ToolGateway', 'UnifiedRetrieval', 'Retrieval'],
        sourcePaths: ['moc/agent/tool_gateway.py', 'moc/agent/unified_retrieval.py', 'moc/agent/retrieval.py']
    },
    right_arm: {
        label: 'Tay phải · kiểm tra và bảo vệ',
        role: 'Áp dụng chính sách công cụ, rà soát bảo mật và từ chối thao tác không được phép.',
        components: ['SecuritySkillRegistry', 'ToolInvocationPolicy', 'SecurityEngine'],
        sourcePaths: ['moc/agent/security.py', 'moc/agent/tool_gateway.py']
    },
    left_hand: {
        label: 'Bàn tay trái · thao tác đọc',
        role: 'Thao tác với công cụ tra cứu chỉ-đọc qua cổng quyền hạn.',
        components: ['ToolGateway', 'search_literary_corpus', 'read_literary_record'],
        sourcePaths: ['moc/agent/tool_gateway.py', 'moc/agent/unified_retrieval.py']
    },
    right_hand: {
        label: 'Bàn tay phải · biểu đạt đầu ra',
        role: 'Chuẩn hóa văn bản tiếng Việt, trình bày câu trả lời và gắn xác thực đầu ra.',
        components: ['TextComposer', 'VietnameseWritingEngine', 'OutputAttestor'],
        sourcePaths: ['moc/agent/language.py', 'moc/agent/vietnamese_writing.py', 'moc/agent/local_agent.py']
    },
    left_leg: {
        label: 'Chân trái · định hướng tri thức',
        role: 'Đi theo quan hệ đồ thị đã xác minh, giữ nguyên ranh giới miền và provenance.',
        components: ['MocCognitiveGraph', 'MocCognitiveReasoner'],
        sourcePaths: ['moc/agent/cognitive_graph.py', 'moc/agent/graph_algorithms.py', 'moc/agent/cognitive_reasoning.py']
    },
    right_leg: {
        label: 'Chân phải · lập kế hoạch',
        role: 'Chia yêu cầu thành thao tác có giới hạn và định tuyến đúng miền kiến thức.',
        components: ['CognitiveCore.plan', 'EducationKnowledgeRouter', 'ReasoningDispatch'],
        sourcePaths: ['moc/agent/cognitive_core.py', 'moc/agent/education_knowledge_router.py', 'moc/agent/reasoning_dispatch.py']
    },
    organs: {
        label: 'Cơ quan bên trong · trí nhớ và học tập',
        role: 'Duy trì ngữ cảnh, tiến trình phát triển, tri thức giáo dục và hỗ trợ ngôn ngữ.',
        components: ['MemoryModel', 'DevelopmentLedger', 'DevelopmentalSystem', 'SpeechDevelopmentEngine'],
        sourcePaths: ['moc/agent/store.py', 'moc/agent/development.py', 'moc/agent/developmental_system.py', 'moc/agent/speech_development.py']
    }
});

function describeBodyPart(name, description) {
    const value = String(name || '');
    const lower = value.toLocaleLowerCase('vi');
    let region = 'torso';
    if (/mắt/.test(lower)) region = 'senses';
    else if (/đầu ngọc|mặt nạ|ấn ngọc trán|vòng miệng|đỉnh đầu|hào quang/.test(lower)) region = 'head';
    else if (/^cổ/.test(lower)) region = 'neck';
    else if (/lòng bàn tay|ngón tay|ngón cái/.test(lower)) region = lower.includes('trái') ? 'left_hand' : 'right_hand';
    else if (/bắp tay|cẳng tay|khớp khuỷu|giáp vai/.test(lower)) region = lower.includes('trái') ? 'left_arm' : 'right_arm';
    else if (/đùi|đầu gối|cẳng chân|bàn chân|mũi giày/.test(lower)) region = lower.includes('trái') ? 'left_leg' : 'right_leg';
    else if (/lõi ngọc|tinh thể vai/.test(lower)) region = 'organs';
    const functional = BODY_FUNCTIONS[region];
    return {
        name: value,
        description,
        region,
        regionLabel: functional.label,
        functionalRole: functional.role,
        components: [...functional.components],
        sourcePaths: [...functional.sourcePaths],
        mappingType: 'functional-software-region-reference'
    };
}

function makeBodyPart(parent, geometry, material, name, position, scale, description) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.set(position[0], position[1], position[2]);
    if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.bodyPart = describeBodyPart(name, description);
    parent.add(mesh);
    return mesh;
}

function makeCapsuleSegment(parent, name, radius, length, material, position, description, rotationZ = 0) {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(position[0], position[1], position[2]);
    group.rotation.z = rotationZ;
    group.userData.bodyPart = describeBodyPart(name, description);
    const cylinder = makeBodyPart(group, new THREE.CylinderGeometry(radius, radius, length, 16, 1), material,
        name + ' · thân', [0, 0, 0], null, description);
    cylinder.castShadow = true;
    makeBodyPart(group, new THREE.SphereGeometry(radius, 16, 12), material, name + ' · khớp trên',
        [0, length / 2, 0], null, description);
    makeBodyPart(group, new THREE.SphereGeometry(radius, 16, 12), material, name + ' · khớp dưới',
        [0, -length / 2, 0], null, description);
    parent.add(group);
    return group;
}

export function createMocAvatar() {
    const root = new THREE.Group();
    root.name = 'Moc · full body avatar';
    const mats = {
        jade: new THREE.MeshPhysicalMaterial({ color: '#167c72', metalness: 0.5, roughness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.16 }),
        jadeLight: new THREE.MeshPhysicalMaterial({ color: '#70d6c2', metalness: 0.32, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.12 }),
        jadeDark: new THREE.MeshPhysicalMaterial({ color: '#073f3b', metalness: 0.55, roughness: 0.27, clearcoat: 0.8 }),
        robe: new THREE.MeshPhysicalMaterial({ color: '#092a2b', metalness: 0.5, roughness: 0.3, clearcoat: 0.7 }),
        gold: new THREE.MeshPhysicalMaterial({ color: '#d7b879', metalness: 0.84, roughness: 0.22, clearcoat: 0.6 }),
        crystal: new THREE.MeshPhysicalMaterial({ color: '#b4fff0', metalness: 0.12, roughness: 0.08, transmission: 0.22, thickness: 0.8, clearcoat: 1, emissive: '#0b594e', emissiveIntensity: 0.65 }),
        glow: new THREE.MeshBasicMaterial({ color: '#b9fff2' }),
        eye: new THREE.MeshBasicMaterial({ color: '#c8fff4' }),
        dark: new THREE.MeshStandardMaterial({ color: '#051415', metalness: 0.2, roughness: 0.32 })
    };
    const body = new THREE.Group();
    body.name = 'Moc humanoid body';
    root.add(body);

    const pelvis = makeBodyPart(body, new THREE.SphereGeometry(1, 24, 16), mats.jadeDark, 'Khung chậu',
        [0, 0.92, 0], [0.34, 0.24, 0.25], 'Khớp nối phần thân trên và hai chân.');
    const tunic = makeBodyPart(body, new THREE.CylinderGeometry(0.34, 0.48, 0.72, 12, 1, false), mats.robe, 'Thân áo ngọc',
        [0, 1.28, 0], null, 'Thân chính của Mộc, tạo hình áo giáp mềm bằng ngọc thạch.');
    const chest = makeBodyPart(body, new THREE.SphereGeometry(1, 24, 20), mats.jade, 'Thân trên',
        [0, 1.48, 0], [0.43, 0.48, 0.29], 'Phần ngực và lưng, nơi đặt lõi ánh sáng biểu trưng cho điều phối.');
    const chestPlate = makeBodyPart(body, new THREE.SphereGeometry(1, 20, 14), mats.jadeLight, 'Giáp ngực',
        [0, 1.48, 0.255], [0.25, 0.31, 0.075], 'Lớp giáp ngọc trước ngực.');
    const core = makeBodyPart(body, new THREE.IcosahedronGeometry(0.16, 2), mats.crystal, 'Lõi ngọc',
        [0, 1.47, 0.36], [1, 1.2, 0.55], 'Tinh thể phát sáng ở tâm thân thể, biểu trưng cho Mộc Orchestrator.');

    makeBodyPart(body, new THREE.CylinderGeometry(0.115, 0.13, 0.2, 16), mats.jadeDark, 'Cổ',
        [0, 1.88, 0], null, 'Khớp cổ nối đầu và thân.');
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 1.96, 0);
    body.add(headPivot);
    makeBodyPart(headPivot, new THREE.SphereGeometry(1, 32, 24), mats.jadeLight, 'Đầu ngọc',
        [0, 0.28, 0], [0.3, 0.38, 0.275], 'Đầu dạng tinh thể hữu cơ, trung tính, không mô phỏng một người thật.');
    makeBodyPart(headPivot, new THREE.SphereGeometry(1, 24, 16), mats.jadeDark, 'Mặt nạ trán',
        [0, 0.43, 0.205], [0.22, 0.12, 0.1], 'Dải ngọc bảo vệ trán.');
    makeBodyPart(headPivot, new THREE.SphereGeometry(0.045, 16, 12), mats.eye, 'Mắt trái',
        [-0.105, 0.29, 0.247], [1, 1, 0.5], 'Điểm sáng trên mặt, không gán biểu cảm hay cảm xúc.');
    makeBodyPart(headPivot, new THREE.SphereGeometry(0.045, 16, 12), mats.eye, 'Mắt phải',
        [0.105, 0.29, 0.247], [1, 1, 0.5], 'Điểm sáng trên mặt, không gán biểu cảm hay cảm xúc.');
    makeBodyPart(headPivot, new THREE.SphereGeometry(0.035, 12, 10), mats.gold, 'Ấn ngọc trán',
        [0, 0.51, 0.27], [0.7, 1.4, 0.7], 'Dấu ấn nhỏ trên trán.');
    makeBodyPart(headPivot, new THREE.TorusGeometry(0.11, 0.012, 8, 28), mats.gold, 'Vòng miệng',
        [0, 0.17, 0.27], [1, 0.24, 0.5], 'Chi tiết mặt nạ bằng vàng nhạt.');
    makeBodyPart(headPivot, new THREE.IcosahedronGeometry(0.13, 1), mats.crystal, 'Đỉnh đầu',
        [0, 0.72, 0], [0.7, 1.35, 0.7], 'Tinh thể đỉnh đầu.');

    const shoulderLeft = makeBodyPart(body, new THREE.IcosahedronGeometry(0.18, 1), mats.gold, 'Giáp vai trái',
        [-0.42, 1.68, 0], [1.1, 0.9, 1], 'Giáp bảo vệ vai trái.');
    const shoulderRight = makeBodyPart(body, new THREE.IcosahedronGeometry(0.18, 1), mats.gold, 'Giáp vai phải',
        [0.42, 1.68, 0], [1.1, 0.9, 1], 'Giáp bảo vệ vai phải.');

    const armPivots = [];
    for (const side of [-1, 1]) {
        const sideName = side < 0 ? 'trái' : 'phải';
        const upperPivot = new THREE.Group();
        upperPivot.name = 'Cánh tay trên ' + sideName;
        upperPivot.position.set(side * 0.43, 1.63, 0);
        upperPivot.rotation.z = side * 0.28;
        upperPivot.userData.bodyPart = { name: 'Cánh tay ' + sideName, description: 'Cánh tay có khớp vai, khuỷu và bàn tay.' };
        body.add(upperPivot);
        makeCapsuleSegment(upperPivot, 'Bắp tay ' + sideName, 0.115, 0.36, mats.jade, [0, -0.22, 0], 'Đoạn cánh tay trên.');
        const elbow = new THREE.Group();
        elbow.position.set(0, -0.43, 0);
        elbow.rotation.z = -side * 0.08;
        upperPivot.add(elbow);
        makeBodyPart(elbow, new THREE.SphereGeometry(0.12, 16, 12), mats.gold, 'Khớp khuỷu ' + sideName,
            [0, 0, 0], [1, 1, 0.95], 'Khớp khuỷu tay.');
        makeCapsuleSegment(elbow, 'Cẳng tay ' + sideName, 0.095, 0.32, mats.jadeLight, [0, -0.2, 0], 'Đoạn cẳng tay từ khuỷu đến cổ tay.');
        const hand = new THREE.Group();
        hand.position.set(0, -0.43, 0);
        elbow.add(hand);
        makeBodyPart(hand, new THREE.SphereGeometry(1, 16, 12), mats.jade, 'Lòng bàn tay ' + sideName,
            [0, -0.035, 0.015], [0.115, 0.105, 0.075], 'Lòng bàn tay.');
        for (let finger = 0; finger < 4; finger++) {
            const x = (finger - 1.5) * 0.047;
            makeCapsuleSegment(hand, 'Ngón tay ' + sideName + ' ' + (finger + 1), 0.024, 0.105, mats.jadeLight,
                [x, -0.13, 0.025], 'Một ngón tay cấu thành bàn tay.');
        }
        makeCapsuleSegment(hand, 'Ngón cái ' + sideName, 0.026, 0.09, mats.jadeLight,
            [side * 0.12, -0.05, 0.04], 'Ngón cái của bàn tay.', -side * 0.65);
        armPivots.push({ upper: upperPivot, elbow, side });
    }

    const legPivots = [];
    for (const side of [-1, 1]) {
        const sideName = side < 0 ? 'trái' : 'phải';
        const hip = new THREE.Group();
        hip.name = 'Chân ' + sideName;
        hip.position.set(side * 0.19, 0.88, 0);
        hip.userData.bodyPart = { name: 'Chân ' + sideName, description: 'Chân gồm đùi, đầu gối, cẳng chân và bàn chân.' };
        body.add(hip);
        makeCapsuleSegment(hip, 'Đùi ' + sideName, 0.14, 0.39, mats.jade, [0, -0.22, 0], 'Đoạn đùi.');
        const knee = new THREE.Group();
        knee.position.set(0, -0.43, 0);
        hip.add(knee);
        makeBodyPart(knee, new THREE.SphereGeometry(0.13, 16, 12), mats.gold, 'Đầu gối ' + sideName,
            [0, 0, 0], [1, 1, 0.92], 'Khớp gối.');
        makeCapsuleSegment(knee, 'Cẳng chân ' + sideName, 0.105, 0.39, mats.jadeLight, [0, -0.21, 0], 'Đoạn cẳng chân.');
        const foot = makeBodyPart(knee, new THREE.SphereGeometry(1, 20, 14), mats.jadeDark, 'Bàn chân ' + sideName,
            [0, -0.48, 0.11], [0.15, 0.1, 0.27], 'Bàn chân đỡ cơ thể.');
        makeBodyPart(knee, new THREE.SphereGeometry(0.035, 12, 10), mats.gold, 'Mũi giày ' + sideName,
            [0, -0.48, 0.315], [1, 1, 0.7], 'Chi tiết mũi giày.');
        legPivots.push({ hip, knee, side });
    }

    for (let index = 0; index < 3; index++) {
        const angle = index * Math.PI * 2 / 3;
        const crystal = makeBodyPart(body, new THREE.OctahedronGeometry(0.075, 1), mats.gold, 'Tinh thể vai sau ' + (index + 1),
            [Math.cos(angle) * 0.42, 1.72, Math.sin(angle) * 0.19 - 0.13], [1, 1.2, 0.8], 'Tinh thể trang trí trên vai và lưng.');
        crystal.rotation.z = angle * 0.2;
    }

    const robeHem = makeBodyPart(body, new THREE.TorusGeometry(0.4, 0.025, 8, 64), mats.gold, 'Viền áo',
        [0, 0.96, 0], [1, 0.45, 0.72], 'Đường viền áo bằng kim loại vàng nhạt.');
    robeHem.rotation.x = Math.PI / 2;
    const halo = new THREE.Group();
    halo.name = 'Vòng sáng sau đầu';
    halo.position.set(0, 2.25, -0.22);
    root.add(halo);
    makeBodyPart(halo, new THREE.TorusGeometry(0.54, 0.018, 8, 96), mats.crystal, 'Hào quang đầu',
        [0, 0, 0], [1, 1, 0.3], 'Vòng sáng trang trí sau đầu.');

    root.userData.update = time => {
        body.rotation.y = Math.sin(time * 0.22) * 0.035;
        headPivot.rotation.y = Math.sin(time * 0.38) * 0.045;
        chest.scale.y = 1 + Math.sin(time * 1.5) * 0.008;
        core.rotation.y = time * 0.35;
        core.rotation.x = Math.sin(time * 0.5) * 0.08;
        armPivots.forEach(item => {
            item.upper.rotation.z = item.side * (0.28 + Math.sin(time * 0.7 + item.side) * 0.018);
            item.elbow.rotation.z = -item.side * 0.08 + Math.sin(time * 0.9) * 0.012;
        });
        legPivots.forEach(item => {
            item.hip.rotation.z = Math.sin(time * 0.5 + item.side) * 0.008;
            item.knee.rotation.z = Math.sin(time * 0.6 + item.side) * 0.01;
        });
        halo.rotation.z = Math.sin(time * 0.12) * 0.06;
    };
    root.userData.dispose = () => Object.values(mats).forEach(material => material.dispose());
    return root;
}

export class MocGraph3D {
    constructor(canvas, onSelection = () => {}, onHover = () => {}, onSimulation = () => {}) {
        this.canvas = canvas;
        this.onSelection = onSelection;
        this.onHover = onHover;
        this.onSimulation = onSimulation;
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color('#03080b');
        this.scene.fog = new THREE.FogExp2('#03080b', 0.009);
        this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 250);
        this.camera.position.set(10, 7, 16);
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
        this.renderer.domElement.dataset.engine = 'Three.js r188';
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        this.renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.05;
        this.renderer.shadowMap.enabled = true;
        this.renderer.setClearColor('#03080b', 1);

        this.controls = new OrbitControls(this.camera, canvas);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.055;
        this.controls.minDistance = 4.2;
        this.controls.maxDistance = 44;
        this.controls.target.set(0, 1.2, 0);
        this.controls.maxPolarAngle = Math.PI * 0.88;

        this.pmrem = new THREE.PMREMGenerator(this.renderer);
        this.room = new RoomEnvironment(this.renderer);
        this.environmentTarget = this.pmrem.fromScene(this.room);
        this.scene.environment = this.environmentTarget.texture;

        this.scene.add(new THREE.HemisphereLight('#c9fff3', '#07171b', 1.45));
        const keyLight = new THREE.DirectionalLight('#d9fff5', 3.2);
        keyLight.position.set(7, 12, 8);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        this.scene.add(keyLight);
        const rimLight = new THREE.PointLight('#22c9ae', 14, 22, 2);
        rimLight.position.set(-5, 3.5, -3);
        this.scene.add(rimLight);
        const warmLight = new THREE.PointLight('#f59e0b', 5.5, 18, 2);
        warmLight.position.set(4, 1.5, 5);
        this.scene.add(warmLight);

        this.avatar = createMocAvatar();
        this.scene.add(this.avatar);
        this.rings = new THREE.Group();
        this.scene.add(this.rings);
        const ringColors = ['#a855f7', '#70d6c2', '#f59e0b', '#06b6d4', '#f43f5e', '#10b981'];
        ringColors.forEach((color, index) => {
            const material = new THREE.MeshPhysicalMaterial({
                color, emissive: color, emissiveIntensity: 0.26,
                metalness: 0.62, roughness: 0.22, transparent: true, opacity: 0.52
            });
            const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55 + index * 0.18, 0.012, 8, 180), material);
            ring.position.set(0, 1.3 + (index - 2.5) * 0.11, 0);
            ring.rotation.x = Math.PI / 2 + (index % 2 ? 0.12 : -0.12);
            ring.rotation.z = index * 0.18;
            this.rings.add(ring);
        });

        const floor = new THREE.Mesh(
            new THREE.CircleGeometry(2.1, 96),
            new THREE.MeshStandardMaterial({ color: '#071a1b', metalness: 0.5, roughness: 0.28, transparent: true, opacity: 0.72 })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = -0.035;
        floor.receiveShadow = true;
        this.floor = floor;
        this.scene.add(floor);
        const floorRing = new THREE.Mesh(new THREE.RingGeometry(2.05, 2.08, 96), new THREE.MeshBasicMaterial({ color: '#70d6c2', transparent: true, opacity: 0.28, side: THREE.DoubleSide }));
        floorRing.rotation.x = -Math.PI / 2;
        floorRing.position.y = -0.025;
        this.floorRing = floorRing;
        this.scene.add(floorRing);

        this.nodeMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.4, roughness: 0.24, emissive: '#152f30', emissiveIntensity: 0.2 });
        this.nodeGeometry = new THREE.SphereGeometry(1, 10, 8);
        this.nodeInstances = null;
        this.edgeLines = null;
        this.selectedLines = null;
        this.selectionGlow = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 16, 12),
            new THREE.MeshBasicMaterial({ color: '#eafffb', transparent: true, opacity: 0.22, wireframe: true })
        );
        this.selectionGlow.visible = false;
        this.scene.add(this.selectionGlow);

        this.photonGeometry = new THREE.BufferGeometry();
        this.photonPositions = new Float32Array(24);
        this.photonGeometry.setAttribute('position', new THREE.BufferAttribute(this.photonPositions, 3));
        this.photon = new THREE.Points(this.photonGeometry, new THREE.PointsMaterial({
            color: '#d8fff7', size: 0.15, transparent: true, opacity: 0.95,
            blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
        }));
        this.photon.visible = false;
        this.scene.add(this.photon);

        this.mode = 'files';
        this.graph = null;
        this.graphNodes = [];
        this.nodeById = new Map();
        this.edges = [];
        this.edgeAdjacency = new Map();
        this.selected = null;
        this.hovered = null;
        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2();
        this.simulation = { path: [], step: 0, progress: 0, playing: false, lastTick: 0, scenario: 'fortune' };
        this.frame = 0;
        this.clockStart = performance.now();
        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(canvas);
        this.bindCanvasEvents();
        this.animate = this.animate.bind(this);
        this.frame = requestAnimationFrame(this.animate);
    }

    bindCanvasEvents() {
        let down = null;
        let movedSinceDown = false;
        this.canvas.addEventListener('pointerdown', event => {
            down = { x: event.clientX, y: event.clientY };
            movedSinceDown = false;
        }, true);
        this.canvas.addEventListener('pointermove', event => {
            if (down && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) {
                movedSinceDown = true;
            }
            const rect = this.canvas.getBoundingClientRect();
            this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1,
                -((event.clientY - rect.top) / rect.height) * 2 + 1);
            this.raycaster.setFromCamera(this.pointer, this.camera);
            const nodeHit = this.nodeInstances ? this.raycaster.intersectObject(this.nodeInstances, false)[0] : null;
            if (nodeHit && Number.isInteger(nodeHit.instanceId)) {
                const node = this.graphNodes[nodeHit.instanceId];
                if (node !== this.hovered) {
                    this.hovered = node;
                    this.onHover(node, event.clientX, event.clientY);
                }
                this.canvas.style.cursor = 'pointer';
            } else {
                this.hovered = null;
                this.onHover(null);
                this.canvas.style.cursor = 'grab';
            }
        });
        this.canvas.addEventListener('pointerup', event => {
            this.lastPick = {
                phase: 'pointerup-entered', mode: this.mode,
                hasPointerDown: Boolean(down), movedSinceDown,
                x: event.clientX, y: event.clientY
            };
            const shouldSelect = !movedSinceDown;
            down = null;
            movedSinceDown = false;
            if (!shouldSelect) return;
            const rect = this.canvas.getBoundingClientRect();
            this.pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1,
                -((event.clientY - rect.top) / rect.height) * 2 + 1);
            this.raycaster.setFromCamera(this.pointer, this.camera);
            const nodeHit = this.nodeInstances ? this.raycaster.intersectObject(this.nodeInstances, false)[0] : null;
            const bodyHits = this.mode === 'moc' ? this.raycaster.intersectObject(this.avatar, true) : [];
            const bodyHit = bodyHits.find(hit => hit.object.userData.bodyPart);
            this.lastPick = {
                phase: 'pointerup-raycast', mode: this.mode, shouldSelect,
                bodyHit: bodyHit?.object.userData.bodyPart?.name || null,
                bodyDistance: bodyHit?.distance ?? null,
                nodeHit: Number.isInteger(nodeHit?.instanceId) ? this.graphNodes[nodeHit.instanceId]?.id : null,
                nodeDistance: nodeHit?.distance ?? null,
                callbackReady: typeof this.onSelection === 'function'
            };
            if (shouldSelect && bodyHit && (!nodeHit || bodyHit.distance <= nodeHit.distance + 0.015)) {
                const part = bodyHit.object.userData.bodyPart;
                this.selected = null;
                this.selectionGlow.visible = false;
                this.updateSelectedLines(null);
                this.lastPick.phase = 'body-part-selected';
                this.onSelection({ type: 'body_part', id: 'body:' + part.name, label: part.name, summary: part.description, properties: { ...part } });
                return;
            }
            if (shouldSelect && nodeHit && Number.isInteger(nodeHit.instanceId)) {
                this.select(this.graphNodes[nodeHit.instanceId]);
                return;
            }
        }, true);
        this.canvas.addEventListener('pointerleave', () => {
            this.hovered = null;
            this.onHover(null);
        });
    }

    resize() {
        const width = Math.max(1, this.canvas.clientWidth);
        const height = Math.max(1, this.canvas.clientHeight);
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        this.renderer.setSize(width, height, false);
    }

    setMode(mode, graph) {
        this.mode = mode;
        this.graph = graph;
        this.selected = null;
        this.simulation.playing = false;
        this.simulation.path = [];
        this.photon.visible = false;
        if (this.nodeInstances) {
            this.scene.remove(this.nodeInstances);
            this.nodeInstances.dispose();
            this.nodeInstances = null;
        }
        if (this.edgeLines) {
            this.scene.remove(this.edgeLines);
            this.edgeLines.geometry.dispose();
            this.edgeLines.material.dispose();
            this.edgeLines = null;
        }
        if (this.selectedLines) {
            this.scene.remove(this.selectedLines);
            this.selectedLines.geometry.dispose();
            this.selectedLines.material.dispose();
            this.selectedLines = null;
        }
        this.selectionGlow.visible = false;
        const showMocBody = mode === 'moc';
        this.avatar.visible = showMocBody;
        this.rings.visible = showMocBody;
        this.floor.visible = showMocBody;
        this.floorRing.visible = showMocBody;
        const layout = layoutGraph(graph, mode);
        this.graphNodes = layout.nodes;
        this.nodeById = layout.byId;
        this.edges = graph.edges;
        this.edgeAdjacency = new Map();
        for (const edge of this.edges) {
            if (!this.edgeAdjacency.has(edge.from)) this.edgeAdjacency.set(edge.from, []);
            if (!this.edgeAdjacency.has(edge.to)) this.edgeAdjacency.set(edge.to, []);
            this.edgeAdjacency.get(edge.from).push(edge);
            this.edgeAdjacency.get(edge.to).push(edge);
        }
        this.buildNodeInstances();
        this.buildEdges();
        this.controls.target.set(0, 1.25, 0);
        this.controls.update();
        this.camera.position.set(mode === 'moc' ? 10 : 13, mode === 'moc' ? 7 : 8, mode === 'moc' ? 16 : 20);
        this.controls.update();
    }

    buildNodeInstances() {
        if (!this.graphNodes.length) return;
        this.nodeInstances = new THREE.InstancedMesh(this.nodeGeometry, this.nodeMaterial, this.graphNodes.length);
        this.nodeInstances.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        const dummy = new THREE.Object3D();
        const color = new THREE.Color();
        this.graphNodes.forEach((node, index) => {
            dummy.position.copy(node.position);
            const radius = NODE_RADII[node.type] || 0.06;
            dummy.scale.setScalar(radius);
            dummy.updateMatrix();
            this.nodeInstances.setMatrixAt(index, dummy.matrix);
            color.set(node.properties?.color || NODE_COLORS[node.type] || '#9dbab7');
            this.nodeInstances.setColorAt(index, color);
        });
        this.nodeInstances.instanceMatrix.needsUpdate = true;
        if (this.nodeInstances.instanceColor) this.nodeInstances.instanceColor.needsUpdate = true;
        this.nodeInstances.castShadow = true;
        this.scene.add(this.nodeInstances);
    }

    buildEdges() {
        const positions = [];
        for (const edge of this.edges) {
            const from = this.nodeById.get(edge.from);
            const to = this.nodeById.get(edge.to);
            if (!from || !to) continue;
            positions.push(from.position.x, from.position.y, from.position.z, to.position.x, to.position.y, to.position.z);
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        const material = new THREE.LineBasicMaterial({ color: this.mode === 'moc' ? '#4f9c90' : '#526c87', transparent: true, opacity: this.mode === 'moc' ? 0.32 : 0.18, depthWrite: false });
        this.edgeLines = new THREE.LineSegments(geometry, material);
        this.scene.add(this.edgeLines);
    }

    updateSelectedLines(node) {
        if (this.selectedLines) {
            this.scene.remove(this.selectedLines);
            this.selectedLines.geometry.dispose();
            this.selectedLines.material.dispose();
            this.selectedLines = null;
        }
        const adjacent = node ? (this.edgeAdjacency.get(node.id) || []) : [];
        const values = [];
        for (const edge of adjacent) {
            const from = this.nodeById.get(edge.from);
            const to = this.nodeById.get(edge.to);
            if (!from || !to) continue;
            values.push(from.position.x, from.position.y, from.position.z, to.position.x, to.position.y, to.position.z);
        }
        if (!values.length) return;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(values, 3));
        const material = new THREE.LineBasicMaterial({ color: '#b9fff2', transparent: true, opacity: 0.96, depthWrite: false });
        this.selectedLines = new THREE.LineSegments(geometry, material);
        this.scene.add(this.selectedLines);
    }

    select(node) {
        this.selected = node || null;
        if (node) {
            this.selectionGlow.visible = true;
            this.selectionGlow.position.copy(node.position);
            this.updateSelectedLines(node);
        } else {
            this.selectionGlow.visible = false;
            this.updateSelectedLines(null);
        }
        this.onSelection(node || null);
    }

    selectById(id) {
        const node = this.nodeById.get(id);
        if (!node) return false;
        this.select(node);
        this.controls.target.copy(node.position);
        this.controls.update();
        return true;
    }

    search(query) {
        const value = String(query || '').trim().toLocaleLowerCase('vi');
        if (!value) return [];
        return this.graphNodes.filter(node => {
            const properties = node.properties || {};
            const haystack = [node.label, node.id, node.summary, properties.path, properties.domain, properties.family, properties.activationStatus].join(' ').toLocaleLowerCase('vi');
            return haystack.includes(value);
        }).slice(0, 60);
    }

    createSimulationRoute(scenario) {
        const capabilityId = scenario === 'analysis' ? 'analysis' : scenario === 'knowledge' ? 'knowledge' : 'fortune';
        const capabilityNode = 'capability:' + capabilityId;
        const skills = this.graphNodes.filter(node => node.type === 'moc_skill');
        const pattern = scenario === 'analysis' ? /research|analysis|literature|literary/i :
            scenario === 'knowledge' ? /research|knowledge|search|reference/i : /poetry|creative|reflection|writing/i;
        const targetSkill = skills.find(node => pattern.test([node.id, node.label, node.properties?.description, node.properties?.domain].join(' ')));
        const familyId = targetSkill ? 'skill-family:' + targetSkill.properties.family : null;
        const proposal = ['stage:input', 'stage:router', 'orchestrator:moc', 'stage:rag', 'stage:core', capabilityNode, 'stage:skills'];
        if (familyId) proposal.push(familyId);
        if (targetSkill) proposal.push(targetSkill.id);
        proposal.push('stage:output');
        const path = [];
        for (const id of proposal) {
            if (!this.nodeById.has(id)) continue;
            if (path.length) {
                const previous = path[path.length - 1];
                const edgeExists = this.edges.some(edge => edge.from === previous && edge.to === id);
                if (!edgeExists) {
                    if (id === 'stage:output' && this.edges.some(edge => edge.from === previous && edge.to === id)) path.push(id);
                    continue;
                }
            }
            path.push(id);
        }
        this.simulation = { path, step: 0, progress: 0, playing: false, lastTick: 0, scenario };
        this.onSimulation(this.getSimulationState());
        return this.getSimulationState();
    }

    getSimulationState() {
        const path = this.simulation.path;
        const current = path[this.simulation.step] || '';
        const next = path[this.simulation.step + 1] || '';
        return {
            playing: this.simulation.playing, step: this.simulation.step,
            total: Math.max(0, path.length - 1), progress: this.simulation.progress,
            current: this.nodeById.get(current)?.label || 'Chưa bắt đầu',
            next: this.nodeById.get(next)?.label || '',
            scenario: this.simulation.scenario
        };
    }

    playSimulation() {
        if (!this.simulation.path.length) this.createSimulationRoute('fortune');
        if (this.simulation.step >= this.simulation.path.length - 1) {
            this.simulation.step = 0;
            this.simulation.progress = 0;
        }
        this.simulation.playing = !this.simulation.playing;
        this.simulation.lastTick = performance.now();
        this.onSimulation(this.getSimulationState());
    }

    stepSimulation(delta) {
        if (!this.simulation.path.length) this.createSimulationRoute('fortune');
        this.simulation.playing = false;
        this.simulation.step = Math.max(0, Math.min(this.simulation.path.length - 1, this.simulation.step + delta));
        this.simulation.progress = 0;
        this.onSimulation(this.getSimulationState());
    }

    setScenario(scenario) {
        this.createSimulationRoute(scenario);
        this.photon.visible = false;
    }

    updatePhoton() {
        const sim = this.simulation;
        if (!sim.path.length || sim.step >= sim.path.length - 1) {
            this.photon.visible = false;
            return;
        }
        const from = this.nodeById.get(sim.path[sim.step]);
        const to = this.nodeById.get(sim.path[sim.step + 1]);
        if (!from || !to) {
            this.photon.visible = false;
            return;
        }
        const direction = new THREE.Vector3().subVectors(to.position, from.position);
        const positions = this.photonGeometry.attributes.position.array;
        for (let i = 0; i < 8; i++) {
            const amount = Math.max(0, sim.progress - i * 0.045);
            const point = from.position.clone().addScaledVector(direction, amount);
            positions[i * 3] = point.x;
            positions[i * 3 + 1] = point.y;
            positions[i * 3 + 2] = point.z;
        }
        this.photonGeometry.attributes.position.needsUpdate = true;
        this.photon.visible = true;
    }

    animate(now) {
        const time = (now - this.clockStart) / 1000;
        this.controls.update();
        this.avatar.userData.update(time);
        this.rings.children.forEach((ring, index) => {
            ring.rotation.z += (index % 2 ? -1 : 1) * 0.00035;
        });
        if (this.simulation.playing) {
            const elapsed = Math.max(0, now - this.simulation.lastTick);
            this.simulation.lastTick = now;
            this.simulation.progress += elapsed / 1100;
            if (this.simulation.progress >= 1) {
                this.simulation.progress = 0;
                this.simulation.step += 1;
                if (this.simulation.step >= this.simulation.path.length - 1) {
                    this.simulation.playing = false;
                }
                this.onSimulation(this.getSimulationState());
            }
            this.updatePhoton();
        } else if (this.simulation.path.length && this.simulation.step < this.simulation.path.length - 1) {
            this.updatePhoton();
        } else {
            this.photon.visible = false;
        }
        this.renderer.render(this.scene, this.camera);
        this.frame = requestAnimationFrame(this.animate);
    }

    dispose() {
        cancelAnimationFrame(this.frame);
        this.resizeObserver.disconnect();
        this.controls.dispose();
        const geometries = new Set();
        const materials = new Set();
        this.scene.traverse(object => {
            if (object.geometry) geometries.add(object.geometry);
            if (Array.isArray(object.material)) object.material.forEach(material => materials.add(material));
            else if (object.material) materials.add(object.material);
        });
        geometries.forEach(geometry => geometry.dispose());
        materials.forEach(material => material.dispose());
        this.environmentTarget.dispose();
        this.pmrem.dispose();
        this.renderer.dispose();
    }
}

async function boot() {
    const canvas = document.getElementById('graph-canvas');
    const loading = document.getElementById('graph-loading');
    const status = document.getElementById('graph-error');
    try {
        const data = await loadGraphData();
        const viewer = new MocGraph3D(
            canvas,
            node => window.mocGraphUI?.showDetails(node),
            (node, x, y) => window.mocGraphUI?.showHover(node, x, y),
            state => window.mocGraphUI?.showSimulation(state)
        );
        const ui = mountGraphUI(viewer, data);
        viewer.setMode('files', data.files);
        ui.setData(data);
        window.mocGraphUI = ui;
        window.mocGraphViewer = viewer;
        loading.hidden = true;
        document.getElementById('graph-stats').textContent =
            data.files.stats.files.toLocaleString('vi-VN') + ' tệp · ' +
            data.files.stats.dataRecords.toLocaleString('vi-VN') + ' bản ghi';
        document.getElementById('mode-files-count').textContent = data.files.stats.files.toLocaleString('vi-VN');
        document.getElementById('mode-moc-count').textContent =
            data.moc.stats.capabilities + ' năng lực · ' + data.moc.stats.skills + ' kỹ năng';
    } catch (error) {
        loading.hidden = true;
        status.hidden = false;
        status.textContent = error?.message || 'Không thể khởi tạo đồ thị 3D.';
        console.error('[Mộc Graph3D]', error);
    }
}
document.addEventListener('DOMContentLoaded', boot, { once: true });
window.addEventListener('pagehide', () => window.mocGraphViewer?.dispose(), { once: true });
