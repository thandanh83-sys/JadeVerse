/**
 * ==========================================================
 * VĂN ĐẠO AI - LITERATURE CAPABILITY (js/ai/capabilities/literature.js)
 * Vị trí: js/ai/capabilities/literature.js
 * Version: 0.0.0 (Context-Aware Summaries, Mood/Dialect Recommendations & Genre Linking)
 * ==========================================================
 */

import { APP_DATA } from '../../config.js';
import { VDSearchEngine } from '../../search.js';
import { DataHub } from '../../network/data-hub.js';
import { formatWorkAttribution, isRecommendationWork, isVerifiedSingleAuthorAttribution } from '../work-policy.js';

const getDataHub = context => context?.mocServices?.dataHub || DataHub;
const getSignal = context => context?.signal || context?.requestContext?.signal;
const getSearchEngine = context => context?.mocServices?.search || VDSearchEngine;
import { resolveAndFetch } from '../core.js';
import { escapeHTML, normalizeRouteText } from '../../utils.js';
import {
    adaptCapabilityQuery,
    cleanPlainText,
    extractMatchedTargets,
    formatVietnameseList,
    normalizeFieldArray,
    safeRecordTitle
} from './semantics.js';

function authorshipLabel(work) {
    if (work?.recordType === 'collection') {
        return 'Tác giả chưa xác định.';
    }

    const attribution = formatWorkAttribution(work);
    if (isVerifiedSingleAuthorAttribution(work)) {
        return `Tác giả ${attribution}.`;
    }

    const hasExplicitStatus = Object.prototype.hasOwnProperty.call(work || {}, 'authorshipStatus')
        || work?.authorshipStatusPresent === true;
    const hasAuthorLink = typeof work?.authorId === 'string' && work.authorId.trim();
    if (!hasExplicitStatus && !hasAuthorLink && attribution && attribution !== 'Khuyết danh') {
        return `Tên tác giả ghi trong hồ sơ: ${attribution} (chưa có trạng thái xác minh tác quyền tường minh).`;
    }

    return `${attribution}.`;
}

function verificationCaveat(record) {
    if (record?.verificationStatus === 'needs-source') {
        return record.verificationNote || 'Thông tin này chưa có nguồn kiểm chứng đầy đủ.';
    }
    if (record?.verificationStatus === 'source-listed-unreviewed') {
        return record.verificationNote || 'Nguồn đã được liệt kê nhưng chưa được rà soát.';
    }
    return '';
}

