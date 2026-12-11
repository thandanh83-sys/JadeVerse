import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { EventEmitter } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PassThrough } from 'node:stream';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createJsonMemoryStore, createLocalAssistantLoop, createMocOM0Adapter, createOm0CapabilitySuite, OM0_CAPABILITIES, startOm0Worker } from '../../moc/native/om0/assistant.mjs';
import { MocAI } from '../../js/ai/moc-master.js';

async function withTempDirectory(run) {
    const directory = await mkdtemp(join(tmpdir(), 'van-hien-assistant-'));
    try {
        await run(directory);
    } finally {
        await rm(directory, { recursive: true, force: true });
    }
}

test('JSON memory serializes concurrent writes without losing turns', async () => {
    await withTempDirectory(async directory => {
        const filePath = join(directory, 'memory.json');
        const memory = createJsonMemoryStore({ filePath, maxEntries: 100 });
        const writes = await Promise.all(Array.from({ length: 32 }, (_, index) =>
            memory.remember({
                scopeId: 'scope-a',
                actorId: 'reader-a',
                userText: 'Câu hỏi số ' + index,
                assistantText: 'Câu trả lời số ' + index
            })
        ));
        const saved = JSON.parse(await readFile(filePath, 'utf8'));
        assert.equal(writes.length, 32);
        assert.equal(saved.entries.length, 32);
        assert.equal(new Set(saved.entries.map(entry => entry.id)).size, 32);
    });
});

test('JSON memory search isolates scope and actor identities', async () => {
    await withTempDirectory(async directory => {
        const memory = createJsonMemoryStore({ filePath: join(directory, 'memory.json') });
        await memory.remember({
            scopeId: 'scope-a', actorId: 'reader-a',
            userText: 'Truyện Kiều và Nguyễn Du', assistantText: 'Dữ liệu của người đọc A.'
        });
        await memory.remember({
            scopeId: 'scope-a', actorId: 'reader-b',
            userText: 'Truyện Kiều và Nguyễn Du', assistantText: 'Dữ liệu của người đọc B.'
        });
        await memory.remember({
            scopeId: 'scope-b', actorId: 'reader-a',
            userText: 'Truyện Kiều và Nguyễn Du', assistantText: 'Dữ liệu của phạm vi B.'
        });

        const results = await memory.search({
            scopeId: 'scope-a', actorId: 'reader-a', query: 'Nguyễn Du', limit: 10
        });
        assert.equal(results.length, 1);
        assert.match(results[0].text, /người đọc A/);
        const unaccented = await memory.search({
            scopeId: 'scope-a', actorId: 'reader-a', query: 'truyen kieu', limit: 10
        });
        assert.equal(unaccented.length, 1);
        assert.match(unaccented[0].text, /Truyện Kiều/);
    });
});

test('JSON memory can be explicitly cleared, including an unsupported prior schema', async () => {
    await withTempDirectory(async directory => {
        const filePath = join(directory, 'memory.json');
        const memory = createJsonMemoryStore({ filePath });
        await memory.remember({
            scopeId: 'scope-a', actorId: 'reader-a',
            userText: 'Nội dung cần xóa', assistantText: 'Bản ghi cần xóa.'
        });
        const result = await memory.clear();
        assert.deepEqual(result, { cleared: true, count: 0 });
        assert.deepEqual(await memory.search({
            scopeId: 'scope-a', actorId: 'reader-a', query: 'nội dung'
        }), []);

        await writeFile(filePath, JSON.stringify({ schemaVersion: 99, entries: [] }), 'utf8');
        await memory.clear();
        const saved = JSON.parse(await readFile(filePath, 'utf8'));
        assert.deepEqual(saved, { schemaVersion: 1, entries: [] });
    });
});

test('native assistant --clear-memory clears the configured store without starting the worker', async () => {
    await withTempDirectory(async directory => {
        const filePath = join(directory, 'memory.json');
        const memory = createJsonMemoryStore({ filePath });
        await memory.remember({
            scopeId: 'scope-a', actorId: 'reader-a',
            userText: 'Bản ghi trước khi chạy CLI', assistantText: 'Cần được xóa.'
        });

        const child = spawn(process.execPath, [
            fileURLToPath(new URL('../../moc/native/om0/assistant.mjs', import.meta.url)),
            '--clear-memory'
        ], {
            env: { ...process.env, VAN_HIEN_MEMORY_PATH: filePath },
            stdio: ['ignore', 'pipe', 'pipe']
        });
        let stdout = '';
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', chunk => { stdout += chunk; });
        const exitCode = await new Promise((resolve, reject) => {
            child.once('error', reject);
            child.once('exit', code => resolve(code));
        });
        assert.equal(exitCode, 0);
        assert.match(stdout, /Đã xóa trí nhớ cục bộ của Mộc/);
        const saved = JSON.parse(await readFile(filePath, 'utf8'));
        assert.deepEqual(saved, { schemaVersion: 1, entries: [] });
    });
});

