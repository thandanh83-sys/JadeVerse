/**
 * ==========================================================
 * MỘC AI - COMPARISON CAPABILITY (js/ai/capabilities/comparison.js)
 * Vị trí: js/ai/capabilities/comparison.js
 * Version: 0.0.0 (Relational Synthesis & Natural Vietnamese Phrasing)
 * ==========================================================
 */

import { DataHub } from '../../network/data-hub.js';
import { APP_DATA } from '../../config.js';
import { formatWorkAttribution, isRecommendationWork, isVerifiedSingleAuthorAttribution } from '../work-policy.js';

const getDataHub = context => context?.mocServices?.dataHub || DataHub;
const getSignal = context => context?.signal || context?.requestContext?.signal;
import { resolveAndFetch } from '../core.js';
import { escapeHTML, normalizeRouteText } from '../../utils.js';
import {
    adaptCapabilityQuery,
    extractMatchedTargets,
    formatVietnameseList,
    normalizeFieldArray,
    safeAuthorName,
    safeRecordTitle,
    splitAuthorNames
} from './semantics.js';

const INVALID_INPUT_ANSWER = 'Vui lòng nhập rõ 2 đối tượng cách nhau bằng chữ "và" hoặc "với". (VD: So sánh Nguyễn Du và Nam Cao)';

function displayValue(value) {
    if (Array.isArray(value)) {
        const values = value
            .filter(item => item !== null && item !== undefined && String(item).trim())
            .map(item => escapeHTML(item));
        return values.length ? values.join(', ') : 'Chưa rõ';
    }

    if (typeof value === 'string' && value.trim()) return escapeHTML(value.trim());
    return 'Chưa rõ';
}

function addFrequency(map, value) {
    if (typeof value !== 'string' || !value.trim()) return;

    const label = value.trim();
    const key = normalizeRouteText(label);
    if (!key) return;

    const current = map.get(key);
    if (current) current.count += 1;
    else map.set(key, { label, count: 1 });
}

function getMostFrequent(map) {
    return Array.from(map.values())
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'vi'))[0] || null;
}

function addUniqueFrequencies(map, values) {
    const seen = new Set();
    for (const value of values) {
        if (typeof value !== 'string' || !value.trim()) continue;
        const key = normalizeRouteText(value);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        addFrequency(map, value);
    }
}

function describeSharedValue(entry, total, description) {
    if (!entry || entry.count < 2) return '';

    const scope = entry.count === total
        ? 'Tất cả tác phẩm cùng'
        : `${entry.count}/${total} tác phẩm cùng`;

    return `${scope} ${description} <b>${escapeHTML(entry.label)}</b>. `;
}

function intersectNormalized(arrA, arrB) {
    const mapB = new Map();
    arrB.forEach(item => {
        const norm = normalizeRouteText(item);
        if (norm) mapB.set(norm, item);
    });
    const shared = [];
    const seen = new Set();
    arrA.forEach(item => {
        const norm = normalizeRouteText(item);
        if (norm && mapB.has(norm) && !seen.has(norm)) {
            seen.add(norm);
            shared.push(item);
        }
    });
    return shared;
}

