/**
 * ==========================================================
 * VĂN ĐẠO AI - ENTITY EXTRACTOR (js/ai/nlp/entity-extractor.js)
 * Vị trí: js/ai/nlp/entity-extractor.js
 * ==========================================================
 * MỤC ĐÍCH:
 * - Tìm các thực thể (Tác giả, Tác phẩm, Thể loại) trong câu.
 * - Sử dụng DataHub để dịch Tên thành ID.
 * - Chuẩn hóa tên thực thể nhất quán cho cả truy vấn mới và ký ức.
 * ==========================================================
 */

import { DataHub } from '../../network/data-hub.js';

function getMocDataHub(context = {}) {
    return context?.mocServices?.dataHub || DataHub;
}

export const EntityExtractor = {
    /**
     * Resolve a stored entity ID to the current indexed metadata.
     * Returns null when the entity has been removed or is not indexed.
     * @param {string} id
     * @returns {{ id: string, group: string, name: string } | null}
     */
    resolveEntity(id, context = {}) {
        if (typeof id !== 'string' || !id.trim()) return null;
        const meta = getMocDataHub(context).getMetadata(id.trim());
        if (!meta || !meta.data || typeof meta.data !== 'object' || Array.isArray(meta.data)) return null;

        // Prefer a valid title, but fall back to name when title is absent
        // or malformed. A truthy non-string title must not hide a valid name.
        const rawName = [meta.data.title, meta.data.name]
            .find(value => typeof value === 'string' && value.trim());
        if (!rawName) return null;

        const name = meta.group === 'ky-tai'
            ? rawName.replace(/^Chân Dung Tác Giả:\s*/i, '').trim()
            : rawName.trim();
        if (!name || typeof meta.id !== 'string' || !meta.id.trim()
            || typeof meta.group !== 'string' || !meta.group.trim()) return null;

        return { id: meta.id, group: meta.group, name };
    },

    /**
     * Tìm kiếm thực thể dựa trên văn bản.
     * @param {string} text - Câu đã được chuẩn hóa.
     * @returns {Array<{ id: string, group: string, name: string }>}
     */
    extract(text, context = {}) {
        if (typeof text !== 'string' || !text.trim()) return [];

        const entities = [];
        const words = text.trim().split(/\s+/);

        // Thử tìm kiếm các cụm từ dài trước (Tên tác phẩm thường dài).
        // Thuật toán: Duyệt từ trái sang phải, gộp tối đa 5 từ để check.
        for (let i = 0; i < words.length; i++) {
            for (let len = Math.min(5, words.length - i); len >= 1; len--) {
                const phrase = words.slice(i, i + len).join(' ');

                // Bỏ qua các từ quá ngắn (trừ khi là tên viết tắt đặc biệt).
                if (phrase.length < 3) continue;

                const target = getMocDataHub(context).resolveIdFromQuery(phrase);
                if (!target || typeof target.id !== 'string' || !target.id.trim()) continue;

                // Resolve through one canonical path so extracted entities
                // use the same display name as memory-based entity resolution.
                const entity = this.resolveEntity(target.id, context);
                if (!entity || entity.group !== target.group) continue;

                if (!entities.some(existing => existing.id === entity.id)) {
                    entities.push(entity);
                }
            }
        }

        return entities;
    }
};