test('JSON memory rejects unsupported schema instead of silently replacing it', async () => {
    await withTempDirectory(async directory => {
        const filePath = join(directory, 'memory.json');
        await writeFile(filePath, JSON.stringify({ schemaVersion: 99, entries: [] }), 'utf8');
        const memory = createJsonMemoryStore({ filePath });
        await assert.rejects(
            memory.search({ scopeId: 'scope-a', actorId: 'reader-a', query: 'văn học' }),
            /unsupported schema/
        );
    });
});

test('local assistant loop aborts before generation and advertises no external inference API', async () => {
    let generated = false;
    const loop = createLocalAssistantLoop({
        generate: async () => {
            generated = true;
            return 'Không được gọi';
        }
    });
    assert.equal(loop.capabilities.externalInferenceApis, false);
    assert.equal(loop.capabilities.httpInferenceServer, false);
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
        loop.processText({ text: 'Tra cứu văn học', signal: controller.signal }),
        error => error.code === 'ASSISTANT_ABORTED'
    );
    assert.equal(generated, false);
});

test('MocAI local model gateway exposes OM-0 through the single model owner', async () => {
    const previous = MocAI.getModelRuntimeStatus();
    const adapter = createMocOM0Adapter({
        async generate(messages, options) {
            assert.equal(messages[0].role, 'system');
            assert.equal(options.maxNewTokens, 41);
            return { text: 'Mộc diễn đạt từ bằng chứng.' };
        },
        async close() {}
    });
    try {
        assert.deepEqual(MocAI.attachLocalModelRuntime(adapter), {
            ok: true, connected: true, modelId: 'openmind-om0'
        });
        const result = await MocAI.invokeLocalModel('moc-response', {
            messages: [{ role: 'system', content: 'Chỉ dẫn' }],
            maxNewTokens: 41,
            temperature: 0.2
        });
        assert.equal(result.status, 'ok');
        assert.equal(result.modelId, 'openmind-om0');
        assert.equal(result.result.text, 'Mộc diễn đạt từ bằng chứng.');
    } finally {
        MocAI.attachLocalModelRuntime(null);
        if (previous.connected) {
            throw new Error('Test isolation expected no pre-attached native model runtime');
        }
    }
});

test('native worker startup has a bounded timeout and terminates a hung child', async () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.killed = false;
    child.kill = () => {
        child.killed = true;
        child.stdout.end();
        child.stderr.end();
        child.stdin.destroy();
        queueMicrotask(() => child.emit('exit', null, 'SIGTERM'));
        return true;
    };

    await assert.rejects(
        startOm0Worker({ spawnProcess: () => child, startupTimeoutMs: 10 }),
        /startup timed out/
    );
    assert.equal(child.killed, true);
});

test('local assistant continues when persistent memory read and write fail', async () => {
    const loop = createLocalAssistantLoop({
        memory: {
            async search() { throw new Error('memory file is unreadable'); },
            async remember() { throw new Error('memory file is read-only'); }
        },
        generate: async () => 'Câu trả lời vẫn được tạo.'
    });
    const result = await loop.processText({ text: 'Tra cứu một tác phẩm.' });
    assert.equal(result.text, 'Câu trả lời vẫn được tạo.');
    assert.equal(result.recalled, 0);
    assert.match(result.memoryReadError, /unreadable/);
    assert.equal(result.memory.stored, false);
    assert.match(result.memory.error, /read-only/);
});

