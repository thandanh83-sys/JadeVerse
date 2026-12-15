import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const readJson = path => JSON.parse(readFileSync(resolve(root, path), 'utf8'));

test('every work catalogue path resolves to an existing detail file', () => {
    const catalog = readJson('data/van/tac-pham/danh-muc.json');
    assert.equal(catalog.length, 94);
    const byId = new Map(catalog.map(row => [row.id, row]));
    for (const row of catalog) {
        assert.ok(row.id && row.file, `Missing id/file: ${JSON.stringify(row)}`);
        assert.ok(existsSync(resolve(root, 'data', row.file)), `Missing work detail: ${row.file}`);
        const textPath = row.textRecordFile || row.contentFile;
        if (textPath) {
            assert.match(textPath, new RegExp(`^van/tac-pham/van-ban/${row.categoryId || row.loai_hinh}/${row.id.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\        assert.ok(existsSync(resolve(root, 'data', row.file)), `Missing work detail: ${row.file}`);
    }

    const index')}\\.jsonimport test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const readJson = path => JSON.parse(readFileSync(resolve(root, path), 'utf8'));

test('every work catalogue path resolves to an existing detail file', () => {
    const catalog = readJson('data/van/tac-pham/danh-muc.json');
    assert.equal(catalog.length, 94);
    const byId = new Map(catalog.map(row => [row.id, row]));
    for (const row of catalog) {
        assert.ok(row.id && row.file, `Missing id/file: ${JSON.stringify(row)}`);
), `Non-canonical original-text path for ${row.id}`);
            const absoluteTextPath = resolve(root, 'data', textPath);
            assert.ok(existsSync(absoluteTextPath), `Missing original-text record: ${textPath}`);
            const textRecord = readJson(`data/${textPath}`);
            assert.equal(textRecord.id, row.id, `Original-text ID mismatch: ${row.id}`);
            assert.equal(textRecord.title, row.title, `Original-text title mismatch: ${row.id}`);
        }
    }

    const index = readJson('data/van/tac-pham/muc-luc.json');
    const seen = new Set();
    const visit = value => {
        if (Array.isArray(value)) return value.forEach(visit);
        if (!value || typeof value !== 'object') return;
        if (typeof value.id === 'string' && typeof value.path === 'string') {
            const row = byId.get(value.id);
            if (row) {
                assert.equal(resolve(root, 'data/van/tac-pham', value.path), resolve(root, 'data', row.file), `Stale index path for ${value.id}`);
                seen.add(value.id);
            }
        }
        Object.values(value).forEach(visit);
    };
    visit(index);
    assert.equal(seen.size, catalog.length, 'Mục lục must include every catalog work ID');
});

test('all genre catalogue module paths resolve', () => {
    for (const [catalogPath, base] of [
        ['data/van/the-loai/danh-muc.json', 'data'],
        ['data/van/the-loai/tu-dien-the-loai.json', 'data']
    ]) {
        for (const row of readJson(catalogPath)) {
            assert.ok(row.id && row.file, `Missing id/file in ${catalogPath}`);
            assert.ok(existsSync(resolve(root, base, row.file)), `Missing genre module: ${row.file}`);
        }
    }
});
