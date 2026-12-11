import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const readJson = path => JSON.parse(readFileSync(resolve(root, path), 'utf8'));

test('every work catalogue path resolves to an existing detail file', () => {
    const catalog = readJson('data/data-tac-pham.json');
    assert.equal(catalog.length, 94);
    const byId = new Map(catalog.map(row => [row.id, row]));
    for (const row of catalog) {
        assert.ok(row.id && row.file, `Missing id/file: ${JSON.stringify(row)}`);
        assert.ok(existsSync(resolve(root, 'data', row.file)), `Missing work detail: ${row.file}`);
    }

    const index = readJson('data/tac-pham-muc-luc.json');
    const seen = new Set();
    const visit = value => {
        if (Array.isArray(value)) return value.forEach(visit);
        if (!value || typeof value !== 'object') return;
        if (typeof value.id === 'string' && typeof value.path === 'string') {
            const row = byId.get(value.id);
            if (row) {
                assert.equal(value.path, `./${row.file}`, `Stale index path for ${value.id}`);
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
        ['data/data-the-loai.json', 'data'],
        ['data/data-tu-dien-the-loai.json', 'data']
    ]) {
        for (const row of readJson(catalogPath)) {
            assert.ok(row.id && row.file, `Missing id/file in ${catalogPath}`);
            assert.ok(existsSync(resolve(root, base, row.file)), `Missing genre module: ${row.file}`);
        }
    }
});


test('every broad work type and subgenre has its matching directory', () => {
    const broadTypes = readJson('data/data-the-loai.json');
    const subgenres = readJson('data/data-tu-dien-the-loai.json');

    for (const row of broadTypes) {
        const path = resolve(root, 'data', 'tac-pham', row.id);
        assert.ok(existsSync(path), 'Missing broad work-type directory: ' + path);
        assert.ok(statSync(path).isDirectory(), 'Broad work-type path is not a directory: ' + path);
        assert.ok(readFileSync(resolve(root, row.file), 'utf8').length > 0,
            'Broad work-type module is empty: ' + row.file);
    }

    for (const row of subgenres) {
        const path = resolve(root, 'data', 'tac-pham', row.parent, row.id);
        assert.ok(existsSync(path), 'Missing subgenre directory: ' + path);
        assert.ok(statSync(path).isDirectory(), 'Subgenre path is not a directory: ' + path);
    }
});
