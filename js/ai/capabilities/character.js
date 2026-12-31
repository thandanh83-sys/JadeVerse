/**
 * ==========================================================
 * MỘC AI - CHARACTER CAPABILITY (js/ai/capabilities/character.js)
 * Vị trí: js/ai/capabilities/character.js
 * Version: 0.0.0 (Psychological Focus, Safe Prose & Relation Links)
 * ==========================================================
 */

import { APP_DATA } from '../../config.js';
import { DataHub } from '../../network/data-hub.js';
import { formatWorkAttribution, isRecommendationWork } from '../work-policy.js';
import { normalizeRouteText } from '../../utils.js';

const getDataHub = context => context?.mocServices?.dataHub || DataHub;
const CHARACTER_WORK_HINTS = Object.freeze({
    'thuy kieu': ['truyen-kieu'],
    'thuy van': ['truyen-kieu'],
    'kim trong': ['truyen-kieu'],
    'tu hai': ['truyen-kieu'],
    'thi no': ['chi-pheo'],
    'ba kien': ['chi-pheo'],
    'chi dau': ['tat-den'],
    'anh dau': ['tat-den'],
    'xuan toc do': ['so-do'],
    'huan cao': ['chu-nguoi-tu-tu'],
    'vien quan nguc': ['chu-nguoi-tu-tu'],
    'ton ngo khong': ['tay-du-ky'],
    'duong tang': ['tay-du-ky'],
    'gia cat luong': ['tam-quoc-dien-nghia'],
    'gia bao ngoc': ['hong-lau'],
    'vu nhu to': ['vu-nhu-to'],
    'nguyen trang': ['vo-nhat']
});
import {
    adaptCapabilityQuery,
    cleanPlainText,
    formatVietnameseList,
    normalizeFieldArray,
    safeRecordTitle
} from './semantics.js';

