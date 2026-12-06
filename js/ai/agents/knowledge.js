/**
 * ==========================================================
 * VĂN ĐẠO AI - KNOWLEDGE AGENT (js/ai/agents/knowledge.js)
 * Vị trí: js/ai/agents/knowledge.js
 * Version: 2.2.0 (Author Nationality & Style Queries)
 * ==========================================================
 * CHỨC NĂNG:
 * - Xử lý quan hệ Tác giả - Tác phẩm - Thể loại và lọc tác giả theo quốc tịch/phong cách.
 * - Nhận diện câu hỏi dạng "X là ai" nếu X là Tác giả.
 * - Sử dụng DataHub để truy xuất dữ liệu (Offline-First).
 * 
 * LỊCH SỬ PHIÊN BẢN:
 * - v2.0.0: Network Explorer.
 * - v2.1.0: Thêm `specialDetector` để nhận diện intent `find-author-info`
 *           từ câu hỏi tự nhiên (VD: "Nguyễn Du là ai?").
 *           Giúp IntentRouter phân biệt giữa Tác giả và Nhân vật.
 * ==========================================================
 */

import { DataHub } from '../../network/data-hub.js';
import { normalizeRouteText } from '../../utils.js';

function authorDisplayName(record, fallback = '') {
    const rawName = [record?.title, record?.name]
        .find(value => typeof value === 'string' && value.trim());
    const name = rawName
        ? rawName.replace(/^Chân Dung Tác Giả:\\s*/i, '').trim()
        : '';
    return name || (typeof fallback === 'string' ? fallback.trim() : '');
}

function plainDetailText(value, maxLength = 250) {
    if (typeof value !== 'string') return '';
    const text = value.replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim();
    if (!text) return '';
    return text.length > maxLength
        ? text.slice(0, maxLength).trimEnd() + '…'
        : text;
}

