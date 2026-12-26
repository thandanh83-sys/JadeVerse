import test from 'node:test';
import assert from 'node:assert/strict';
import { canExportFullText, normalizeRightsStatus, protectedSourceTextLeaks, resolveRightsStatus } from '../js/runtime/rights-policy.js';

test('canonical rights states fail closed unless explicitly exportable', () => {
    for (const state of ['public_domain', 'licensed', 'authorized']) assert.equal(canExportFullText(state), true);
    for (const state of ['restricted', 'unknown', 'unrecognized']) assert.equal(canExportFullText(state), false);
    assert.equal(normalizeRightsStatus('permission_granted'), 'authorized');
});

test('nested snake_case rights metadata is resolved consistently', () => {
    const record = { data: { rights_status: 'licensed' } };
    assert.equal(resolveRightsStatus(record), 'licensed');
    assert.equal(canExportFullText(record), true);
    assert.equal(canExportFullText({ rights_status: 'public_domain' }), true);
    assert.equal(canExportFullText({ data: { rightsStatus: 'restricted' } }), false);
});

test('restricted and unknown source echoes are blocked after Vietnamese normalization', () => {
    const source = 'Những câu chữ có bản quyền phải được giữ trong kho nội bộ, không phát tán.';
    assert.equal(protectedSourceTextLeaks(source, [{ rights_status: 'restricted', body: source }]), true);
    assert.equal(protectedSourceTextLeaks('NHUNG CAU CHU CO BAN QUYEN PHAI DUOC GIU TRONG KHO NOI BO, KHONG PHAT TAN.', [{ body: source }]), true);
    assert.equal(protectedSourceTextLeaks('Một nhận xét khái quát, không trích nguyên văn nguồn.', [{ body: source }]), false);
});

test('exportable source is not blocked by the protected-source matcher', () => {
    const source = 'Một văn bản đã xác định rõ quyền public domain được phép xuất toàn văn.';
    assert.equal(protectedSourceTextLeaks(source, [{ rightsStatus: 'public_domain', body: source }]), false);
});
