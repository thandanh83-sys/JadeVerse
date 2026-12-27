import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildFileGraph,
    buildMocIntelligenceGraph,
    parseSecuritySkillIds
} from '../js/graph3d-moc-data.js';

function assertAllEdgesResolve(graph) {
    const ids = new Set(graph.nodes.map(node => node.id));
    for (const edge of graph.edges) {
        assert.ok(ids.has(edge.from), 'missing source node: ' + edge.from);
        assert.ok(ids.has(edge.to), 'missing target node: ' + edge.to);
    }
}

test('file graph merges repository paths, references and source records without dangling edges', () => {
    const fileMap = {
        files: [
            { id: 'file:./js/main.js', path: './js/main.js', category: 'source', bytes: 120, sha256: 'a' },
            { id: 'file:./data/sample.json', path: './data/sample.json', category: 'data', bytes: 80, sha256: 'b' },
            { id: 'file:./docs/guide.md', path: './docs/guide.md', category: 'docs', bytes: 40, sha256: 'c' }
        ],
        directories: [
            { id: 'dir:./js', path: './js/' },
            { id: 'dir:./data', path: './data/' },
            { id: 'dir:./docs', path: './docs/' }
        ],
        references: [
            { from: 'file:./js/main.js', to: 'file:./docs/guide.md', relation: 'static-import', specifier: '../docs/guide.md' },
            { from: 'file:./js/main.js', to: 'file:./missing.js', relation: 'unresolved', specifier: './missing.js' }
        ]
    };
    const dataMap = {
        files: [{ id: 'file:./data/sample.json', path: './data/sample.json', recordCount: 1, category: 'sample' }],
        records: [{ id: 'record:sample:one', recordType: 'sample', recordId: 'one', label: 'Sample record', sourceFile: './data/sample.json', fields: ['id'] }],
        edges: [{ from: 'file:./data/sample.json', to: 'record:sample:one', relation: 'contains', field: 'records' }],
        unresolvedReferences: []
    };

    const graph = buildFileGraph({ fileMap, dataMap });
    assert.equal(graph.stats.files, 3);
    assert.equal(graph.stats.directories, 3);
    assert.equal(graph.stats.dataRecords, 1);
    assert.ok(graph.nodes.some(node => node.id === 'record:sample:one'));
    assert.ok(graph.edges.some(edge => edge.relation === 'static_reference'));
    assert.ok(graph.edges.every(edge => edge.to !== 'file:./missing.js'));
    assertAllEdgesResolve(graph);
});

test('Mộc intelligence graph keeps six stages, runtime capabilities, skill packages and security skills distinct', () => {
    const capabilityIds = [
        'literature', 'poetics', 'analysis', 'fortune', 'knowledge', 'history',
        'translation', 'character', 'comparison', 'khuc-tan-thuong', 'goi-mo',
        'programming', 'math-simulator', 'visualization'
    ];
    const catalogIds = capabilityIds.slice(0, 11);
    const skills = Array.from({ length: 91 }, (_, index) => ({
        id: 'engineering/skill-' + String(index).padStart(2, '0'),
        name: 'Skill ' + index,
        domain: 'engineering',
        description: 'Native skill descriptor ' + index,
        license: 'MIT + Commons Clause',
        moc: {
            capabilityFamily: 'engineering-quality',
            activationStatus: 'native-implemented',
            nativeImplementation: true,
            runtimeExecution: 'native-js',
            nativeImplementationPath: 'js/ai/native-skills/skill-' + index + '.js'
        }
    }));
    const securitySkillIds = [
        'detecting-indirect-prompt-injection',
        'securing-agent-tool-boundary',
        'protecting-secrets-and-sensitive-data',
        'hardening-ci-cd-supply-chain',
        'verifying-output-and-audit-integrity',
        'responding-to-security-incidents'
    ];
    const graph = buildMocIntelligenceGraph({
        capabilityIds,
        getCapabilityInfo: id => ({ name: 'Capability ' + id, description: 'Native handler ' + id, methods: { run: 'run' } }),
        catalog: { currentNgocThanhCapabilities: catalogIds.map(id => ({ id, source: 'catalog.js' })) },
        skillIndex: { skills },
        securitySkillIds,
        repositoryPaths: skills.map(item => item.moc.nativeImplementationPath)
    });

    assert.equal(graph.stats.stages, 6);
    assert.equal(graph.stats.capabilities, 14);
    assert.equal(graph.stats.catalogCapabilities, 11);
    assert.equal(graph.stats.skills, 91);
    assert.equal(graph.stats.securitySkills, 6);
    assert.equal(graph.nodes.filter(node => node.type === 'moc_orchestrator').length, 1);
    assert.equal(graph.nodes.filter(node => node.type === 'moc_skill').length, 91);
    assert.equal(graph.nodes.filter(node => node.type === 'moc_security_skill').length, 6);
    assert.ok(graph.nodes.filter(node => node.type === 'moc_skill').every(
        node => node.properties.nativeImplementationFileExists
    ));
    const outsideCatalog = graph.nodes.filter(node => node.type === 'moc_capability' && !node.properties.catalogDeclared);
    assert.equal(outsideCatalog.length, 3);
    assert.ok(graph.edges.some(edge => edge.from === 'capability:fortune' && edge.to === 'stage:skills'));
    assertAllEdgesResolve(graph);
});

test('security skill IDs are read from the named internal skill index', () => {
    const markdown = [
        '## Skills',
        '1. \`detecting-indirect-prompt-injection\` — screen untrusted content.',
        '2. \`securing-agent-tool-boundary\` — least privilege.',
        '3. \`securing-agent-tool-boundary\` — duplicate is ignored.'
    ].join('\n');
    assert.deepEqual(parseSecuritySkillIds(markdown), [
        'detecting-indirect-prompt-injection',
        'securing-agent-tool-boundary'
    ]);
});