export const KnowledgeAgent = {
    /**
     * Tìm tác giả theo quốc tịch lấy trực tiếp từ metadata đã lập chỉ mục.
     */
    async findAuthorsByNationality(nationality) {
        if (typeof nationality !== 'string' || !nationality.trim()) {
            return { answer: 'Vui lòng nêu quốc tịch cần tra cứu.', source: 'knowledge', meta: [] };
        }
        const authors = DataHub.getAuthorsByNationality(nationality.trim());
        if (!authors.length) {
            return { answer: `Chưa tìm thấy tác giả có quốc tịch "${nationality}".`, source: 'knowledge', meta: [] };
        }
        const names = authors.map(author =>
            String(author.title || author.name || '').replace(/^Chân Dung Tác Giả:\s*/i, '').trim()
        );
        return {
            answer: `Tìm thấy ${authors.length} tác giả có thông tin quốc tịch phù hợp với "${nationality}": ${names.join(', ')}.`,
            detail: 'Kết quả được lọc từ trường nationality trong hồ sơ tác giả.',
            source: 'knowledge',
            meta: authors.slice(0, 10)
        };
    },

    /**
     * Tìm tác giả theo phong cách được mô tả trong hồ sơ.
     */
    async findAuthorsByStyle(style) {
        if (typeof style !== 'string' || !style.trim()) {
            return { answer: 'Vui lòng nêu phong cách văn học cần tra cứu.', source: 'knowledge', meta: [] };
        }
        const authors = DataHub.getAuthorsByStyle(style.trim());
        if (!authors.length) {
            return { answer: `Chưa tìm thấy hồ sơ tác giả có mô tả phong cách "${style}".`, source: 'knowledge', meta: [] };
        }
        const names = authors.map(author =>
            String(author.title || author.name || '').replace(/^Chân Dung Tác Giả:\s*/i, '').trim()
        );
        return {
            answer: `Tìm thấy ${authors.length} tác giả có mô tả phong cách phù hợp với "${style}": ${names.join(', ')}.`,
            detail: 'Kết quả được lọc từ trường style trong hồ sơ tác giả.',
            source: 'knowledge',
            meta: authors.slice(0, 10)
        };
    },

    /**
     * 1. Tìm tác phẩm liên quan (Cùng tác giả, cùng thể loại)
     * Câu hỏi: "Tác phẩm nào giống Truyện Kiều?", "Truyện Kiều cùng thể loại với bài nào?"
     * 
     * @param {string} input - Tên tác phẩm
     * @returns {Promise<Object>} 
     */
    /**
     * Lấy đồ thị quan hệ qua KnowledgeAgent để các thành phần dùng Agent
     * không phải truy cập DataHub trực tiếp.
     *
     * @param {string} entityId - ID thực thể đã được lập chỉ mục.
     * @returns {Promise<Object|null>} Đồ thị tác giả/tác phẩm/thể loại hoặc null.
     */
    async getRelationGraph(entityId) {
        if (typeof entityId !== 'string' || !entityId.trim()) return null;

        const graph = DataHub.getGraph(entityId.trim());
        if (!graph || typeof graph !== 'object' || Array.isArray(graph)) return null;

        return graph;
    },

    async findRelated(input) {
        const target = DataHub.resolveIdFromQuery(input);
        if (!target || target.group !== 'tinh-hoa') {
            return { answer: `Không tìm thấy tác phẩm "${input}" để tìm liên kết.`, source: 'knowledge' };
        }

        const graph = DataHub.getGraph(target.id);
        if (!graph) return { answer: 'Không thể xây dựng mạng lưới liên kết.', source: 'knowledge' };

        const related = graph.relatedWorks;
        if (related.length === 0) {
            return { answer: `Chưa tìm thấy tác phẩm nào có nét tương đồng với "${input}".`, source: 'knowledge' };
        }

        const titles = related.map(w => w.title).join(', ');
        return {
            answer: `Các tác phẩm có nét tương đồng với "${input}": ${titles}.`,
            detail: 'Dựa trên thể loại và mạng lưới liên kết tri thức.',
            source: 'knowledge',
            meta: related // Trả về mảng object để UI render thành nút bấm
        };
    },

    /**
     * 2. Lấy tiểu sử Tác giả và danh sách tác phẩm
     * Câu hỏi: "Tiểu sử Nguyễn Du", "Nguyễn Du có những tác phẩm nào?"
     * 
     * @param {string} input - Tên tác giả
     * @returns {Promise<Object>} 
     */
    async getAuthorInfo(input) {
        const target = DataHub.resolveIdFromQuery(input);
        
        // Nếu người dùng nhập tên tác phẩm, tự động lần ngược ra tác giả
        let authorId = target?.id;
        if (target && target.group === 'tinh-hoa') {
            const work = DataHub.getMetadata(target.id)?.data;
            if (work?.authorshipStatus === 'unverified') {
                return {
                    answer: `Bản ghi "${work.title}" hiện gắn với tên "${work.author || 'chưa rõ tác giả'}", nhưng quy thuộc tác giả chưa được xác minh.`,
                    detail: work.attributionNote || 'Không sử dụng bản ghi này làm căn cứ xác nhận tác giả.',
                    source: 'knowledge',
                    meta: [work]
                };
            }
            const graph = DataHub.getGraph(target.id);
            if (graph && graph.author) authorId = graph.author.id;
        }

        const meta = DataHub.getMetadata(authorId);
        if (!meta || meta.group !== 'ky-tai') {
            return { answer: `Không tìm thấy thông tin tác giả "${input}".`, source: 'knowledge' };
        }

        const detail = await DataHub.getDetail(authorId);
        const authorName = authorDisplayName(meta.data, input);
        
        // Trích xuất văn bản ngắn gọn, chỉ xử lý nội dung văn bản đã xác nhận kiểu.
        const detailSummary = plainDetailText(detail?.content);
        const profileSummary = typeof meta.data.desc === 'string' ? plainDetailText(meta.data.desc) : '';
        const summary = detailSummary || profileSummary || 'Chưa có tiểu sử chi tiết.'

        const linkedWorks = DataHub.getWorksByAuthor(authorId);
        const profileWorks = Array.isArray(detail?.works) ? detail.works : [];
        const knownTitles = new Set();

        profileWorks.forEach(item => {
            const entry = typeof item === 'string' ? { title: item } : item;
            if (entry?.title) knownTitles.add(normalizeRouteText(entry.title));
            (Array.isArray(entry?.aliases) ? entry.aliases : []).forEach(alias => knownTitles.add(normalizeRouteText(alias)));
        });
        linkedWorks.forEach(work => knownTitles.add(normalizeRouteText(work.title)));

        return {
            answer: summary,
            detail: `Hồ sơ hiện ghi nhận ${knownTitles.size} tên tác phẩm của ${authorName}; ${linkedWorks.length} tác phẩm có bản ghi riêng trong danh mục.`,
            source: 'knowledge',
            meta: linkedWorks.slice(0, 5)
        };
    },

    /**
     * 3. Liệt kê tác phẩm của một Tác giả
     * Câu hỏi: "Các tác phẩm của Nam Cao", "Nam Cao viết những gì?"
     * 
     * @param {string} input - Tên tác giả
     * @returns {Promise<Object>} 
     */
    async listAuthorWorks(input) {
        const target = DataHub.resolveIdFromQuery(input);
        let authorId = target?.id;

        if (target && target.group === 'tinh-hoa') {
            const work = DataHub.getMetadata(target.id)?.data;
            if (work?.authorshipStatus === 'unverified') {
                return {
                    answer: `Chưa thể dùng bản ghi "${work.title}" để lập danh sách tác phẩm của "${work.author || 'tác giả chưa rõ'}" vì quy thuộc tác giả chưa được xác minh.`,
                    detail: work.attributionNote || '',
                    source: 'knowledge',
                    meta: [work]
                };
            }
            const authorTarget = work?.author ? DataHub.resolveIdFromQuery(work.author) : null;
            authorId = authorTarget?.group === 'ky-tai' ? authorTarget.id : null;
        }

        const meta = DataHub.getMetadata(authorId);
        if (!meta || meta.group !== 'ky-tai') {
            return { answer: `Không tìm thấy tác giả "${input}".`, source: 'knowledge', meta: [] };
        }

        const authorName = authorDisplayName(meta.data, input);
        const linkedWorks = DataHub.getWorksByAuthor(authorId);
        let detail = {};
        try {
            detail = await DataHub.getDetail(authorId);
        } catch (error) {
            console.warn('[KNOWLEDGE] Không tải được hồ sơ tác giả:', error);
        }

        const profileWorks = Array.isArray(detail?.works) ? detail.works : [];
        const listed = [];
        const seen = new Set();

        for (const item of profileWorks) {
            const entry = typeof item === 'string' ? { title: item } : item;
            if (!entry || typeof entry.title !== 'string' || !entry.title.trim()) continue;

            const linked = (entry.id && linkedWorks.find(work => work.id === entry.id))
                || linkedWorks.find(work =>
                    normalizeRouteText(work.title) === normalizeRouteText(entry.title)
                    || (Array.isArray(entry.aliases) && entry.aliases.some(alias =>
                        normalizeRouteText(alias) === normalizeRouteText(work.title)
                    ))
                );
            const title = linked && normalizeRouteText(linked.title) !== normalizeRouteText(entry.title)
                ? `${linked.title} (${entry.title})`
                : (linked?.title || entry.title.trim());
            const key = normalizeRouteText(title);
            if (seen.has(key)) continue;
            seen.add(key);
            if (linked) {
                seen.add(normalizeRouteText(linked.title));
                (Array.isArray(entry.aliases) ? entry.aliases : []).forEach(alias => seen.add(normalizeRouteText(alias)));
            }
            listed.push(title);
        }

        for (const work of linkedWorks) {
            const key = normalizeRouteText(work.title);
            if (!seen.has(key)) {
                seen.add(key);
                listed.push(work.title);
            }
        }

        if (listed.length === 0) {
            return {
                answer: `Chưa có tác phẩm nào của ${authorName} được ghi nhận trong dữ liệu hiện tại.`,
                detail: 'Không có bản ghi tác phẩm liên kết hoặc danh mục tác phẩm trong hồ sơ tác giả.',
                source: 'knowledge',
                meta: []
            };
        }

        const profileOnlyCount = Math.max(0, listed.length - linkedWorks.length);
        return {
            answer: `Theo hồ sơ và danh mục hiện có, các tác phẩm được ghi nhận của ${authorName}: ${listed.join('; ')}.`,
            detail: `${linkedWorks.length} tác phẩm có bản ghi riêng trong danh mục; ${profileOnlyCount} tên tác phẩm chỉ được nêu trong hồ sơ tác giả. Đây không phải xác nhận rằng danh sách đã bao quát toàn bộ sự nghiệp sáng tác.`,
            source: 'knowledge',
            meta: linkedWorks
        };
    },

    /**
     * 4. Khám phá Toàn cảnh Mạng lưới (Dùng khi hỏi các câu chung chung)
     * Câu hỏi: "Nói về Truyện Kiều", "Truyện Kiều có gì đặc biệt?"
     * 
     * @param {string} input 
     * @returns {Promise<Object>|null}
     */
    async exploreEntity(input) {
        const target = DataHub.resolveIdFromQuery(input);
        if (!target) return null; // Trả về null để MasterAI chuyển cho Agent khác

        const meta = DataHub.getMetadata(target.id);
        if (!meta?.data || typeof meta.data !== 'object' || Array.isArray(meta.data)) return null;
        const graph = DataHub.getGraph(target.id);
        if (!graph || typeof graph !== 'object') return null;

        let answer = '';
        let detail = '';
        let metaList = [];

        if (target.group === 'tinh-hoa') {
            const work = meta.data;
            const workTitle = typeof work.title === 'string' && work.title.trim()
                ? work.title.trim()
                : (typeof work.name === 'string' && work.name.trim() ? work.name.trim() : target.id);
            const authorName = graph.author
                ? authorDisplayName(graph.author, work.author || 'Khuyết danh')
                : (typeof work.author === 'string' && work.author.trim() ? work.author.trim() : 'Khuyết danh');
            const genres = Array.isArray(graph.genres) ? graph.genres.join(', ') : '';
            const safeGenres = genres || 'Chưa rõ';

            answer = work.authorshipStatus === 'unverified'
                ? `Bản ghi "${workTitle}" hiện gắn với tên "${authorName}", nhưng quy thuộc tác giả chưa được xác minh.`
                : work.recordType === 'collection'
                    ? `"${workTitle}" là bản ghi nhóm chủ đề / tuyển tập trong kho dữ liệu.`
                    : `Tác phẩm "${workTitle}" do ${authorName} sáng tác.`;
            detail = `Thể loại: ${safeGenres}. Thời kỳ: ${typeof work.era === 'string' && work.era.trim() ? work.era : 'Không rõ'}.${typeof work.attributionNote === 'string' && work.attributionNote.trim() ? ' ' + work.attributionNote.trim() : ''}`;

            if (graph.author) metaList.push(graph.author);
            if (Array.isArray(graph.works)) metaList = metaList.concat(graph.works.slice(0, 3));

        } else if (target.group === 'ky-tai') {
            const author = meta.data;
            const authorName = authorDisplayName(author, input);
            answer = `Hồ sơ tác giả: ${authorName}.`;
            const works = Array.isArray(graph.works) ? graph.works : [];
            detail = `Có ${works.length} tác phẩm được lưu trữ.`;
            metaList = works.slice(0, 4);

        } else if (target.group === 'the-loai') {
            const genre = meta.data;
            const genreName = [genre.name, genre.title]
                .find(value => typeof value === 'string' && value.trim()) || target.id;
            const description = typeof genre.description === 'string' && genre.description.trim()
                ? genre.description.trim()
                : (typeof genre.desc === 'string' ? genre.desc.trim() : '');
            answer = `Thể loại: ${genreName}.`;
            detail = description;
            if (typeof genre.verificationNote === 'string' && genre.verificationNote.trim()) {
                detail += (detail ? ' ' : '') + genre.verificationNote.trim();
            }
            const relatedIds = Array.isArray(genre.related)
                ? genre.related.filter(id => typeof id === 'string' && id.trim())
                : [];
            metaList = relatedIds
                .map(id => DataHub.getMetadata(id))
                .filter(record => record?.group === 'tinh-hoa' && record.data)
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

// =====================================================================
// AGENT INFO - Tự mô tả metadata cho Auto-Registry (v7.0.0+)
// =====================================================================
/**
 * Metadata tự mô tả của KnowledgeAgent.
 * Chuyên trách mạng lưới liên kết: quan hệ tác giả - tác phẩm - thể loại.
 */
KnowledgeAgent.agentInfo = {
    // ---- Định danh ----
    key: 'knowledge',
    name: 'Tri Thức AI',
    description: 'Chuyên trách liên kết tác giả - tác phẩm - thể loại và truy vấn tác giả theo quốc tịch, phong cách.',

    // ---- Năng lực (task -> method) ----
    capabilities: {
        'find-related': 'findRelated',          // "Tác phẩm giống Truyện Kiều?"
        'find-author-info': 'getAuthorInfo',    // "Tiểu sử Nguyễn Du?"
        'list-author-works': 'listAuthorWorks', // "Nguyễn Du có tác phẩm nào?"
        'find-authors-by-nationality': 'findAuthorsByNationality',
        'find-authors-by-style': 'findAuthorsByStyle',
        'explore': 'exploreEntity'              // Fallback khám phá thực thể
    },

    // ---- Loại dữ liệu có thể đọc ----
    canRead: ['work', 'author', 'genre', 'symbol'],

    // ---- Agent được phép ủy thác ----
    canDelegate: ['literature', 'poetics', 'history'],

    // ---- Từ khóa nhận diện Intent ----
    intentPatterns: {
        'find-related': ['lien quan', 'giong', 'tuong tu', 'cung the loai', 'cung tac gia'],
        'find-author-info': ['tieu su', 'cuoc doi', 'su nghiep', 'thong tin ve tac gia'],
        'list-author-works': ['tac pham cua', 'sang tac nhung tac pham nao', 'co nhung tac pham nao', 'liet ke tac pham'],
        'find-authors-by-nationality': ['tac gia viet nam', 'nha van viet nam', 'nha tho viet nam', 'tac gia theo quoc tich'],
        'find-authors-by-style': ['tac gia theo phong cach', 'tac gia phong cach', 'nha van phong cach', 'nha tho phong cach']
    },

    // =================================================================
    // [v2.1.0 - THÊM MỚI] SPECIAL DETECTOR
    // =================================================================
    /**
     * Nhận diện câu hỏi dạng "X là ai" nếu X là Tác giả.
     * 
     * Cơ chế:
     * - Kiểm tra mẫu câu "X là ai" hoặc "X là gì".
     * - Trích xuất tên thực thể X.
     * - Dùng DataHub để tra cứu. Nếu X thuộc nhóm 'ky-tai' (Tác giả), trả về intent 'find-author-info'.
     * - Nếu không phải Tác giả (VD: là Nhân vật, Thuật ngữ), trả về null để Agent khác xử lý.
     * 
     * @param {string} text - Câu đã chuẩn hóa (không dấu, không dấu câu).
     * @returns {string|null} 
     */
    specialDetector: (text) => {
        if (!text || typeof text !== 'string') return null;

        // 1. Kiểm tra mẫu câu kết thúc bằng "la ai" hoặc "la gi"
        if (!/\b(la ai|la gi)\b/.test(text)) return null;
        
        const match = text.match(/^(.+?)\s+(la ai|la gi)$/);
        if (!match) return null;
        
        // 2. Làm sạch tên thực thể (loại bỏ các từ chỉ loại nếu có)
        const entityName = match[1]
            .replace(/\b(tac gia|nha tho|nha van|thong tin ve)\b/g, '')
            .trim();
            
        if (!entityName) return null;

        // 3. Tra cứu trong DataHub
        const target = DataHub.resolveIdFromQuery(entityName);
        
        // 4. Chỉ nhận diện nếu thực thể là Tác giả
        if (target && target.group === 'ky-tai') {
            return 'find-author-info';
        }
        
        // Nếu không phải Tác giả -> Nhường cho CharacterAgent hoặc PoeticsAgent
        return null;
    }
};