function cleanGenreQuery(text) {
    return normalizeRouteText(text)
        .replace(/\b(the loai|the tho|dinh nghia|khai niem|dac diem|cua|la gi|nhu the nao|ra sao|co gi dac biet|co nhung gi)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export const LiteratureCapability = {
    /**
     * Một điểm xử lý duy nhất cho lời bình ngắn; mode chỉ thay đổi mục tiêu diễn đạt.
     * @param {Object} work - Bản ghi tác phẩm từ DataHub
     * @param {{mode?: 'praise'|'open-depth'}} options
     */
    quickComment(work, { mode = 'praise' } = {}) {
        if (!['praise', 'open-depth'].includes(mode)) {
            throw new RangeError('mode must be praise or open-depth');
        }
        const openDepth = mode === 'open-depth';
        if (!work || typeof work !== 'object') {
            return openDepth
                ? 'Có một chiều sâu có thể tiếp tục khám phá khi có thêm dữ liệu về tác phẩm.'
                : 'Chưa có đủ thông tin về tác phẩm để nêu một nét đẹp cụ thể.';
        }
        const mood = Array.isArray(work.cam_xuc) ? work.cam_xuc.find(value => typeof value === 'string' && value.trim()) : null;
        if (mood) {
            const safeMood = escapeHTML(mood);
            return openDepth
                ? `Cảm xúc <b>${safeMood}</b> đã xuất hiện; còn sắc thái nào trong văn bản giúp làm rõ cảm xúc ấy?`
                : `Tác phẩm gợi lên cảm xúc <b>${safeMood}</b>; đây là một điểm đáng chú ý khi đọc.`;
        }
        const genre = Array.isArray(work.the_loai) ? work.the_loai.find(value => typeof value === 'string' && value.trim()) : null;
        if (genre) {
            const safeGenre = escapeHTML(genre);
            return openDepth
                ? `Tác phẩm thuộc thể loại <b>${safeGenre}</b>; chi tiết nào trong văn bản thể hiện rõ đặc trưng ấy?`
                : `Tác phẩm được xếp vào thể loại <b>${safeGenre}</b>; có thể bắt đầu cảm nhận từ đặc trưng thể loại này.`;
        }
        return openDepth
            ? 'Có thể đọc chậm lại và tìm một chi tiết cụ thể mở ra hướng suy ngẫm khác.'
            : 'Chưa có metadata đủ cụ thể để nhận xét riêng về vẻ đẹp của tác phẩm.';
    },
    /**
     * Lấy thông tin cơ bản và chi tiết của một tác phẩm.
     * Hỗ trợ ID, tên tác phẩm hoặc câu hỏi tiếng Việt chứa tên tác phẩm / ngữ cảnh hội thoại.
     */
    async getWorkInfo(input, context = {}) {
        if (typeof input !== 'string' || !input.trim()) return { ok: false };

        let resolved = await resolveAndFetch(input, { dataHub: getDataHub(context), signal: getSignal(context) });
        if (resolved && resolved.group === 'tinh-hoa') {
            return { ok: true, record: resolved.record, detail: resolved.detail };
        }

        const target = getDataHub(context).resolveIdFromQuery(input);
        if (target && target.group === 'tinh-hoa') {
            resolved = await resolveAndFetch(target.id, { dataHub: getDataHub(context), signal: getSignal(context) });
            if (resolved) {
                return { ok: true, record: resolved.record, detail: resolved.detail };
            }
        }

        // Trích xuất tên tác phẩm nằm trong câu hỏi tiếng Việt tự nhiên / thiếu dấu / teencode
        const adapted = adaptCapabilityQuery(input, context);
        const matches = extractMatchedTargets(adapted.adaptedText || input, q => getDataHub(context).resolveIdFromQuery(q));
        const workMatch = matches.find(m => m.group === 'tinh-hoa');
        if (workMatch) {
            resolved = await resolveAndFetch(workMatch.id, { dataHub: getDataHub(context), signal: getSignal(context) });
            if (resolved && resolved.group === 'tinh-hoa') {
                return { ok: true, record: resolved.record, detail: resolved.detail };
            }
        }

        // Không tự nhận kết quả tìm kiếm gần đúng làm tác phẩm đích.
        // Chỉ dùng tên/alias đã resolve rõ ràng hoặc thực thể hội thoại hợp lệ.

        if (context?.activeEntity?.id) {
            const activeResolved = await resolveAndFetch(context.activeEntity.id, { dataHub: getDataHub(context), signal: getSignal(context) });
            if (activeResolved && activeResolved.group === 'tinh-hoa') {
                return { ok: true, record: activeResolved.record, detail: activeResolved.detail };
            }
        }

        return { ok: false };
    },

    /**
     * Tìm tác giả của một tác phẩm.
     */
    async findAuthor(input, context = {}) {
        const workInfo = await this.getWorkInfo(input, context);

        if (workInfo.ok) {
            const work = workInfo.record;
            return {
                answer: authorshipLabel(work),
                detail: `Bản ghi: "${work.title}"`,
                source: 'local-data',
                meta: [work]
            };
        }
        return { answer: `Không tìm thấy tác phẩm "${input}".`, source: 'local-data', meta: [] };
    },

    /**
     * Tóm tắt tác phẩm (nhận biết trọng tâm nhan đề / chủ đề / đoạn cuối khi hỏi tiếp).
     */
    async summarize(input, context = {}) {
        const workInfo = await this.getWorkInfo(input, context);

        if (workInfo.ok) {
            const work = workInfo.record;
            const adapted = adaptCapabilityQuery(input, context);
            const genres = normalizeFieldArray(work.the_loai);
            const moods = normalizeFieldArray(work.cam_xuc);

            let summaryText = cleanPlainText(work.desc || work.description || '') || 'Tác phẩm này chưa có tóm tắt.';

            if (workInfo.detail && typeof workInfo.detail.content === 'string') {
                const detailContent = String(workInfo.detail.content);
                const plainText = cleanPlainText(detailContent);
                const isStructuredStudyContent = /<h[1-6]\b[^>]*>\s*(?:I|II|III|IV)\s*\./i.test(detailContent);
                if (plainText.length > 50 && !isStructuredStudyContent) {
                    if (adapted.focus === 'ending' && plainText.length > 260) {
                        summaryText = `Phần cuối văn bản khép lại với đoạn: "${plainText.slice(Math.max(0, plainText.length - 260)).trim()}"`;
                    } else if (!work.desc && !work.description) {
                        summaryText = plainText.substring(0, 300).trimEnd() + (plainText.length > 300 ? '...' : '');
                    } else {
                        summaryText = `${cleanPlainText(work.desc || work.description)} — Trích đoạn mở đầu: "${plainText.substring(0, 180).trimEnd()}${plainText.length > 180 ? '...' : ''}"`;
                    }
                } else if (isStructuredStudyContent && !work.desc && !work.description) {
                    summaryText = 'Hồ sơ hiện chứa ghi chú học tập có cấu trúc, chưa có phần tóm tắt riêng hoặc văn bản gốc để trích đoạn.';
                }
            }

            if (adapted.focus === 'title') {
                const metaNotes = [];
                if (genres.length) metaNotes.push(`thể loại ${formatVietnameseList(genres)}`);
                if (moods.length) metaNotes.push(`cảm xúc ${formatVietnameseList(moods)}`);
                summaryText = `Nhan đề "${safeRecordTitle(work)}" gắn với mạch nội dung chính của tác phẩm`
                    + `${metaNotes.length ? ` (${metaNotes.join(', ')})` : ''}: ${summaryText}`;
            }

            if (work.authorshipStatus === 'unverified' || work.authorshipStatus === 'disputed') {
                summaryText = `${summaryText} (${authorshipLabel(work)})`;
            }

            return {
                answer: summaryText,
                detail: `Tác phẩm: "${work.title}". ${authorshipLabel(work)}`,
                source: 'local-data',
                meta: [work]
            };
        }
        return { answer: `Không tìm thấy tác phẩm "${input}".`, source: 'local-data', meta: [] };
    },

    /**
     * Tìm kiếm tự do
     */
    async search(query, context = {}) {
        if (typeof query !== 'string' || !query.trim()) {
            return { answer: 'Vui lòng nhập nội dung cần tìm.', source: 'search-engine', meta: [] };
        }

        const adapted = adaptCapabilityQuery(query);
        const searchTerms = adapted.normText || query.trim();
        const results = getSearchEngine(context).search(searchTerms);
        if (results.length > 0) {
            const topResults = results.slice(0, 5).map(r => {
                const idx = APP_DATA.WORKS_DATA.find(w => w.id === r.id) || APP_DATA.AUTHOR_DATA.find(a => a.id === r.id);
                return { id: r.id, _group: r.group, title: idx ? (idx.title || idx.name) : r.id };
            });
            return {
                answer: `Tìm thấy ${results.length} mục liên quan: ${formatVietnameseList(topResults.map(t => `"${t.title}"`))}.`,
                detail: 'Nhấn vào từng thẻ để xem chi tiết.',
                source: 'search-engine',
                meta: topResults
            };
        }
        return { answer: 'Không tìm thấy kết quả phù hợp.', source: 'search-engine', meta: [] };
    },

    /**
     * Gợi ý đọc tác phẩm (hỗ trợ lọc theo thể loại lẫn tâm trạng/cảm xúc tiếng Việt tự nhiên).
     */
    async recommend(genre, context = {}) {
        if (genre !== undefined && genre !== null && typeof genre !== 'string') {
            return { answer: 'Thể loại cần gợi ý phải là văn bản.', source: 'local-data', meta: [] };
        }

        const workRecords = getDataHub(context).getAllWorks();
        let works = Array.isArray(workRecords)
            ? workRecords.filter(work => isRecommendationWork(work) && work.recordType !== 'collection')
            : [];

        const rawFilter = typeof genre === 'string' ? genre.trim() : '';
        const adapted = adaptCapabilityQuery(rawFilter, context);
        const normalizedGenre = normalizeRouteText(rawFilter);

        if (rawFilter && !normalizedGenre) {
            return {
                answer: 'Tên thể loại phải có chữ hoặc số để lọc tác phẩm.',
                source: 'local-data',
                meta: []
            };
        }

        if (normalizedGenre) {
            const byGenre = works.filter(work => {
                const genres = normalizeFieldArray(work.the_loai);
                return genres.some(value => normalizeRouteText(value).includes(normalizedGenre));
            });

            if (byGenre.length > 0) {
                works = byGenre;
            } else {
                // Thử lọc theo cảm xúc nếu người dùng nhập mô tả tâm trạng (buồn, hào hùng, yêu nước...)
                const normText = adapted.normText || normalizedGenre;
                const byMood = works.filter(work => {
                    const moods = normalizeFieldArray(work.cam_xuc);
                    return moods.some(m => {
                        const nm = normalizeRouteText(m);
                        return nm && (normText.includes(nm) || nm.includes(normText));
                    });
                });
                if (byMood.length > 0) works = byMood;
                else works = [];
            }
        }

        for (let i = works.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [works[i], works[j]] = [works[j], works[i]];
        }

        const selected = works.slice(0, 4);
        if (selected.length > 0) {
            return {
                answer: `Gợi ý cho bạn: ${selected.map(w => w.title).join(' · ')}`,
                detail: 'Tuyển chọn từ các bản ghi phù hợp trong kho dữ liệu.',
                source: 'local-data',
                meta: selected
            };
        }
        return { answer: 'Chưa có tác phẩm phù hợp để gợi ý.', source: 'local-data', meta: [] };
    },

    /**
     * Định nghĩa thể loại (Hỗ trợ cả ID, Tên và câu hỏi tự nhiên tiếng Việt).
     */
    async defineGenre(input, context = {}) {
        if (typeof input !== 'string' || !input.trim()) {
            return { answer: 'Vui lòng nhập tên hoặc ID thể loại cần tra cứu.', source: 'local-data', meta: [] };
        }

        // Trường hợp hỏi thể loại của một tác phẩm: lấy thể loại từ chính hồ sơ tác phẩm,
        // không cố tra toàn bộ câu hỏi như thể đó là tên một mục từ điển.
        const workInfo = await this.getWorkInfo(input, context);
        if (workInfo.ok && workInfo.record) {
            const work = workInfo.record;
            const workGenres = normalizeFieldArray(work.the_loai);
            if (workGenres.length) {
                const dictionary = Array.isArray(APP_DATA.THE_LOAI_DATA) ? APP_DATA.THE_LOAI_DATA : [];
                const linkedGenres = workGenres.map(name => dictionary.find(item =>
                    normalizeRouteText(item?.name || '') === normalizeRouteText(name)
                )).filter(Boolean);
                return {
                    answer: `Tác phẩm "${safeRecordTitle(work)}" thuộc thể loại: ${formatVietnameseList(workGenres)}.`,
                    detail: `Thể loại được lấy từ hồ sơ tác phẩm "${safeRecordTitle(work)}".`,
                    source: 'local-data',
                    meta: [work, ...linkedGenres]
                };
            }
            return {
                answer: `Hồ sơ tác phẩm "${safeRecordTitle(work)}" chưa ghi nhận thể loại.`,
                detail: 'Không tự suy đoán thể loại khi dữ liệu nguồn chưa có.',
                source: 'local-data',
                meta: [work]
            };
        }

        const adapted = adaptCapabilityQuery(input, context);
        const rawNorm = normalizeRouteText(adapted.adaptedText || input);
        const query = cleanGenreQuery(adapted.adaptedText || input) || rawNorm;
        if (!query) {
            return { answer: 'Vui lòng nhập tên thể loại gồm chữ hoặc số.', source: 'local-data', meta: [] };
        }

        const resolved = await resolveAndFetch(input.trim(), { dataHub: getDataHub(context), signal: getSignal(context) });
        if (resolved && resolved.group === 'the-loai') {
            const caveat = verificationCaveat(resolved.record);
            return {
                answer: [resolved.record.description || 'Thể loại này chưa có mô tả chi tiết.', caveat].filter(Boolean).join(' '),
                detail: `Thể loại: ${resolved.record.name}${caveat ? ' · Chưa được xác minh đầy đủ' : ''}`,
                source: 'local-data',
                meta: [resolved.record]
            };
        }

        const genres = Array.isArray(APP_DATA.THE_LOAI_DATA) ? APP_DATA.THE_LOAI_DATA : [];
        const genre = genres.find(g => {
            if (typeof g?.name !== 'string') return false;
            const gNorm = normalizeRouteText(g.name);
            return gNorm === query || gNorm.includes(query) || rawNorm.includes(gNorm);
        });

        if (genre) {
            const caveat = verificationCaveat(genre);
            const sampleWorks = getDataHub(context).getWorksByGenre(genre.name).slice(0, 3);
            const exampleSentence = sampleWorks.length > 0
                ? ` Một số tác phẩm tiêu biểu thuộc thể loại này trong kho: ${formatVietnameseList(sampleWorks.map(w => `"${w.title}"`))}.`
                : '';
            return {
                answer: [genre.description || 'Thể loại này chưa có mô tả chi tiết.', exampleSentence, caveat].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(),
                detail: `Thể loại: ${genre.name}${caveat ? ' · Chưa được xác minh đầy đủ' : ''}`,
                source: 'local-data',
                meta: [genre, ...sampleWorks]
            };
        }
        return { answer: 'Thể loại không có trong từ điển.', source: 'local-data', meta: [] };
    }
};

LiteratureCapability.capabilityInfo = {
    key: 'literature',
    name: 'Văn Học AI',
    description: 'Chuyên trách Tác phẩm, Tác giả, Tóm tắt và Thể loại.',

    capabilities: {
        'summarize-work': 'summarize',
        'find-author-of': 'findAuthor',
        'recommend': 'recommend',
        'get-work-info': 'getWorkInfo',
        'define-genre': 'defineGenre',
        'search': 'search',
        'quick-literary-comment': 'quickComment'
    },

    canRead: ['work', 'author', 'genre'],
    canDelegate: ['poetics', 'knowledge', 'history', 'character'],

    intentPatterns: {
        'summarize-work': ['tom tat', 'noi dung chinh', 'ke lai', 'trinh bay'],
        'find-author-of': ['ai viet', 'tac gia', 'ai la tac gia', 'tac gia cua', 'ai sang tac', 'do ai sang tac', 'nguoi sang tac', 'ai la nguoi sang tac', 'nguoi viet', 'cua ai'],
        'recommend': ['goi y', 'de xuat', 'nen doc', 'muon doc', 'tim truyen', 'tim tho'],
        'define-genre': ['the loai', 'the tho', 'dinh nghia the loai']
    },

    specialDetector: (text) => {
        if (!text || typeof text !== 'string') return null;

        const words = new Set(text.split(' '));
        const hasAny = (arr) => arr.some(w => words.has(w));

        const poeticsKeywords = [
            'bieu', 'tuong', 'hinh', 'anh', 'y', 'nghia',
            'dien', 'tich', 'co', 'nguon', 'goc',
            'dinh', 'nghia', 'khai', 'niem', 'thuat', 'ngu'
        ];
        if (hasAny(poeticsKeywords)) {
            return null;
        }

        if (hasAny(['the', 'loai', 'the', 'tho'])) {
            return 'define-genre';
        }

        return null;
    }
};