test('native worker exchanges the line protocol and shuts down cleanly', async () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.killed = false;
    child.received = [];
    let buffer = '';
    child.stdin.on('data', chunk => {
        buffer += chunk.toString('utf8');
        const lines = buffer.split('\n');
        buffer = lines.pop();
        for (const line of lines) {
            if (!line.trim()) continue;
            const message = JSON.parse(line);
            child.received.push(message);
            if (message.op === 'generate') {
                child.stdout.write(JSON.stringify({
                    id: message.id, ok: true, text: 'Mộc phản hồi từ worker.'
                }) + '\n');
            } else if (message.op === 'shutdown') {
                child.stdout.end();
                child.stderr.end();
                queueMicrotask(() => child.emit('exit', 0, null));
            }
        }
    });
    child.kill = () => {
        child.killed = true;
        child.stdout.end();
        child.stderr.end();
        queueMicrotask(() => child.emit('exit', null, 'SIGTERM'));
        return true;
    };
    queueMicrotask(() => child.stdout.write(JSON.stringify({ type: 'ready', ok: true, model: 'openmind-om0' }) + '\n'));

    const worker = await startOm0Worker({ spawnProcess: () => child, startupTimeoutMs: 100 });
    const response = await worker.generate(
        [{ role: 'user', content: 'Xin chào Mộc' }],
        { maxNewTokens: 17, temperature: 0.3 }
    );
    assert.equal(response.text, 'Mộc phản hồi từ worker.');
    const request = child.received.find(message => message.op === 'generate');
    assert.equal(request.max_new_tokens, 17);
    assert.equal(request.temperature, 0.3);

    await worker.close();
    assert.equal(child.received.at(-1).op, 'shutdown');
    assert.equal(child.killed, false);
});

test('native worker treats malformed protocol output as fatal', async () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.killed = false;
    child.kill = () => {
        child.killed = true;
        child.stdout.end();
        child.stderr.end();
        child.stdin.destroy();
        queueMicrotask(() => child.emit('exit', null, 'SIGTERM'));
        return true;
    };
    queueMicrotask(() => child.stdout.write(JSON.stringify({ type: 'ready', ok: true }) + '\n'));

    const worker = await startOm0Worker({ spawnProcess: () => child, startupTimeoutMs: 100 });
    const pending = worker.generate([{ role: 'user', content: 'Kiểm thử giao thức' }]);
    child.stdout.write('not-json\n');
    await assert.rejects(pending, /malformed protocol line/);
    assert.equal(child.killed, true);
});

test('native worker shutdown has a bounded timeout and kills a hung child', async () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.killed = false;
    child.kill = () => {
        child.killed = true;
        child.stdout.destroy();
        child.stderr.destroy();
        child.stdin.destroy();
        return true;
    };
    queueMicrotask(() => child.stdout.write(JSON.stringify({ type: 'ready', ok: true }) + '\n'));

    const worker = await startOm0Worker({
        spawnProcess: () => child,
        startupTimeoutMs: 100,
        shutdownTimeoutMs: 10
    });
    await worker.close();
    assert.equal(child.killed, true);
});

test('native worker validates shutdown timeout bounds', async () => {
    await assert.rejects(
        startOm0Worker({ spawnProcess: () => ({}), shutdownTimeoutMs: 0 }),
        /shutdownTimeoutMs must be an integer/
    );
});

test('OM-0 capability suite exposes model, training, evaluation and teacher governance as one Mộc surface', async () => {
    const suite = createOm0CapabilitySuite();
    assert.deepEqual(suite.catalog.map(item => item.id), OM0_CAPABILITIES.map(item => item.id));
    assert.deepEqual(
        OM0_CAPABILITIES.map(item => item.id),
        ['local-inference','checkpoint-inspection','hardware-preflight','training','evaluation','teacher-generation','teacher-review','teacher-audit','persistent-memory']
    );
});

test('OM-0 preflight uses a fixed Python script without a shell and parses its readiness report', async () => {
    let invoked;
    const fakeSpawn = (executable, args, options) => {
        invoked = {executable,args,options};
        const child = new EventEmitter();
        child.stdout = new PassThrough();
        child.stderr = new PassThrough();
        queueMicrotask(() => child.stdout.end(JSON.stringify({ok:true,ready_for_training:false,blockers:['No accelerator']})));
        setImmediate(() => child.emit('exit', 2, null));
        return child;
    };
    const suite = createOm0CapabilitySuite({python:'python-test',spawnProcess:fakeSpawn});
    const report = await suite.preflight();
    assert.equal(report.ready_for_training, false);
    assert.equal(report.processExitCode, 2);
    assert.equal(invoked.executable, 'python-test');
    assert.equal(invoked.options.shell, false);
    assert.equal(invoked.args[1].endsWith('om0_preflight.py'), true);
});

test('OM-0 training rejects invalid architecture before starting a process', async () => {
    const suite = createOm0CapabilitySuite({spawnProcess:() => { throw new Error('must not spawn'); }});
    await assert.rejects(
        suite.train({dataPath:'/tmp/corpus',heads:3,kvHeads:2}),
        /kvHeads must divide heads/
    );
    await assert.rejects(
        suite.generateTeacher({outputPath:'/tmp/teacher.jsonl',maxTokens:5000}),
        /Invalid teacher generation options/
    );
});

