/**
 * ==========================================================
 * MỘC AI - KNOWLEDGE CAPABILITY (js/ai/capabilities/knowledge.js)
 * Vị trí: js/ai/capabilities/knowledge.js
 * Version: 0.0.0 (Multi-Hop Relational Reasoning & Natural Synthesis)
 * ==========================================================
 */

import { APP_DATA } from '../../config.js';
import { DataHub } from '../../network/data-hub.js';
import { formatWorkAttribution, isRecommendationWork, isSingleAuthorAttributionEligible, isVerifiedSingleAuthorAttribution } from '../work-policy.js';
import { normalizeRouteText } from '../../utils.js';

const getDataHub = context => context?.mocServices?.dataHub || DataHub;
const getSignal = context => context?.signal || context?.requestContext?.signal;
import {
    adaptCapabilityQuery,
    buildWorkAttributionNote,
    cleanPlainText,
    extractMatchedTargets,
    formatVietnameseList,
    normalizeFieldArray,
    safeAuthorName,
    safeRecordTitle
} from './semantics.js';

function resolveTargetFromInput(input, context = {}, preferredGroups = null) {
    const direct = getDataHub(context).resolveIdFromQuery(input);
    if (direct && (!preferredGroups || preferredGroups.includes(direct.group))) {
        return direct;
    }

    const adapted = adaptCapabilityQuery(input, context);
    if (adapted.normText) {
        const adaptedDirect = getDataHub(context).resolveIdFromQuery(adapted.normText);
        if (adaptedDirect && (!preferredGroups || preferredGroups.includes(adaptedDirect.group))) {
            return adaptedDirect;
        }
    }

    const matches = extractMatchedTargets(input, q => getDataHub(context).resolveIdFromQuery(q));
    if (matches.length > 0) {
        const preferred = preferredGroups
            ? matches.find(m => preferredGroups.includes(m.group))
            : matches[0];
        if (preferred) return preferred;
    }

    if (context?.activeEntity?.id) {
        const activeMeta = getDataHub(context).getMetadata(context.activeEntity.id);
        if (activeMeta && (!preferredGroups || preferredGroups.includes(activeMeta.group))) {
            return { id: activeMeta.id, group: activeMeta.group };
        }
    }

    return direct;
}