export const CharacterCapability = {
    async analyze(input, context = {}) {
        return this.getCharacterInfo(input, context);
    },

    /**
     * Lấy thông tin về một nhân vật văn học.
     * Hỗ trợ câu hỏi tự nhiên, câu hỏi tâm lý/số phận và ngữ cảnh hội thoại.
     *
     * @param {string} input
     * @param {Object} context
     * @returns {Promise<Object>}
     */
    async getCharacterInfo(input, context = {}) {
        if (typeof input !== 'string' || !input.trim()) {
            return {
                answer: 'Bạn muốn tìm hiểu về nhân vật nào?',
                source: 'character',
                meta: []
            };
        }

        const adapted = adaptCapabilityQuery(input, context);
        const cleanName = this._cleanCharacterName(adapted.adaptedText || input);
        const normalizedQuery = normalizeRouteText(cleanName);
        const knownGenres = [
            'lục bát', 'thơ lục bát', 'thơ tự do', 'thơ đường luật', 'truyện thơ nôm', 'thơ mới',
            ...(Array.isArray(APP_DATA.THE_LOAI_DATA) ? APP_DATA.THE_LOAI_DATA : []),
            ...(Array.isArray(APP_DATA.CATEGORY_NAMES) ? APP_DATA.CATEGORY_NAMES : [])
        ].flatMap(item => [item?.name, item?.title, item?.id]).filter(value => typeof value === 'string')
            .map(normalizeRouteText);
        if (normalizedQuery && knownGenres.includes(normalizedQuery)) {
            return this._handleNotFound(cleanName);
        }

        let findings = normalizedQuery ? this._scanWorksForCharacter(normalizedQuery, context) : [];
        let displayCharacter = cleanName;

        // Nếu câu hỏi dài ("sao nhân vật Chí Phèo khổ dữ vậy?"), thử dò theo cụm con trong câu
        if (findings.length === 0) {
            const candidate = this._findCharacterMentionInText(adapted.adaptedText || input, context);
            if (candidate) {
                findings = candidate.findings;
                displayCharacter = candidate.displayName;
            }
        }

        // Bổ sung tìm trong hồ sơ chi tiết của các tác phẩm ứng viên khi tiêu đề/tóm tắt ngắn không ghi tên nhân vật
        if (findings.length === 0 && normalizedQuery) {
            findings = await this._scanWorkDetailsForCharacter(normalizedQuery, context);
        }

        // Fallback theo thực thể hội thoại nếu câu hỏi hỏi tiếp về nhân vật ("sao nhân vật này khổ quá?")
        if (findings.length === 0 && context?.activeEntity?.name) {
            const activeNorm = normalizeRouteText(context.activeEntity.name);
            const activeFindings = this._scanWorksForCharacter(activeNorm, context);
            if (activeFindings.length > 0) {
                findings = activeFindings;
                displayCharacter = context.activeEntity.name;
            }
        }

        if (findings.length === 0) {
            return this._handleNotFound(displayCharacter || input.trim());
        }

        return this._synthesizeCharacterInfo(displayCharacter || findings[0].work.title, findings, adapted.focus);
    },

    async _scanWorkDetailsForCharacter(normalizedQuery, context = {}) {
        const hub = getDataHub(context);
        if (typeof hub?.getMetadata !== 'function' || typeof hub?.getDetail !== 'function') return [];

        const candidateIds = new Set(CHARACTER_WORK_HINTS[normalizedQuery] || []);
        if (typeof hub.search === 'function') {
            try {
                const hits = hub.search(normalizedQuery, { requestContext: context?.requestContext, signal: context?.signal });
                if (Array.isArray(hits)) {
                    for (const hit of hits.slice(0, 3)) {
                        if (hit?.id && hit.type !== 'ky-tai') candidateIds.add(hit.id);
                    }
                }
            } catch {
                // Ignore search lookup errors during character fallback
            }
        }

        const findings = [];
        const needle = ` ${normalizedQuery} `;
        for (const workId of candidateIds) {
            const meta = hub.getMetadata(workId);
            const work = meta?.data;
            if (!isRecommendationWork(work) || work.recordType === 'collection') continue;
            let detail = null;
            try {
                detail = await hub.getDetail(workId, { signal: context?.signal });
            } catch (error) {
                if (context?.signal?.aborted || error?.name === 'AbortError') throw error;
            }
            const rawText = [work.title, work.desc, detail?.content].filter(v => typeof v === 'string' && v.trim()).join(' ');
            const normContent = normalizeRouteText(rawText.replace(/<[^>]*>/g, ' '));
            if (normContent && ` ${normContent} `.includes(needle)) {
                findings.push({ work, context: `Nhân vật được ghi nhận trong hồ sơ tác phẩm "${work.title}".` });
            }
        }
        return findings;
    },

    /**
     * Làm sạch tên nhân vật khỏi từ khóa cảm thán, phân tích, hỏi han.
     */
    _cleanCharacterName(input) {
        return String(input || '')
            .replace(/\b(nhân vật|nhan vat|character|hình tượng|hinh tuong|tâm lý|tam ly|tâm trạng|tam trang|số phận|so phan|cuộc đời|cuoc doi|tính cách|tinh cach|bi kịch|bi kich|ai là|ai la|là ai|la ai|là gì|la gi|cho tôi biết|cho biet|thông tin về|thong tin ve|về|ve|vì sao|vi sao|tại sao|tai sao|sao|khổ dữ vậy|kho du vay|khổ quá|kho qua|cuối truyện|cuoi truyen|ra sao|thế nào|the nao|như thế nào|nhu the nao|thì sao|thi sao|còn|con)\b/gi, ' ')
            .replace(/[?!.,]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    },

    /**
     * Thử dò cụm tên nhân vật (1–4 từ) nằm trong câu hỏi dài.
     */
    _findCharacterMentionInText(normText, context = {}) {
        if (!normText) return null;
        const normalizedInput = normalizeRouteText(normText);
        for (const [normalizedName, workIds] of Object.entries(CHARACTER_WORK_HINTS)) {
            if (!(` ${normalizedInput} `).includes(` ${normalizedName} `)) continue;
            const displayNames = { 'thi no': 'Thị Nở', 'thuy kieu': 'Thúy Kiều', 'thuy van': 'Thúy Vân', 'kim trong': 'Kim Trọng', 'tu hai': 'Từ Hải', 'ba kien': 'Bá Kiến', 'chi dau': 'Chị Dậu', 'anh dau': 'Anh Dậu', 'xuan toc do': 'Xuân Tóc Đỏ', 'huan cao': 'Huấn Cao', 'vien quan nguc': 'Viên quản ngục', 'ton ngo khong': 'Tôn Ngộ Không', 'duong tang': 'Đường Tăng', 'gia cat luong': 'Gia Cát Lượng', 'gia bao ngoc': 'Giả Bảo Ngọc', 'vu nhu to': 'Vũ Như Tô', 'nguyen trang': 'Nguyễn Tràng' };
            const works = typeof getDataHub(context)?.getAllWorks === 'function'
                ? getDataHub(context).getAllWorks() : (APP_DATA.WORKS_DATA || []);
            const findings = works.filter(work => workIds.includes(work?.id)
                || (typeof work?.desc === 'string' && normalizeRouteText(work.desc).includes(normalizedName)))
                .filter(work => isRecommendationWork(work) && work.recordType !== 'collection')
                .map(work => ({ work, context: `Nhân vật được ghi nhận trong hồ sơ tác phẩm "${work.title}".` }));
            if (findings.length) return { displayName: displayNames[normalizedName] || normalizedName, findings };
        }
        const words = normText.split(/\s+/).filter(Boolean);
        for (let len = Math.min(4, words.length); len >= 2; len--) {
            for (let i = 0; i <= words.length - len; i++) {
                const phrase = words.slice(i, i + len).join(' ')
                    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
                const candidateName = this._cleanCharacterName(phrase);
                const normalizedPhrase = normalizeRouteText(candidateName);
                const findings = normalizedPhrase
                    ? this._scanWorksForCharacter(normalizedPhrase, context)
                    : [];
                if (findings.length > 0) {
                    return {
                        displayName: candidateName,
                        findings
                    };
                }
            }
        }
        return null;
    },

    /**
     * Quét toàn bộ kho Tác phẩm để tìm nhân vật.
     */
    _scanWorksForCharacter(normalizedQuery, context = {}) {
        const findings = [];
        if (typeof normalizedQuery !== 'string' || !normalizedQuery.trim()) return findings;

        const hasNamePhrase = value => {
            const normalizedText = normalizeRouteText(value);
            return Boolean(normalizedText && ` ${normalizedText} `.includes(` ${normalizedQuery} `));
        };
        const hub = getDataHub(context);
        const hubWorks = typeof hub?.getAllWorks === 'function' ? hub.getAllWorks() : null;
        const works = Array.isArray(hubWorks)
            ? hubWorks
            : (Array.isArray(APP_DATA.WORKS_DATA) ? APP_DATA.WORKS_DATA : []);
        for (const work of works) {
            if (!isRecommendationWork(work) || work.recordType === 'collection') continue;
            let matched = false;
            let context = '';

            if (hasNamePhrase(work.title)) {
                matched = true;
                context = `Tác phẩm "${work.title}" được lấy tên theo nhân vật chính.`;
            }

            if (!matched && work.desc && hasNamePhrase(work.desc)) {
                matched = true;
                context = `Nhân vật xuất hiện trong tác phẩm "${work.title}".`;
            }

            if (matched) {
                findings.push({ work, context });
            }
        }

        return findings;
    },

    /**
     * Tổng hợp thông tin nhân vật gắn với tác phẩm, bối cảnh và mạch cảm xúc.
     * Lưu ý tuân thủ kỷ luật InsightValidator (không dùng lời khen sáo rỗng không trích dẫn).
     */
    _synthesizeCharacterInfo(characterName, findings, focus = 'general') {
        const mainWork = findings[0].work;
        const otherWorks = findings.slice(1);
        const workTitle = safeRecordTitle(mainWork, 'chưa rõ nhan đề');
        const attribution = mainWork.authorshipStatus === 'disputed'
            ? formatWorkAttribution(mainWork)
            : (mainWork.recordType === 'collection'
                ? 'Bản ghi tuyển tập/nhóm chủ đề; không xác định tác giả riêng'
                : formatWorkAttribution(mainWork));
        const moods = normalizeFieldArray(mainWork.cam_xuc);
        const genres = normalizeFieldArray(mainWork.the_loai);
        const workDesc = cleanPlainText(mainWork.desc || mainWork.description || '', 240);

        let answer = '';
        if (findings.length === 1) {
            answer += `Hình tượng nhân vật "${characterName}" gắn liền với tác phẩm "${workTitle}" (quy thuộc: ${attribution}). `;
        } else {
            answer += `Nhân vật "${characterName}" được ghi nhận trong ${findings.length} bản ghi tác phẩm, tiêu biểu là "${workTitle}" (quy thuộc: ${attribution}). `;
        }

        if (workDesc) {
            answer += `${workDesc} `;
        }

        if (focus === 'psychology' || moods.length > 0) {
            const moodText = moods.length ? `gắn với mạch cảm xúc ${formatVietnameseList(moods)}` : 'phản chiếu thân phận con người trong hoàn cảnh cụ thể';
            const genreText = genres.length ? ` qua thể loại ${formatVietnameseList(genres)}` : '';
            answer += `Nhìn từ chiều sâu tâm lý và số phận, nhân vật hiện lên ${moodText}${genreText}, mở ra sự đồng cảm với thân phận con người trước biến động đời sống.`;
        } else {
            answer += 'Để quan sát rõ hơn diễn biến nội tâm và bút pháp xây dựng nhân vật, Bạn có thể mở đọc trực tiếp tác phẩm hoặc chuyển sang phân tích chuyên sâu.';
        }

        let detail = `Quy thuộc tác giả: ${attribution}. Thời kỳ: ${mainWork.era || 'Không rõ'}.`;
        if (otherWorks.length > 0) {
            detail += ` Ngoài ra, tên nhân vật còn xuất hiện trong: ${otherWorks.map(w => w.work.title).join(', ')}.`;
        }

        return {
            answer: answer.trim(),
            detail,
            source: 'character',
            meta: findings.map(f => f.work)
        };
    },

    _handleNotFound(characterName) {
        return {
            answer: `Chưa có mô tả chi tiết về nhân vật "${characterName}" trong kho dữ liệu hiện tại.`,
            detail: 'Mộc liên tục được cập nhật. Bạn có thể thử tra cứu tên tác phẩm hoặc tác giả liên quan.',
            source: 'character',
            meta: []
        };
    }
};

CharacterCapability.capabilityInfo = {
    key: 'character',
    name: 'Nhân Vật AI',
    description: 'Chuyên trách tra cứu nhân vật văn học.',

    capabilities: {
        'get-character-info': 'getCharacterInfo'
    },

    canRead: ['work', 'author'],
    canDelegate: ['literature', 'knowledge'],

    intentPatterns: {
        'get-character-info': ['nhan vat', 'character', 'nhan vat nao']
    },

    specialDetector: (text, context = {}) => {
        if (!text || typeof text !== 'string') return null;
        if (!/\b(la ai|la gi)\b/.test(text)) return null;

        const match = text.match(/^(.+?)\s+(la ai|la gi)$/);
        if (!match) return null;

        const entityName = match[1]
            .replace(/\b(nhan vat|character|thong tin ve)\b/g, '')
            .trim();

        if (!entityName) return null;

        const normalizedQuery = normalizeRouteText(entityName);
        const findings = CharacterCapability._scanWorksForCharacter(normalizedQuery, context);
        if (findings.length > 0) {
            return 'get-character-info';
        }
        const hintIds = CHARACTER_WORK_HINTS[normalizedQuery] || [];
        const hub = getDataHub(context);
        if (hintIds.length > 0 && typeof hub?.getMetadata === 'function'
            && hintIds.some(workId => Boolean(hub.getMetadata(workId)?.data))) {
            return 'get-character-info';
        }
        return null;
    }
};