test('OM-0 native worker is routed through the Mộc local model gateway', async () => {
    const adapter = createMocOM0Adapter({
        async generate(messages, options) {
            assert.equal(messages[0].role, 'user');
            assert.equal(options.maxNewTokens, 48);
            assert.equal(options.temperature, 0.25);
            return { ok: true, model: 'openmind-om0', text: 'Mộc đã nhận câu hỏi.' };
        }
    });
    try {
        assert.deepEqual(MocAI.attachLocalModelRuntime(adapter), {
            ok: true, connected: true, modelId: 'openmind-om0'
        });
        const result = await MocAI.invokeLocalModel('moc-response', {
            messages: [{ role: 'user', content: 'Xin chào Mộc.' }],
            maxNewTokens: 48,
            temperature: 0.25
        });
        assert.equal(result.status, 'ok');
        assert.equal(result.modelId, 'openmind-om0');
        assert.equal(result.result.text, 'Mộc đã nhận câu hỏi.');
    } finally {
        MocAI.attachLocalModelRuntime(null);
    }
});


test('native worker abort rejects pending inference and escalates SIGTERM to SIGKILL', async () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.stdin = new PassThrough();
    child.killed = false;
    child.signals = [];
    child.kill = signal => {
        child.signals.push(signal);
        if (signal === 'SIGKILL') {
            child.killed = true;
            child.stdout.end();
            child.stderr.end();
            child.stdin.destroy();
            queueMicrotask(() => child.emit('exit', null, 'SIGKILL'));
        }
        return true;
    };
    queueMicrotask(() => child.stdout.write(JSON.stringify({
        type: 'ready', ok: true, model: 'openmind-om0'
    }) + '\n'));

    const worker = await startOm0Worker({
        spawnProcess: () => child,
        startupTimeoutMs: 100,
        abortGraceMs: 5
    });
    const controller = new AbortController();
    const pending = worker.generate(
        [{ role: 'user', content: 'Yêu cầu đang chờ worker.' }],
        { signal: controller.signal }
    );

    controller.abort();
    await assert.rejects(pending, /aborted/);
    assert.deepEqual(child.signals, ['SIGTERM', 'SIGKILL']);
    assert.equal(child.killed, true);
    await assert.rejects(
        worker.generate([{ role: 'user', content: 'Không được gửi tiếp.' }]),
        /worker is closed/
    );
    await worker.close();
});


test('Mộc detaches the persistent OM-0 adapter after its worker is aborted', async () => {
    const previous = MocAI.getModelRuntimeStatus();
    assert.equal(previous.connected, false, 'test isolation expects no attached model runtime');
    const worker = {
        generate(_messages, { signal } = {}) {
            return new Promise((_resolve, reject) => {
                signal?.addEventListener('abort', () => {
                    reject(Object.assign(new Error('Assistant request was aborted'), {
                        code: 'ASSISTANT_ABORTED'
                    }));
                }, { once: true });
            });
        }
    };
    const adapter = createMocOM0Adapter(worker);
    assert.equal(MocAI.attachLocalModelRuntime(adapter).ok, true);
    const controller = new AbortController();
    const pending = MocAI.invokeLocalModel(
        'moc-response',
        { messages: [{ role: 'user', content: 'Kiểm tra hủy worker.' }] },
        { signal: controller.signal }
    );

    controller.abort();
    const result = await pending;
    assert.equal(result.status, 'cancelled');
    assert.equal(MocAI.getModelRuntimeStatus().connected, false);
    MocAI.attachLocalModelRuntime(null);
});


test('OM-0 command abort escalates a non-responsive child from SIGTERM to SIGKILL', async () => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    child.exitCode = null;
    child.signalCode = null;
    child.signals = [];
    child.kill = signal => {
        child.signals.push(signal);
        if (signal === 'SIGKILL') {
            child.signalCode = 'SIGKILL';
            child.stdout.end();
            child.stderr.end();
            queueMicrotask(() => child.emit('exit', null, 'SIGKILL'));
        }
        return true;
    };

    const suite = createOm0CapabilitySuite({
        python: 'python',
        spawnProcess: () => child,
        repoRoot: '/tmp',
        abortGraceMs: 5
    });
    const controller = new AbortController();
    const pending = suite.status({ signal: controller.signal });

    controller.abort();
    await assert.rejects(pending, error => error.code === 'ABORT_ERR');
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.deepEqual(child.signals, ['SIGTERM', 'SIGKILL']);
});