export const KnowledgeCapability = {
    /**
     * Tìm tác giả theo quốc tịch lấy trực tiếp từ metadata đã lập chỉ mục.
     */
    async findAuthorsByNationality(nationality, context = {}) {
        if (typeof nationality !== 'string' || !nationality.trim()) {
            return { answer: 'Vui lòng nêu quốc tịch cần tra cứu.', source: 'knowledge', meta: [] };
        }
        const authors = getDataHub(context).getAuthorsByNationality(nationality.trim());
        if (!authors.length) {
            return { answer: `Chưa tìm thấy tác giả có quốc tịch "${nationality}".`, source: 'knowledge', meta: [] };
        }
        const names = authors.map(author => safeAuthorName(author));
        const eras = Array.from(new Set(authors.map(a => a.era).filter(v => typeof v === 'string' && v.trim()))).slice(0, 3);
        const eraNote = eras.length ? ` Họ xuất hiện qua các giai đoạn như ${formatVietnameseList(eras)}.` : '';
        return {
            answer: `Trong kho dữ liệu có ${authors.length} tác giả gắn với quốc tịch "${nationality}": ${formatVietnameseList(names)}.${eraNote}`,
            detail: 'Kết quả được lọc từ trường quốc tịch trong hồ sơ tác giả.',
            source: 'knowledge',
            meta: authors.slice(0, 10)
        };
    },

    /**
     * Tìm tác giả theo phong cách được mô tả trong hồ sơ.
     */
    async findAuthorsByStyle(style, context = {}) {
        if (typeof style !== 'string' || !style.trim()) {
            return { answer: 'Vui lòng nêu phong cách văn học cần tra cứu.', source: 'knowledge', meta: [] };
        }
        const authors = getDataHub(context).getAuthorsByStyle(style.trim());
        if (!authors.length) {
            return { answer: `Chưa tìm thấy hồ sơ tác giả có mô tả phong cách "${style}".`, source: 'knowledge', meta: [] };
        }
        const names = authors.map(author => safeAuthorName(author));
        return {
            answer: `Tìm thấy ${authors.length} tác giả mang dấu ấn phong cách "${style}": ${formatVietnameseList(names)}.`,
            detail: 'Kết quả được lọc từ trường phong cách trong hồ sơ tác giả.',
            source: 'knowledge',
            meta: authors.slice(0, 10)
        };
    },

    /**
     * Lấy đồ thị quan hệ qua KnowledgeCapability để các thành phần dùng năng lực này
     * không phải truy cập DataHub trực tiếp.
     */
    async getRelationGraph(entityId, context = {}) {
        if (typeof entityId !== 'string' || !entityId.trim()) return null;
        const graph = getDataHub(context).getGraph(entityId.trim());
        if (!graph || typeof graph !== 'object' || Array.isArray(graph)) return null;
        return graph;
    },

    /**
     * Suy luận đa tầng các mối liên kết văn học quanh một tác phẩm:
     * cùng tác giả, cùng thể loại, đồng điệu cảm xúc và cùng thời kỳ.
     */
    async findRelated(input, context = {}) {
        const target = resolveTargetFromInput(input, context, ['tinh-hoa']);
        if (!target || target.group !== 'tinh-hoa') {
            return { answer: `Không tìm thấy tác phẩm "${input}" để tìm liên kết.`, source: 'knowledge', meta: [] };
        }

        const hub = getDataHub(context);
        const meta = hub.getMetadata(target.id);
        const work = meta?.data;
        const graph = hub.getGraph(target.id);
        if (!graph || !work) return { answer: 'Không thể xây dựng mạng lưới liên kết.', source: 'knowledge', meta: [] };
        if (!isRecommendationWork(work)) {
            return {
                answer: `Bản ghi "${safeRecordTitle(work, input)}" chưa đủ điều kiện kiểm chứng thư mục hoặc quy thuộc để đề xuất các liên kết như dữ kiện đã xác lập.`,
                detail: work?.verificationNote || work?.attributionNote || 'Cần đối chiếu trạng thái nguồn và quy thuộc trước khi dùng bản ghi làm căn cứ liên kết.',
                source: 'knowledge',
                meta: []
            };
        }

        const workTitle = safeRecordTitle(work, input);
        const allWorks = typeof hub.getAllWorks === 'function' ? hub.getAllWorks() : [];
        const workGenreIds = Array.isArray(work.genreIds) ? work.genreIds.filter(id => typeof id === 'string') : [];
        const workMoods = normalizeFieldArray(work.cam_xuc).map(normalizeRouteText);
        const workEra = typeof work.era === 'string' ? normalizeRouteText(work.era) : '';
        const workAuthorId = isVerifiedSingleAuthorAttribution(work) && typeof work.authorId === 'string'
            ? work.authorId
            : '';

        const scored = [];
        const candidates = allWorks.length > 0 ? allWorks : (Array.isArray(graph.relatedWorks) ? graph.relatedWorks : []);

        for (const cand of candidates) {
            if (!isRecommendationWork(cand) || cand.id === work.id) continue;

            const reasons = [];
            let score = 0;

            if (workAuthorId && isVerifiedSingleAuthorAttribution(cand)
                && typeof cand.authorId === 'string' && cand.authorId === workAuthorId) {
                score += 4;
                reasons.push('cùng tác giả');
            }

            const candGenreIds = Array.isArray(cand.genreIds) ? cand.genreIds : [];
            const sharedGenreIds = candGenreIds.filter(id => workGenreIds.includes(id));
            if (sharedGenreIds.length > 0) {
                score += 3;
                const genreName = APP_DATA.THE_LOAI_DATA.find(item => item?.id === sharedGenreIds[0])?.name || sharedGenreIds[0];
                reasons.push(`cùng thể loại ${genreName}`);
            }

            const candMoods = normalizeFieldArray(cand.cam_xuc);
            const sharedMoods = candMoods.filter(m => workMoods.includes(normalizeRouteText(m)));
            if (sharedMoods.length > 0) {
                score += 2;
                reasons.push(`chung âm hưởng ${sharedMoods[0]}`);
            }

            const candEra = typeof cand.era === 'string' ? normalizeRouteText(cand.era) : '';
            if (workEra && candEra && (workEra === candEra || workEra.includes(candEra) || candEra.includes(workEra))) {
                score += 1;
                reasons.push(`cùng thời kỳ ${cand.era}`);
            }

            if (score > 0) {
                scored.push({ work: cand, score, reasons });
            }
        }

        // Bổ sung fallback từ graph.relatedWorks nếu WORKS_DATA trống trong môi trường mock
        if (scored.length === 0 && Array.isArray(graph.relatedWorks) && graph.relatedWorks.length > 0) {
            graph.relatedWorks.forEach(cand => {
                if (isRecommendationWork(cand) && cand.id !== work.id) {
                    scored.push({ work: cand, score: 2, reasons: ['cùng thể loại'] });
                }
            });
        }

        if (scored.length === 0) {
            return {
                answer: `Chưa tìm thấy tác phẩm nào có nét tương đồng rõ rệt với "${workTitle}" trong kho dữ liệu hiện tại.`,
                source: 'knowledge',
                meta: []
            };
        }

        scored.sort((a, b) => b.score - a.score || safeRecordTitle(a.work).localeCompare(safeRecordTitle(b.work), 'vi'));
        const top = scored.slice(0, 5);
        const explanationList = top.map(item => `"${safeRecordTitle(item.work)}" (${item.reasons.join(', ')})`);
        const attributionGuard = isVerifiedSingleAuthorAttribution(work)
            ? ''
            : ` Lưu ý: chưa sử dụng quan hệ cùng tác giả vì ${formatWorkAttribution(work)}.`;

        return {
            answer: `Đặt "${workTitle}" trong mạng lưới liên kết văn học, có thể đối chiếu với ${formatVietnameseList(explanationList)}.${attributionGuard}`,
            detail: 'Suy luận dựa trên quan hệ tác giả (đã xác minh), thể loại, cảm xúc và thời kỳ.',
            source: 'knowledge',
            meta: top.map(item => item.work)
        };
    },

    /**
     * Lấy tiểu sử Tác giả và bức tranh sáng tác / thời kỳ.
     */
    async getAuthorInfo(input, context = {}) {
        const target = resolveTargetFromInput(input, context, ['ky-tai', 'tinh-hoa']);
        let authorId = target?.id;

        if (target && target.group === 'tinh-hoa') {
            const work = getDataHub(context).getMetadata(target.id)?.data;
            if (work && !isSingleAuthorAttributionEligible(work)) {
                return {
                    answer: `Không thể xác nhận một tác giả riêng cho bản ghi "${safeRecordTitle(work, input)}". ${formatWorkAttribution(work)}.`,
                    detail: work.attributionNote || 'Không sử dụng bản ghi này làm căn cứ xác nhận một quan hệ đơn tác giả.',
                    source: 'knowledge',
                    meta: [work]
                };
            }
            const graph = getDataHub(context).getGraph(target.id);
            if (graph && graph.author) authorId = graph.author.id;
        }

        const meta = getDataHub(context).getMetadata(authorId);
        if (!meta || meta.group !== 'ky-tai') {
            return { answer: `Không tìm thấy thông tin tác giả "${input}".`, source: 'knowledge', meta: [] };
        }

        const signal = getSignal(context);
        const detail = await getDataHub(context).getDetail(authorId, signal ? { signal } : {});
        const authorName = safeAuthorName(meta.data, input);

        const detailSummary = cleanPlainText(detail?.content, 260);
        const profileSummary = typeof meta.data.desc === 'string' ? cleanPlainText(meta.data.desc, 260) : '';
        const bioCore = detailSummary || profileSummary || 'Chưa có tiểu sử chi tiết.';

        const hub = getDataHub(context);
        const linkedWorks = hub.getWorksByAuthor(authorId);
        const profileWorks = (Array.isArray(detail?.works) ? detail.works : []).filter(item => !item || typeof item !== 'object' || item.referenceStatus !== 'blocked');
        const relationGraph = hub.getGraph(authorId) || {};
        const withoutBlocked = items => (Array.isArray(items) ? items : [])
            .filter(item => !item || typeof item !== 'object' || item.referenceStatus !== 'blocked');
        const relationGroups = [
            withoutBlocked(relationGraph.attributedWorks || detail?.attributedWorks),
            withoutBlocked(relationGraph.unverifiedAttributions || detail?.unverifiedAttributions),
            withoutBlocked(relationGraph.collections || detail?.collections),
            withoutBlocked(relationGraph.collectiveWorks || detail?.collectiveWorks)
        ];
        const knownTitles = new Set();

        [
            profileWorks,
            ...relationGroups
        ].forEach(items => {
            (Array.isArray(items) ? items : []).forEach(item => {
                const entry = typeof item === 'string' ? { title: item } : item;
                if (entry?.title) knownTitles.add(normalizeRouteText(entry.title));
                (Array.isArray(entry?.aliases) ? entry.aliases : []).forEach(alias => knownTitles.add(normalizeRouteText(alias)));
            });
        });
        linkedWorks.forEach(work => knownTitles.add(normalizeRouteText(work.title)));

        const traits = [];
        if (meta.data.era) traits.push(`thời kỳ ${meta.data.era}`);
        if (meta.data.nationality) traits.push(`quốc tịch ${meta.data.nationality}`);
        const styles = normalizeFieldArray(meta.data.style);
        if (styles.length) traits.push(`phong cách ${formatVietnameseList(styles)}`);

        const unmarkedAuthorLinks = linkedWorks.filter(work => !work.authorshipStatus || typeof work.authorshipStatus !== 'string');
        const workSample = linkedWorks.slice(0, 3).map(w => `"${safeRecordTitle(w)}"`);
        const traitSentence = traits.length ? ` (${traits.join(', ')})` : '';
        const worksBridge = workSample.length > 0
            ? ` Các mục có trường liên kết tác giả trong danh mục gồm ${formatVietnameseList(workSample)}.`
            : '';
        const relationNotes = [];
        if (unmarkedAuthorLinks.length) relationNotes.push(`${unmarkedAuthorLinks.length} liên kết authorId chưa có trạng thái xác minh tác quyền tường minh`);
        if (relationGroups[0].length) relationNotes.push(`${relationGroups[0].length} mục có quy thuộc truyền thống còn tranh luận`);
        if (relationGroups[1].length) relationNotes.push(`${relationGroups[1].length} mục chờ xác minh quy thuộc`);
        if (relationGroups[2].length) relationNotes.push(`${relationGroups[2].length} mục tuyển chọn/nhóm tác phẩm`);
        if (relationGroups[3].length) relationNotes.push(`${relationGroups[3].length} tác phẩm tập thể hoặc khuyết danh`);
        const relationNote = relationNotes.length
            ? ` Hồ sơ cũng phân loại riêng ${relationNotes.join('; ')}; các nhóm này không được gộp vào liên kết authorId thông thường.`
            : '';

        const answer = detailSummary && !detailSummary.startsWith(authorName)
            ? `${authorName}${traitSentence}: ${bioCore}${worksBridge}${relationNote}`
            : `${bioCore}${worksBridge}${relationNote}`;

        const relationMeta = relationGroups.flat().slice(0, 12);
        const relationSummary = relationNotes.length ? ` ${relationNotes.join('; ')}.` : '';
        return {
            answer: answer.trim(),
            detail: `Hồ sơ hiện ghi nhận ${knownTitles.size} tên/mục tác phẩm liên quan đến ${authorName}; ${linkedWorks.length} mục có liên kết authorId trong danh mục.${relationSummary}`,
            source: 'knowledge',
            meta: [...linkedWorks.slice(0, 5), ...relationMeta]
        };
    },

    /**
     * Liệt kê tác phẩm của một Tác giả
     */
    async listAuthorWorks(input, context = {}) {
        const target = resolveTargetFromInput(input, context, ['ky-tai', 'tinh-hoa']);
        let authorId = target?.id;

        if (target && target.group === 'tinh-hoa') {
            const work = getDataHub(context).getMetadata(target.id)?.data;
            if (work && !isSingleAuthorAttributionEligible(work)) {
                return {
                    answer: `Chưa thể dùng bản ghi "${safeRecordTitle(work, input)}" để lập danh sách tác phẩm của một tác giả riêng. ${formatWorkAttribution(work)}.`,
                    detail: work.attributionNote || '',
                    source: 'knowledge',
                    meta: [work]
                };
            }
            authorId = typeof work?.authorId === 'string' ? work.authorId : null;
        }

        const meta = getDataHub(context).getMetadata(authorId);
        if (!meta || meta.group !== 'ky-tai') {
            return { answer: `Không tìm thấy tác giả "${input}".`, source: 'knowledge', meta: [] };
        }

        const authorName = safeAuthorName(meta.data, input);
        const hub = getDataHub(context);
        const linkedWorks = hub.getWorksByAuthor(authorId);
        const signal = getSignal(context);
        let detail = {};
        try {
            detail = await hub.getDetail(authorId, signal ? { signal } : {});
        } catch (error) {
            if (signal?.aborted || error?.name === 'AbortError') throw error;
            console.warn('[KNOWLEDGE] Không tải được hồ sơ tác giả:', error);
        }

        const graph = hub.getGraph(authorId) || {};
        const profileWorks = (Array.isArray(detail?.works) ? detail.works : []).filter(item => !item || typeof item !== 'object' || item.referenceStatus !== 'blocked');
        const linkedById = new Map(linkedWorks.filter(work => typeof work.id === 'string').map(work => [work.id, work]));
        const profileOnly = [];
        const profileOnlySeen = new Set();

        for (const item of profileWorks) {
            const entry = typeof item === 'string' ? { title: item } : item;
            if (!entry || typeof entry.title !== 'string' || !entry.title.trim()) continue;
            const linked = typeof entry.id === 'string' ? linkedById.get(entry.id) : null;
            if (linked) continue;
            const key = normalizeRouteText(entry.title);
            if (!key || profileOnlySeen.has(key)) continue;
            profileOnlySeen.add(key);
            profileOnly.push(entry);
        }

        const uniqueRelations = (graphItems, profileItems) => {
            const values = [...(Array.isArray(graphItems) ? graphItems : []), ...(Array.isArray(profileItems) ? profileItems : [])];
            const result = new Map();
            values.forEach(item => {
                if (!item || typeof item !== 'object' || item.referenceStatus === 'blocked' || typeof item.title !== 'string' || !item.title.trim()) return;
                const key = typeof item.id === 'string' && item.id.trim()
                    ? item.id
                    : normalizeRouteText(item.title);
                if (!result.has(key)) result.set(key, item);
            });
            return [...result.values()];
        };
        const attributedWorks = uniqueRelations(graph.attributedWorks, detail?.attributedWorks);
        const unverifiedAttributions = uniqueRelations(graph.unverifiedAttributions, detail?.unverifiedAttributions);
        const collections = uniqueRelations(graph.collections, detail?.collections);
        const collectiveWorks = uniqueRelations(graph.collectiveWorks, detail?.collectiveWorks);
        const cataloguedExcerpts = linkedWorks.filter(work => work.sourceWorkId || work.recordType === 'excerpt');
        const cataloguedWorks = linkedWorks.filter(work => !cataloguedExcerpts.includes(work));
        const unmarkedAuthorLinks = linkedWorks.filter(work => !work.authorshipStatus || typeof work.authorshipStatus !== 'string');
        const explicitlyVerifiedAuthorLinks = linkedWorks.filter(work => work.authorshipStatus === 'verified');
        const sourceWorks = new Map(
            (typeof hub.getAllWorks === 'function' ? hub.getAllWorks() : [])
                .filter(work => work && typeof work.id === 'string')
                .map(work => [work.id, work])
        );

        const formatTitles = items => items.map(item => `"${safeRecordTitle(item)}"`).join('; ');
        const excerptTitles = cataloguedExcerpts.map(item => {
            const sourceWork = sourceWorks.get(item.sourceWorkId);
            return sourceWork
                ? `"${safeRecordTitle(item)}" (đoạn trích từ "${safeRecordTitle(sourceWork)}")`
                : `"${safeRecordTitle(item)}" (đoạn trích; chưa có bản ghi tác phẩm nguồn liên kết)`;
        });
        const sections = [];
        if (cataloguedWorks.length) {
            sections.push(`Mục có liên kết authorId trong danh mục (${cataloguedWorks.length}): ${formatTitles(cataloguedWorks)}.`);
        }
        if (cataloguedExcerpts.length) {
            sections.push(`Đoạn trích có liên hệ tác giả trong danh mục (${cataloguedExcerpts.length}): ${excerptTitles.join('; ')}.`);
        }
        if (profileOnly.length) {
            sections.push(`Tên tác phẩm chỉ được nêu trong hồ sơ tác giả, chưa có bản ghi riêng trong danh mục (${profileOnly.length}): ${formatTitles(profileOnly)}.`);
        }
        if (attributedWorks.length) {
            sections.push(`Quy thuộc theo truyền thống còn tranh luận (${attributedWorks.length}): ${formatTitles(attributedWorks)}.`);
        }
        if (unverifiedAttributions.length) {
            sections.push(`Liên hệ tác giả chưa xác minh (${unverifiedAttributions.length}): ${formatTitles(unverifiedAttributions)}.`);
        }
        if (collections.length) {
            sections.push(`Mục tuyển chọn hoặc nhóm tác phẩm gắn với tác giả (${collections.length}), không phải một tác phẩm đơn nhất đã xác nhận tác quyền: ${formatTitles(collections)}.`);
        }
        if (collectiveWorks.length) {
            sections.push(`Tác phẩm tập thể, khuyết danh hoặc truyền khẩu có liên hệ với hồ sơ này (${collectiveWorks.length}): ${formatTitles(collectiveWorks)}.`);
        }

        if (sections.length === 0) {
            return {
                answer: `Chưa có tác phẩm hoặc mối liên hệ tác phẩm nào gắn với hồ sơ ${authorName} được ghi nhận trong dữ liệu hiện tại.`,
                detail: 'Không có bản ghi liên kết trong danh mục hoặc danh sách thư mục trong hồ sơ tác giả.',
                source: 'knowledge',
                meta: []
            };
        }

        const allMeta = [
            ...cataloguedWorks,
            ...cataloguedExcerpts,
            ...profileOnly,
            ...attributedWorks,
            ...unverifiedAttributions,
            ...collections,
            ...collectiveWorks
        ];
        return {
            answer: `Theo hồ sơ và danh mục hiện có, các mục tác phẩm liên quan đến ${authorName} được phân loại như sau: ${sections.join(' ')} Trong ${linkedWorks.length} mục có liên kết authorId, ${explicitlyVerifiedAuthorLinks.length} mục ghi rõ authorshipStatus: "verified" và ${unmarkedAuthorLinks.length} mục chưa có trạng thái quy thuộc tường minh; không được hiểu liên kết còn thiếu trạng thái là xác minh tác quyền độc lập. Không nên gộp các nhóm quy thuộc còn tranh luận, chờ xác minh, tuyển chọn hoặc tập thể vào danh sách có liên kết authorId.`,
            detail: `Phạm vi gồm ${cataloguedWorks.length} mục có liên kết authorId trong danh mục, ${cataloguedExcerpts.length} đoạn trích, ${explicitlyVerifiedAuthorLinks.length} liên kết ghi rõ authorshipStatus: verified, ${unmarkedAuthorLinks.length} liên kết thiếu trạng thái xác minh tường minh, ${profileOnly.length} tên chỉ có trong hồ sơ, ${attributedWorks.length} quy thuộc tranh luận, ${unverifiedAttributions.length} liên hệ chờ xác minh, ${collections.length} tuyển chọn/nhóm tác phẩm và ${collectiveWorks.length} tác phẩm tập thể/khuyết danh.`,
            source: 'knowledge',
            meta: allMeta
        };
    },

    /**
     * Khám phá Toàn cảnh Mạng lưới thực thể
     */
    async exploreEntity(input, context = {}) {
        const target = resolveTargetFromInput(input, context);
        if (!target) return null;

        const meta = getDataHub(context).getMetadata(target.id);
        if (!meta?.data || typeof meta.data !== 'object' || Array.isArray(meta.data)) return null;
        const graph = getDataHub(context).getGraph(target.id);
        if (!graph || typeof graph !== 'object') return null;

        let answer = '';
        let detail = '';
        let metaList = [];

        if (target.group === 'tinh-hoa') {
            const work = meta.data;
            const workTitle = safeRecordTitle(work, target.id);
            const genres = normalizeFieldArray(graph.genres?.length ? graph.genres : work.the_loai);
            const moods = normalizeFieldArray(work.cam_xuc);
            const safeGenres = genres.length ? formatVietnameseList(genres) : 'Chưa rõ';
            const era = typeof work.era === 'string' && work.era.trim() ? work.era.trim() : 'Không rõ';

            answer = buildWorkAttributionNote(work);
            if (moods.length > 0) {
                answer += ` Tác phẩm mang âm hưởng ${formatVietnameseList(moods)}, thuộc thể loại ${safeGenres}.`;
            }
            detail = `Thể loại: ${safeGenres}. Thời kỳ: ${era}.${typeof work.attributionNote === 'string' && work.attributionNote.trim() ? ' ' + work.attributionNote.trim() : ''}`;

            if (graph.author) metaList.push(graph.author);
            if (Array.isArray(graph.relatedWorks)) metaList = metaList.concat(graph.relatedWorks.slice(0, 3));

        } else if (target.group === 'ky-tai') {
            const author = meta.data;
            const authorName = safeAuthorName(author, input);
            const works = Array.isArray(graph.works) ? graph.works : [];
            const attributed = Array.isArray(graph.attributedWorks) ? graph.attributedWorks : [];
            const unverified = Array.isArray(graph.unverifiedAttributions) ? graph.unverifiedAttributions : [];
            const collections = Array.isArray(graph.collections) ? graph.collections : [];
            const collective = Array.isArray(graph.collectiveWorks) ? graph.collectiveWorks : [];
            const styles = normalizeFieldArray(author.style);
            const traitParts = [];
            if (author.era) traitParts.push(`hoạt động trong thời kỳ ${author.era}`);
            if (styles.length) traitParts.push(`nổi bật với phong cách ${formatVietnameseList(styles)}`);

            const unmarkedAuthorLinks = works.filter(work => !work.authorshipStatus || typeof work.authorshipStatus !== 'string');
            const explicitlyVerifiedAuthorLinks = works.filter(work => work.authorshipStatus === 'verified');
            answer = `${authorName}${traitParts.length ? ` (${traitParts.join(', ')})` : ''} có ${works.length} mục mang liên kết authorId trong danh mục.`;
            const relationNotes = [];
            if (attributed.length) relationNotes.push(`quy thuộc truyền thống còn tranh luận: ${formatVietnameseList(attributed.map(w => safeRecordTitle(w))) }`);
            if (unverified.length) relationNotes.push(`liên hệ chờ xác minh: ${formatVietnameseList(unverified.map(w => safeRecordTitle(w))) }`);
            if (collections.length) relationNotes.push(`mục tuyển chọn/nhóm tác phẩm: ${formatVietnameseList(collections.map(w => safeRecordTitle(w))) }`);
            if (collective.length) relationNotes.push(`tác phẩm tập thể/khuyết danh: ${formatVietnameseList(collective.map(w => safeRecordTitle(w))) }`);
            const workNote = works.length
                ? `Các mục có liên kết authorId trong danh mục: ${formatVietnameseList(works.map(w => safeRecordTitle(w)))}. ${explicitlyVerifiedAuthorLinks.length} mục ghi rõ authorshipStatus: verified; ${unmarkedAuthorLinks.length} mục chưa có trạng thái quy thuộc tường minh.`
                : 'Chưa có bản ghi mang liên kết authorId trực tiếp.';
            detail = [workNote, ...relationNotes].join(' ');
            metaList = [...works, ...attributed, ...unverified, ...collections, ...collective].slice(0, 25);

        } else if (target.group === 'the-loai') {
            const genre = meta.data;
            const genreName = safeRecordTitle(genre, target.id);
            const description = cleanPlainText(genre.description || genre.desc || '');
            answer = description
                ? `Thể loại ${genreName}: ${description}`
                : `Thể loại: ${genreName}.`;
            detail = typeof genre.verificationNote === 'string' && genre.verificationNote.trim()
                ? genre.verificationNote.trim()
                : '';
            const relatedIds = Array.isArray(genre.related)
                ? genre.related.filter(id => typeof id === 'string' && id.trim())
                : [];
            metaList = relatedIds
                .map(id => getDataHub(context).getMetadata(id))
                .filter(record => record?.group === 'tinh-hoa' && isRecommendationWork(record.data))
                .slice(0, 5)
                .map(record => record.data);
        } else {
            return null;
        }

        return {
            answer,
            detail,
            source: 'knowledge',
            meta: metaList
        };
    }
};

