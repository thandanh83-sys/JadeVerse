import assert from 'node:assert/strict';
import { test } from 'node:test';
import { showAlert, showConfirm } from '../js/utils.js';

function installDialogFixture() {
    const dialog = {
        open: false,
        showModal() { this.open = true; },
        close() { this.open = false; }
    };
    const title = { textContent: '' };
    const message = { textContent: '' };
    const cancel = { style: { display: '' }, onclick: null };
    const confirm = { textContent: '', onclick: null };
    const elements = new Map([
        ['custom-modal', dialog],
        ['custom-modal-title', title],
        ['custom-modal-message', message],
        ['custom-modal-cancel', cancel],
        ['custom-modal-confirm', confirm]
    ]);
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    globalThis.document = { getElementById: id => elements.get(id) || null };
    globalThis.window = {};
    return {
        dialog, title, message, cancel, confirm,
        restore() {
            if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
            else delete globalThis.document;
            if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
            else delete globalThis.window;
        }
    };
}

test('custom alert and confirmation helpers use the dialog declared by index.html', async () => {
    const fixture = installDialogFixture();
    try {
        const alertPromise = showAlert('Tải đã hủy', 'Đã hủy');
        assert.equal(fixture.dialog.open, true);
        assert.equal(fixture.title.textContent, 'Đã hủy');
        assert.equal(fixture.message.textContent, 'Tải đã hủy');
        assert.equal(fixture.cancel.style.display, 'none');
        assert.equal(fixture.confirm.textContent, 'Đóng');
        fixture.confirm.onclick();
        await alertPromise;
        assert.equal(fixture.dialog.open, false);

        const confirmPromise = showConfirm('Xóa dữ liệu?', 'Xác nhận');
        assert.equal(fixture.dialog.open, true);
        assert.equal(fixture.title.textContent, 'Xác nhận');
        assert.equal(fixture.message.textContent, 'Xóa dữ liệu?');
        assert.equal(fixture.cancel.style.display, 'block');
        assert.equal(fixture.confirm.textContent, 'Đồng ý');
        fixture.cancel.onclick();
        assert.equal(await confirmPromise, false);
        assert.equal(fixture.dialog.open, false);

        const acceptedPromise = showConfirm('Tiếp tục?', 'Xác nhận');
        fixture.confirm.onclick();
        assert.equal(await acceptedPromise, true);
        assert.equal(fixture.dialog.open, false);
    } finally {
        fixture.restore();
    }
});
