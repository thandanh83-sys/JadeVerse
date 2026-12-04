/**
 * ==========================================================
 * VĂN ĐẠO AI - ENTITY EXTRACTOR (js/ai/nlp/entity-extractor.js)
 * Vị trí: js/ai/nlp/entity-extractor.js
 * ==========================================================
 * MỤC ĐÍCH:
 * - Tìm các thực thể (Tác giả, Tác phẩm, Thể loại) trong câu.
 * - Sử dụng DataHub để dịch Tên thành ID.
 * ==========================================================
 */

import { DataHub } from '../../network/data-hub.js';
import { normalizeRouteText } from '../../utils.js';

export const EntityExtractor = {
    /**
     * Tìm kiếm thực thể dựa trên văn bản.
     * @param {string} text - Câu đã được chuẩn hóa.
     * @returns {Array} Mảng các thực thể tìm thấy: { id, group, name }
     */
    /**
     * Resolve a stored entity ID to the current indexed metadata.
     * Returns null when the entity has been removed or is not indexed.
     * @param {string} id
     * @returns {{ id: string, group: string, name: string } | null}
     */
    resolveEntity(id) {
        if (typeof id !== 'string' || !id.trim()) return null;
        const meta = DataHub.getMetadata(id.trim());
        if (!meta || !meta.data) return null;

        const rawName = meta.data.title || meta.data.name;
        if (typeof rawName !== 'string' || !rawName.trim()) return null;
        const name = meta.group === 'ky-tai'
            ? rawName.replace(/^Chân Dung Tác Giả:\\s*/i, '').trim()
            : rawName.trim();
        if (!name) return null;

        return { id: meta.id, group: meta.group, name };
    },

    extract(text) {
        const entities = [];
        const words = text.split(/\s+/);
        
        // 1. Thử tìm kiếm các cụm từ dài trước (Tên tác phẩm thường dài)
        // Thuật toán: Duyệt từ trái sang phải, gộp tối đa 5 từ để check.
        for (let i = 0; i < words.length; i++) {
            for (let len = Math.min(5, words.length - i); len >= 1; len--) {
                const phrase = words.slice(i, i + len).join(' ');
                
                // Bỏ qua các từ quá ngắn (trừ khi là tên viết tắt đặc biệt)
                if (phrase.length < 3) continue;

                const target = DataHub.resolveIdFromQuery(phrase);
                if (target) {
                    // Kiểm tra trùng lặp
                    if (!entities.some(e => e.id === target.id)) {
                        const meta = DataHub.getMetadata(target.id);
                        entities.push({
                            id: target.id,
                            group: target.group,
                            name: meta ? meta.data.title : phrase
                        });
                    }
                }
            }
        }
        
        return entities;
    }
};