KnowledgeCapability.capabilityInfo = {
    key: 'knowledge',
    name: 'Tri Thức AI',
    description: 'Chuyên trách liên kết tác giả - tác phẩm - thể loại và truy vấn tác giả theo quốc tịch, phong cách.',

    capabilities: {
        'find-related': 'findRelated',
        'find-author-info': 'getAuthorInfo',
        'list-author-works': 'listAuthorWorks',
        'find-authors-by-nationality': 'findAuthorsByNationality',
        'find-authors-by-style': 'findAuthorsByStyle',
        'explore': 'exploreEntity'
    },

    canRead: ['work', 'author', 'genre', 'symbol'],
    canDelegate: ['literature', 'poetics', 'history'],

    intentPatterns: {
        'find-related': ['lien quan', 'giong', 'tuong tu', 'cung the loai', 'cung tac gia'],
        'find-author-info': ['tieu su', 'cuoc doi', 'su nghiep', 'thong tin ve tac gia'],
        'list-author-works': ['tac pham cua', 'sang tac nhung tac pham nao', 'co nhung tac pham nao', 'liet ke tac pham'],
        'find-authors-by-nationality': ['tac gia viet nam', 'nha van viet nam', 'nha tho viet nam', 'tac gia theo quoc tich'],
        'find-authors-by-style': ['tac gia theo phong cach', 'tac gia phong cach', 'nha van phong cach', 'nha tho phong cach']
    },

    specialDetector: (text, context = {}) => {
        if (!text || typeof text !== 'string') return null;
        if (!/\b(la ai|la gi)\b/.test(text)) return null;

        const match = text.match(/^(.+?)\s+(la ai|la gi)$/);
        if (!match) return null;

        const entityName = match[1]
            .replace(/\b(tac gia|nha tho|nha van|thong tin ve)\b/g, '')
            .trim();

        if (!entityName) return null;
        const target = getDataHub(context).resolveIdFromQuery(entityName);
        if (target && target.group === 'ky-tai') {
            return 'find-author-info';
        }
        return null;
    }
};