function cleanComparisonFragment(text) {
    return String(text || '')
        .replace(/\b(so sánh|so sanh|compare|giữa|giua|sự khác nhau|su khac nhau|khác nhau|khac nhau|khác gì|khac gi|giống nhau|giong nhau|giống gì|giong gi|đối chiếu|doi chieu|đặt cạnh|dat canh|điểm chung|diem chung|về|ve|có|co|gì|gi|là|la|như thế nào|nhu the nao|ra sao|ở đâu|o dau|trong|tác phẩm|tac pham|tác giả|tac gia)\b/gi, ' ')
        .replace(/[?!.]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export const ComparisonCapability = {
    async analyze(input, context = {}) {
        return this.compare(input, context);
    },

    async compare(input, context = {}) {
        if (typeof input !== 'string' || !input.trim()) {
            return { answer: INVALID_INPUT_ANSWER, source: 'comparison', meta: [] };
        }

        const adapted = adaptCapabilityQuery(input, context);
        const pair = this._extractTargets(input, adapted, context);

        if (!pair) {
            return {
                answer: INVALID_INPUT_ANSWER,
                source: 'comparison',
                meta: []
            };
        }

        if (pair.missing) {
            return {
                answer: `Không tìm thấy dữ liệu cho "${escapeHTML(pair.missing)}" trong hệ thống để thực hiện so sánh.`,
                source: 'comparison',
                meta: []
            };
        }

        const fetchOptions = { dataHub: getDataHub(context), signal: getSignal(context) };
        const [data1, data2] = await Promise.all([
            resolveAndFetch(pair.target1.id, fetchOptions),
            resolveAndFetch(pair.target2.id, fetchOptions)
        ]);

        if (!data1 || !data2) {
            return { answer: 'Lỗi khi tải dữ liệu để so sánh.', source: 'comparison', meta: [] };
        }

        return this._buildComparison(data1, data2, pair.name1, pair.name2, context);
    },

    _extractTargets(input, adapted, context = {}) {
        // 1. Tách trực tiếp theo từ nối tự nhiên (và / với / vs / cùng / khác gì / giống / dấu phẩy)
        const hub = getDataHub(context);
        const normalizedInput = normalizeRouteText(input);
        const knownWorks = typeof hub?.getAllWorks === 'function' ? hub.getAllWorks() : [];
        const matchedWorks = knownWorks.filter(work => {
            const title = typeof work?.title === 'string' ? normalizeRouteText(work.title) : '';
            return title.length >= 5 && normalizedInput.includes(title);
        });
        const explicitComparison = /(?:so sanh|doi chieu|khac gi|giong gi|giong nhau|khac nhau|vs|versus)/.test(normalizedInput);
        if (matchedWorks.length >= 2 && explicitComparison) {
            const first = matchedWorks[0];
            const second = matchedWorks.find(work => work.id !== first.id);
            if (second) {
                return {
                    target1: { id: first.id, group: first._group || 'tinh-hoa' },
                    target2: { id: second.id, group: second._group || 'tinh-hoa' },
                    name1: first.title,
                    name2: second.title
                };
            }
        }

        const preCleaned = input
            .replace(/\b(so sánh|so sanh|compare|giữa|giua|đối chiếu|doi chieu|sự khác nhau|su khac nhau|điểm giống và khác|diem giong va khac)\b/gi, ' ')
            .replace(/[?!]+/g, ' ')
            .trim();

        const connectorPattern = /\s+(?:và|với|va|voi|vs|versus|cùng|cung|so với|so voi|khác gì|khac gi|giống gì|giong gi)\s+|\s*,\s*/i;
        const rawSegments = preCleaned
            .split(connectorPattern)
            .map(cleanComparisonFragment)
            .filter(Boolean);

        if (rawSegments.length === 2) {
            const target1 = getDataHub(context).resolveIdFromQuery(rawSegments[0]);
            const target2 = getDataHub(context).resolveIdFromQuery(rawSegments[1]);
            if (target1 && target2 && target1.id !== target2.id) {
                return { target1, target2, name1: rawSegments[0], name2: rawSegments[1] };
            }
            if (target1 && !target2) return { missing: rawSegments[1] };
            if (!target1 && target2) return { missing: rawSegments[0] };
            if (!target1 && !target2) return { missing: rawSegments[0] };
        }

        // 2. Quét thực thể theo n-gram trong toàn câu (xử lý câu dài hoặc có câu hỏi ở cuối)
        const extracted = extractMatchedTargets(adapted.adaptedText || input, q => getDataHub(context).resolveIdFromQuery(q));
        if (extracted.length >= 2) {
            return {
                target1: extracted[0],
                target2: extracted[1],
                name1: extracted[0].matchedPhrase,
                name2: extracted[1].matchedPhrase
            };
        }

        // 3. Ngữ cảnh hội thoại: chỉ nêu 1 đối tượng ("So sánh với Lão Hạc") + đối tượng đang bàn
        if (extracted.length === 1 && context?.activeEntity?.id && context.activeEntity.id !== extracted[0].id) {
            const activeMeta = getDataHub(context).getMetadata(context.activeEntity.id);
            if (activeMeta) {
                return {
                    target1: { id: activeMeta.id, group: activeMeta.group },
                    target2: extracted[0],
                    name1: context.activeEntity.name || safeRecordTitle(activeMeta.data),
                    name2: extracted[0].matchedPhrase
                };
            }
        }

        return null;
    },

    _buildComparison(data1, data2, name1, name2, context = {}) {
        const r1 = data1?.record;
        const r2 = data2?.record;
        const g1 = data1?.group;
        const g2 = data2?.group;

        if (!r1 || !r2 || typeof r1 !== 'object' || typeof r2 !== 'object') {
            return {
                answer: 'Không đủ dữ liệu hợp lệ để thực hiện so sánh.',
                detail: 'Cần có hai bản ghi đã được truy xuất từ danh mục.',
                source: 'comparison',
                meta: []
            };
        }

        const isAuthor1 = g1 === 'ky-tai';
        const isAuthor2 = g2 === 'ky-tai';
        const isWork1 = g1 === 'tinh-hoa';
        const isWork2 = g2 === 'tinh-hoa';
        const isAuthorPair = isAuthor1 && isAuthor2;
        const isWorkPair = isWork1 && isWork2;
        const isAuthorWorkPair = (isAuthor1 && isWork2) || (isWork1 && isAuthor2);

        if (!isAuthorPair && !isWorkPair && !isAuthorWorkPair) {
            return {
                answer: 'Hiện chỉ hỗ trợ so sánh hai tác giả, hai tác phẩm hoặc kiểm tra quan hệ giữa một tác giả và một tác phẩm.',
                detail: `Hai nhóm dữ liệu nhận được: ${escapeHTML(g1 || 'không rõ')} và ${escapeHTML(g2 || 'không rõ')}.`,
                source: 'comparison',
                meta: [r1, r2]
            };
        }

        const firstName = escapeHTML(safeRecordTitle(r1, name1) || 'Đối tượng thứ nhất');
        const secondName = escapeHTML(safeRecordTitle(r2, name2) || 'Đối tượng thứ hai');
        let answer = `Bản so sánh giữa "${firstName}" và "${secondName}":\n\n`;
        let detail = '';

        if (isAuthorPair) {
            const aName1 = safeAuthorName(r1, name1);
            const aName2 = safeAuthorName(r2, name2);
            answer += `• **Thời đại:** ${displayValue(r1.era)} | ${displayValue(r2.era)}\n`;
            answer += `• **Quốc tịch:** ${displayValue(r1.nationality)} | ${displayValue(r2.nationality)}\n`;
            answer += `• **Phong cách:** ${displayValue(r1.style)} | ${displayValue(r2.style)}\n`;

            const synthesis = this._synthesizeAuthorComparison(r1, r2, aName1, aName2, context);
            if (synthesis) answer += `\n• **Tổng hợp đối chiếu:** ${synthesis}\n`;
            detail = 'Thông tin và liên kết quan hệ được đối chiếu từ hai hồ sơ tác giả cùng các tác phẩm đã xác minh trong danh mục.';
        } else if (isWorkPair) {
            const authorLabel = work => formatWorkAttribution(work);

            answer += `• **Tác giả:** ${authorLabel(r1)} | ${authorLabel(r2)}\n`;
            answer += `• **Cảm xúc:** ${displayValue(r1.cam_xuc)} | ${displayValue(r2.cam_xuc)}\n`;
            answer += `• **Thể loại:** ${displayValue(r1.the_loai)} | ${displayValue(r2.the_loai)}\n`;
            if (r1.era || r2.era) {
                answer += `• **Thời kỳ:** ${displayValue(r1.era)} | ${displayValue(r2.era)}\n`;
            }

            const synthesis = this._synthesizeWorkComparison(r1, r2, context);
            if (synthesis) answer += `\n• **Tổng hợp đối chiếu:** ${synthesis}\n`;
            detail = 'Thông tin được đối chiếu từ hai bản ghi tác phẩm; quy thuộc chưa xác minh hoặc còn tranh luận được giữ nguyên trạng thái.';
        } else {
            const authorRecord = isAuthor1 ? r1 : r2;
            const workRecord = isWork1 ? r1 : r2;
            const authorFallback = isAuthor1 ? name1 : name2;
            const authorName = safeAuthorName(authorRecord, authorFallback);
            const workName = String(workRecord.title || (isWork1 ? name1 : name2) || 'tác phẩm');
            const authorCandidates = splitAuthorNames(workRecord.author);
            const isMatch = authorCandidates.includes(normalizeRouteText(authorName));
            const attributionStatus = workRecord.authorshipStatus;
            const attributionNote = typeof workRecord.attributionNote === 'string'
                ? workRecord.attributionNote.trim()
                : '';

            let relationText;
            if (attributionStatus === 'unverified') {
                relationText = `Chưa thể xác nhận "${escapeHTML(authorName)}" là tác giả của "${escapeHTML(workName)}" vì quy thuộc của bản ghi chưa được xác minh.`;
                detail = attributionNote || 'Quy thuộc tác giả chưa được xác minh.';
            } else if (attributionStatus === 'disputed') {
                relationText = isMatch
                    ? `Bản ghi hiện gắn "${escapeHTML(authorName)}" với tác phẩm "${escapeHTML(workName)}" theo truyền thống quy thuộc, nhưng tác quyền còn tranh luận; không thể xem đây là kết luận chắc chắn.`
                    : `Tác quyền của "${escapeHTML(workName)}" còn tranh luận và dữ liệu hiện có không xác nhận mối liên hệ trực tiếp với "${escapeHTML(authorName)}".`;
                detail = attributionNote || 'Tác quyền của bản ghi còn có ý kiến khác nhau; cần giữ nguyên trạng thái tranh luận.';
            } else if (!isVerifiedSingleAuthorAttribution(workRecord)) {
                const attributionLabel = formatWorkAttribution(workRecord);
                relationText = `Chưa thể xác nhận "${escapeHTML(authorName)}" là tác giả của "${escapeHTML(workName)}". ${escapeHTML(attributionLabel)}.`;
                detail = attributionNote || attributionLabel;
            } else {
                relationText = isMatch
                    ? `Có, "${escapeHTML(authorName)}" được ghi nhận là tác giả của tác phẩm "${escapeHTML(workName)}".`
                    : `Chưa tìm thấy liên kết tác giả trực tiếp giữa "${escapeHTML(authorName)}" và "${escapeHTML(workName)}" trong dữ liệu hiện có.`;
                detail = 'Kết luận dựa trên trường tác giả đã xác minh của bản ghi tác phẩm; không suy diễn từ tên gần giống.';
            }

            answer += `• **Mối quan hệ:** ${relationText}\n`;
        }

        return {
            answer: answer.trim(),
            detail,
            source: 'comparison',
            meta: [r1, r2]
        };
    },

    _synthesizeAuthorComparison(r1, r2, name1, name2, context = {}) {
        const points = [];
        const era1 = typeof r1.era === 'string' ? r1.era.trim() : '';
        const era2 = typeof r2.era === 'string' ? r2.era.trim() : '';
        if (era1 && era2) {
            if (normalizeRouteText(era1) === normalizeRouteText(era2)) {
                points.push(`Cả ${escapeHTML(name1)} và ${escapeHTML(name2)} cùng gắn với bối cảnh ${escapeHTML(era1)}.`);
            } else {
                points.push(`Hai tác giả đại diện cho hai chặng lịch sử khác nhau (${escapeHTML(era1)} so với ${escapeHTML(era2)}).`);
            }
        }

        const styles1 = normalizeFieldArray(r1.style);
        const styles2 = normalizeFieldArray(r2.style);
        const sharedStyles = intersectNormalized(styles1, styles2);
        if (sharedStyles.length > 0) {
            points.push(`Điểm gặp gỡ nằm ở khuynh hướng ${escapeHTML(formatVietnameseList(sharedStyles))}.`);
        } else if (styles1.length && styles2.length) {
            points.push(`Về bút pháp, ${escapeHTML(name1)} thiên về ${escapeHTML(formatVietnameseList(styles1))}, còn ${escapeHTML(name2)} nổi bật ở ${escapeHTML(formatVietnameseList(styles2))}.`);
        }

        const works1 = r1.id ? getDataHub(context).getWorksByAuthor(r1.id) : [];
        const works2 = r2.id ? getDataHub(context).getWorksByAuthor(r2.id) : [];
        if (works1.length || works2.length) {
            const genres1 = works1.flatMap(w => normalizeFieldArray(w.the_loai));
            const genres2 = works2.flatMap(w => normalizeFieldArray(w.the_loai));
            const sharedGenres = intersectNormalized(genres1, genres2);
            if (sharedGenres.length > 0) {
                points.push(`Xét các sáng tác đã lập chỉ mục, cả hai cùng chạm tới thể loại ${escapeHTML(formatVietnameseList(sharedGenres))}.`);
            }
        }

        return points.join(' ');
    },

    _synthesizeWorkComparison(r1, r2, context = {}) {
        const points = [];
        const t1 = escapeHTML(safeRecordTitle(r1, 'Tác phẩm 1'));
        const t2 = escapeHTML(safeRecordTitle(r2, 'Tác phẩm 2'));

        const verifiedAuthors = isVerifiedSingleAuthorAttribution(r1)
            && isVerifiedSingleAuthorAttribution(r2);
        if (verifiedAuthors && r1.author && r2.author && normalizeRouteText(r1.author) === normalizeRouteText(r2.author)) {
            points.push(`Hai tác phẩm đều thuộc sáng tác của ${escapeHTML(r1.author)}, thuận lợi để soi chiếu bước chuyển đề tài trong cùng một ngòi bút.`);
        }

        const genres1 = normalizeFieldArray(r1.the_loai);
        const genres2 = normalizeFieldArray(r2.the_loai);
        const sharedGenres = intersectNormalized(genres1, genres2);
        if (sharedGenres.length > 0) {
            points.push(`Điểm gặp nhau về hình thức là cùng thuộc thể loại ${escapeHTML(formatVietnameseList(sharedGenres))}.`);
        } else if (genres1.length && genres2.length) {
            points.push(`Khác biệt về hình thức thể hiện: "${t1}" thuộc ${escapeHTML(formatVietnameseList(genres1))}, trong khi "${t2}" mang dáng dấp ${escapeHTML(formatVietnameseList(genres2))}.`);
        }

        const moods1 = normalizeFieldArray(r1.cam_xuc);
        const moods2 = normalizeFieldArray(r2.cam_xuc);
        const sharedMoods = intersectNormalized(moods1, moods2);
        if (sharedMoods.length > 0) {
            points.push(`Cả hai đều có mạch cảm xúc ${escapeHTML(formatVietnameseList(sharedMoods))}.`);
        } else if (moods1.length && moods2.length) {
            points.push(`Âm hưởng cảm xúc nghiêng về những sắc thái riêng (${escapeHTML(formatVietnameseList(moods1))} đối chiếu với ${escapeHTML(formatVietnameseList(moods2))}).`);
        }

        return points.join(' ');
    },

    /**
     * Tìm điểm chung giữa danh sách kết quả.
     * Mọi con số và cách diễn đạt đều dựa trên số bản ghi thực tế.
     */
    findCommonThread(results) {
        const seenWorkIds = new Set();
        const validResults = Array.isArray(results)
            ? results.filter(work => {
                if (!isRecommendationWork(work)) return false;
                const id = String(work.id);
                if (seenWorkIds.has(id)) return false;
                seenWorkIds.add(id);
                return true;
            })
            : [];
        if (validResults.length === 0) return '';

        const authorCount = new Map();
        const moodCount = new Map();
        const genreCount = new Map();
        const eraCount = new Map();

        validResults.forEach(work => {
            if (isVerifiedSingleAuthorAttribution(work)) {
                addFrequency(authorCount, work.author);
            }
            addFrequency(eraCount, work.era);

            addUniqueFrequencies(moodCount, normalizeFieldArray(work.cam_xuc));
            const genreCatalog = Array.isArray(APP_DATA.THE_LOAI_DATA) ? APP_DATA.THE_LOAI_DATA : [];
            const genreLabels = (Array.isArray(work.genreIds) ? work.genreIds : [])
                .map(id => genreCatalog.find(item => item?.id === id)?.name)
                .filter(name => typeof name === 'string' && name.trim());
            addUniqueFrequencies(genreCount, genreLabels);
        });

        const total = validResults.length;
        const topMood = getMostFrequent(moodCount);
        const topGenre = getMostFrequent(genreCount);
        const topAuthor = getMostFrequent(authorCount);
        const topEra = getMostFrequent(eraCount);

        let thread = '';
        thread += describeSharedValue(topMood, total, 'mang cảm xúc');
        thread += describeSharedValue(topGenre, total, 'thuộc thể loại');
        thread += describeSharedValue(topEra, total, 'thuộc thời kỳ');
        if (topAuthor && topAuthor.count > 1) {
            const scope = topAuthor.count === total
                ? 'Tất cả tác phẩm đều của cùng tác giả'
                : `${topAuthor.count}/${total} tác phẩm có cùng tác giả`;
            thread += `${scope} <b>${escapeHTML(topAuthor.label)}</b>. `;
        }

        if (!thread) {
            thread = 'Các kết quả hiện chưa có điểm chung nổi bật về tác giả, cảm xúc hoặc thể loại trong những trường dữ liệu đã đối chiếu.';
        }

        return thread.trim();
    }
};

ComparisonCapability.capabilityInfo = {
    key: 'comparison',
    name: 'So Sánh AI',
    description: 'Chuyên trách so sánh 2 tác giả, 2 tác phẩm.',
    capabilities: {
        'compare-entities': 'compare',
        'find-common-thread': 'findCommonThread'
    },
    canRead: ['work', 'author'],
    canDelegate: ['literature', 'knowledge'],
    intentPatterns: {
        'compare-entities': ['so sanh', 'compare', 'khac nhau', 'tuong dong', 'giong']
    }
};
