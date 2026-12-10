/**
 * ==========================================================
 * VĂN ĐẠO — ANALYSIS CAPABILITY (Phân tích Thi pháp)
 * Vị trí: js/ai/capabilities/analysis.js
 * Version: 0.0.0 (Grounded Literary Synthesis & Focus Awareness)
 * ==========================================================
 */

import { LiteraryEngine } from '../literary-engine.js';
import { KhucTanThuongCapability } from './khuc-tan-thuong.js';
import { GoiMoCapability } from './goi-mo.js';
import { escapeHTML, normalizeRouteText } from '../../utils.js';
import {
    detectAnalysisFocus,
    formatVietnameseList,
    normalizeFieldArray,
    cleanPlainText
} from './semantics.js';

const LABELS = Object.freeze({
    praise: 'Khúc Tán Thưởng',
    goiMo: 'Lời Gợi Mở'
});

const FALLBACK = Object.freeze({
    praise: 'Cần thêm thời gian để cảm nhận trọn vẹn vẻ đẹp của bài thơ.',
    goiMo: 'Có một chiều sâu ta muốn cùng Bạn đào thêm, nhưng cần đọc chậm hơn.',
    noData: 'Chưa có đủ nội dung để phân tích chi tiết. Mời Bạn nhập một bài thơ — ta sẽ cùng ngắm.'
});

function isPoetryWork(work) {
    const form = normalizeRouteText(typeof work?.loai_hinh === 'string' ? work.loai_hinh : '');
    if (form === 'thi-ca') return true;
    const genres = normalizeFieldArray(work?.the_loai).map(normalizeRouteText);
    return genres.some(genre =>
        /(?:^| )(?:tho|ca dao|dan ca|dong dao|hat noi|hat van|luc bat|ngu ngon|that ngon|song that luc bat)(?: |$)/.test(genre)
    );
}

function isKnownProseWork(work) {
    const form = normalizeRouteText(typeof work?.loai_hinh === 'string' ? work.loai_hinh : '');
    if (['van-xuoi', 'ky-khao-cuu', 'van-chinh-luan', 'kich-san-khau'].includes(form)) return true;
    const genres = normalizeFieldArray(work?.the_loai).map(normalizeRouteText);
    return genres.some(genre =>
        /(?:truyen ngan|tieu thuyet|but ky|tuy but|hoi ky|tan van|kich|cao|hich|truyen thuyet|co tich|ngu ngon)/.test(genre)
    );
}

function hasStructuredStudySections(content) {
    return typeof content === 'string'
        && /<h[1-6]\b[^>]*>\s*(?:I|II|III|IV)\s*\./i.test(content);
}

function extractWorkSection(content, romanNumeral) {
    if (typeof content !== 'string' || !content.trim()) return '';
    const heading = new RegExp(
        `<h[1-6]\\b[^>]*>\\s*${romanNumeral}\\s*\\.\\s*[^<]*<\\/h[1-6]>([\\s\\S]*?)(?=<h[1-6]\\b|$)`,
        'i'
    );
    const match = content.match(heading);
    return match ? cleanPlainText(match[1], 1100) : '';
}

function buildProseAnalysis(work) {
    const content = typeof work?.content === 'string' ? work.content : '';
    const summary = cleanPlainText(work?.desc || work?.description || '', 700);
    const contentValue = extractWorkSection(content, 'II');
    const artisticValue = extractWorkSection(content, 'III');
    const genres = normalizeFieldArray(work?.the_loai);
    const parts = [];

    if (genres.length) {
        parts.push(`<b>Thể loại theo hồ sơ:</b> ${escapeHTML(formatVietnameseList(genres))}.`);
    }
    if (contentValue) {
        parts.push(`<b>Giá trị nội dung:</b> ${escapeHTML(contentValue)}`);
    } else if (summary) {
        parts.push(`<b>Thông tin nội dung:</b> ${escapeHTML(summary)}`);
    }
    if (artisticValue) {
        parts.push(`<b>Đặc điểm nghệ thuật được ghi trong hồ sơ:</b> ${escapeHTML(artisticValue)}`);
    }
    if (!contentValue && !artisticValue && !summary) {
        parts.push('Hồ sơ hiện chưa có phần nội dung và nghệ thuật đủ để phân tích.');
    }
    if (hasStructuredStudySections(content)) {
        parts.push('<i>Phần nội dung trên được trích từ ghi chú học tập trong hồ sơ, không phải trích dẫn nguyên văn tác phẩm. Chưa có văn bản gốc để đối chiếu câu chữ.</i>');
    } else {
        parts.push('<i>Nhận định chỉ dựa trên thông tin và nội dung hiện có trong hồ sơ tác phẩm.</i>');
    }

    return {
        commentaryText: parts.join('<br><br>'),
        contentEvidence: Boolean(contentValue || summary),
        artisticEvidence: Boolean(artisticValue)
    };
}

function buildStructureAndFocusSection(work, ctx, poeticForm, focus) {
    const structure = ctx?.structure;
    const parts = [];
    const safeTitle = work?.title ? escapeHTML(String(work.title).trim()) : 'tác phẩm';
    const moods = normalizeFieldArray(work?.cam_xuc);
    const genres = normalizeFieldArray(work?.the_loai);
    const descClean = cleanPlainText(work?.desc || work?.description || '', 260);

    // 1. Trọng tâm theo câu hỏi hội thoại
    if (focus === 'title') {
        const metaBridge = [];
        if (genres.length) metaBridge.push(`thuộc thể loại ${escapeHTML(formatVietnameseList(genres))}`);
        if (moods.length) metaBridge.push(`mang âm hưởng ${escapeHTML(formatVietnameseList(moods))}`);
        parts.push(
            `<b>Về nhan đề "${safeTitle}":</b> Tên gọi này mở ra trục tiếp cận chính cho toàn văn bản`
            + `${metaBridge.length ? ` (${metaBridge.join(', ')})` : ''}. `
            + (descClean ? `${escapeHTML(descClean)} ` : '')
            + (ctx?.coreLine ? `Ý niệm ấy hội tụ rõ nét qua câu thơ trung tâm <i>"${escapeHTML(ctx.coreLine)}"</i>.` : '')
        );
    } else if (focus === 'opening' && structure?.openingLine) {
        const openingProsody = LiteraryEngine._analyzeProsody(structure.openingLine);
        const toneNote = openingProsody.rhythmType === 'gentle'
            ? 'nhiều thanh Bằng, mở giọng êm ả và lắng lại'
            : (openingProsody.rhythmType === 'intense'
                ? 'nhiều thanh Trắc, gợi thế dồn nén ngay từ những chữ đầu'
                : 'nhịp Bằng – Trắc đan xen cân đối');
        parts.push(
            `<b>Khởi mạch ở câu mở đầu:</b> Câu <i>"${escapeHTML(structure.openingLine)}"</i> `
            + `mang ${toneNote}, đặt nền không gian và tâm thế cho toàn bài.`
        );
    } else if (focus === 'ending' && structure?.closingLine) {
        const closingProsody = LiteraryEngine._analyzeProsody(structure.closingLine);
        const closeTone = closingProsody.rhythmType === 'gentle'
            ? 'nhịp Bằng ngân dài, khép bài bằng dư âm lắng đọng'
            : (closingProsody.rhythmType === 'intense'
                ? 'thanh Trắc dứt khoát, giữ lại điểm nhấn trăn trở khi khép lại'
                : 'sự quân bình Bằng – Trắc, tạo điểm dừng tự nhiên cho mạch cảm xúc');
        parts.push(
            `<b>Điểm kết của mạch thơ:</b> Câu cuối <i>"${escapeHTML(structure.closingLine)}"</i> `
            + `có ${closeTone}. `
            + (structure.openingLine && structure.openingLine !== structure.closingLine
                ? `Đặt đối sánh với câu mở <i>"${escapeHTML(structure.openingLine)}"</i>, ta thấy rõ độ dịch chuyển của tứ thơ từ khơi gợi ban đầu tới lắng kết ở phần cuối.`
                : '')
        );
    } else if (focus === 'stanza' && Array.isArray(structure?.stanzas) && structure.stanzas.length > 0) {
        const stanzaNotes = structure.stanzas.slice(0, 4).map(stanza => {
            const first = escapeHTML(stanza.firstLine);
            const toneLabel = stanza.prosody?.rhythmType === 'gentle'
                ? 'giọng Bằng êm'
                : (stanza.prosody?.rhythmType === 'intense' ? 'nhịp Trắc dồn' : 'nhịp cân bằng');
            return `• <b>Khổ/đoạn ${stanza.index}</b> (${stanza.lines.length} câu, ${toneLabel}): mở bằng <i>"${first}"</i>`
                + (stanza.lastLine && stanza.lastLine !== stanza.firstLine
                    ? ` và khép lại ở <i>"${escapeHTML(stanza.lastLine)}"</i>.`
                    : '.');
        });
        parts.push(`<b>Bóc tách theo từng khổ/đoạn:</b><br>${stanzaNotes.join('<br>')}`);
    } else if (focus === 'context') {
        const eraText = typeof work?.era === 'string' && work.era.trim() ? escapeHTML(work.era.trim()) : 'chưa ghi rõ niên đại';
        parts.push(
            `<b>Bối cảnh và không gian sáng tác:</b> Tác phẩm được đặt trong thời kỳ ${eraText}. `
            + (descClean ? `${escapeHTML(descClean)}` : '')
        );
    }

    // 2. Câu thơ trung tâm & Nhịp điệu (giữ ổn định hành vi nền)
    if (ctx && ctx.isValid) {
        parts.push(
            `Tác phẩm được phân tích dựa trên câu thơ trung tâm: `
            + `<i>"${escapeHTML(ctx.coreLine)}"</i> (nằm ở ${escapeHTML(ctx.context.positionText)}). `
        );

        if (ctx.prosody.rhythmType === 'gentle') {
            parts.push('Nhịp thơ mang nhiều thanh Bằng, tạo cảm giác êm đềm, tĩnh tại.');
        } else if (ctx.prosody.rhythmType === 'intense') {
            parts.push('Nhịp thơ dồn dập với nhiều thanh Trắc, thể hiện những cảm xúc mãnh liệt, trăn trở.');
        } else {
            parts.push('Sự đan xen hài hòa giữa Bằng và Trắc tạo nên một nhạc điệu uyển chuyển.');
        }

        // 3. Kiểm chứng thi luật toàn bài
        if (poeticForm && poeticForm.meter !== 'unknown') {
            if (poeticForm.isConfirmedCompliant) {
                parts.push(`Khảo sát toàn bộ ${poeticForm.lineCount} dòng cho thấy thể <b>${escapeHTML(poeticForm.name)}</b> khớp đồng bộ về số tiếng, thanh luật và chuỗi vần.`);
            } else if (poeticForm.confidence === 'partial' || poeticForm.confidence === 'unconfirmed') {
                const caveatText = poeticForm.caveats && poeticForm.caveats.length
                    ? ` (${escapeHTML(poeticForm.caveats[0])})`
                    : '';
                parts.push(`Nhận diện hình thức sơ bộ hướng về thể <b>${escapeHTML(poeticForm.name)}</b>, nhưng chưa đủ căn cứ khẳng định toàn bài tuân thủ trọn vẹn niêm luật${caveatText}.`);
            }
        }
    }

    // 4. Tổng hợp hình ảnh & thủ pháp nghệ thuật có căn cứ trực tiếp từ văn bản
    if (structure) {
        const aestheticDetails = [];
        if (structure.imagery?.length) {
            aestheticDetails.push(`hệ thống hình ảnh nổi bật (${structure.imagery.map(escapeHTML).join(', ')})`);
        }
        if (structure.repetitions?.length) {
            aestheticDetails.push(`phép điệp từ qua các chữ như ${structure.repetitions.slice(0, 2).map(r => `"${escapeHTML(r.word)}" (${r.lineCount} dòng)`).join(', ')}`);
        }
        if (structure.contrasts?.length) {
            aestheticDetails.push(`cặp tương phản ngữ nghĩa (${structure.contrasts.slice(0, 2).map(escapeHTML).join(', ')})`);
        }
        if (structure.rhetoricalQuestions?.length) {
            aestheticDetails.push(`câu hỏi tu từ <i>"${escapeHTML(structure.rhetoricalQuestions[0])}"</i>`);
        }

        if (aestheticDetails.length > 0) {
            parts.push(`<b>Bút pháp và hình ảnh trong văn bản:</b> Có thể nhận ra ${formatVietnameseList(aestheticDetails)}.`);
        }
    }

    return parts.join(' ');
}

/**
 * Phân tích một tác phẩm — trả về báo cáo đa chiều (KHÔNG chấm điểm).
 *
 * @param {Object} work - Object tác phẩm
 * @param {Object} options - Ngữ cảnh câu hỏi/trọng tâm phân tích tùy chọn
 * @returns {Object} { themes, commentaryText, evidence, strength }
 */
export async function analyzeWork(work = {}, options = {}) {
    if (!work || typeof work !== 'object' || Array.isArray(work)) {
        return {
            themes: [],
            commentaryText: FALLBACK.noData,
            evidence: {},
            strength: 'Yếu'
        };
    }

    const themes = normalizeFieldArray(work.the_loai);
    const focus = detectAnalysisFocus(options?.question || '', options);

    const contentText = typeof work.content === 'string' && work.content.trim()
        ? work.content
        : '';

    // When actual text exists, analyze that text alone. Titles, authors and
    // descriptions are metadata and must not be counted as poetic lines.
    // Không dùng nhan đề, tên tác giả hoặc mô tả metadata làm văn bản để
    // phân tích thi pháp. Chỉ nội dung thực của bản ghi mới là nguồn phân tích.
    const sourceText = contentText;

    if (!sourceText || sourceText.trim().length < 10) {
        return {
            themes,
            commentaryText: FALLBACK.noData,
            evidence: {},
            strength: 'Yếu'
        };
    }

    // Phân loại thể loại trước khi chọn phương pháp. Ghi chú học tập có cấu trúc
    // được đọc theo các mục nội dung/nghệ thuật, kể cả khi hồ sơ mô tả một bài thơ.
    if ((isKnownProseWork(work) && !isPoetryWork(work)) || hasStructuredStudySections(contentText)) {
        const prose = buildProseAnalysis(work);
        return {
            themes,
            commentaryText: prose.commentaryText,
            praiseCommentary: '',
            goiMoCommentary: '',
            poemReport: null,
            evidence: {
                focus,
                form: isPoetryWork(work) ? 'structured-poetry-notes' : 'prose',
                contentEvidence: prose.contentEvidence,
                artisticEvidence: prose.artisticEvidence
            },
            strength: prose.contentEvidence && prose.artisticEvidence ? 'Vừa' : 'Yếu'
        };
    }

    // Không mặc định tác phẩm chưa rõ thể loại là thơ. Khi metadata không đủ
    // để phân loại, từ chối áp dụng thi luật và các nhận định cảm xúc theo khuôn thơ.
    if (!isPoetryWork(work)) {
        const genreText = themes.length ? formatVietnameseList(themes) : 'chưa được ghi rõ';
        return {
            themes,
            commentaryText: `Hồ sơ ghi thể loại ${escapeHTML(genreText)}, nhưng chưa đủ căn cứ để chọn phương pháp phân tích phù hợp. Cần bổ sung metadata thể loại hoặc văn bản nguồn đã xác định.`,
            praiseCommentary: '',
            goiMoCommentary: '',
            poemReport: null,
            evidence: { focus, form: 'unknown', contentEvidence: false, artisticEvidence: false },
            strength: 'Yếu'
        };
    }

    let ctx = null;
    try {
        ctx = LiteraryEngine.analyzeContext(sourceText, work.title || '');
    } catch (err) {
        console.warn('[ANALYSIS] LiteraryEngine lỗi:', err);
        ctx = null;
    }

    // analyzeContext already returns poeticForm and structure for sourceText;
    // reuse those results instead of recomputing the same whole-text analysis.
    const poeticForm = ctx?.poeticForm || null;
    const poemReport = options?.includePoemReport === true
        ? LiteraryEngine.analyzePoemReport(sourceText, poeticForm)
        : null;

    let praise = null;
    let goiMo = null;
    const sentimentText = typeof work.content === 'string' && work.content.trim().length >= 10
        ? work.content
        : sourceText;

    const componentTarget = [work.id || work.title || 'untitled-work', focus].join('|');
    const runComponent = typeof options?.runCapabilityOnce === 'function'
        ? options.runCapabilityOnce
        : (_id, _method, _target, execute) => execute();

    try {
        praise = await runComponent('khuc-tan-thuong', 'analyze', componentTarget,
            () => KhucTanThuongCapability.analyze(sentimentText, work.title || '', { focus }));
    } catch (err) {
        console.warn('[ANALYSIS] KhucTanThuongCapability lỗi:', err);
        praise = { commentary: FALLBACK.praise, isValid: false, evidence: {} };
    }

    try {
        goiMo = await runComponent('goi-mo', 'analyze', componentTarget,
            () => GoiMoCapability.analyze(sentimentText, work.title || '', { focus }));
    } catch (err) {
        console.warn('[ANALYSIS] GoiMoCapability lỗi:', err);
        goiMo = { commentary: FALLBACK.goiMo, isValid: false, evidence: {} };
    }

    if (!praise || typeof praise.commentary !== 'string' || !praise.commentary.trim()) {
        praise = { commentary: FALLBACK.praise, isValid: false, evidence: {} };
    }
    if (!goiMo || typeof goiMo.commentary !== 'string' || !goiMo.commentary.trim()) {
        goiMo = { commentary: FALLBACK.goiMo, isValid: false, evidence: {} };
    }

    const structuralLead = buildStructureAndFocusSection(work, ctx, poeticForm, focus);
    let commentaryText = '';

    if (structuralLead) {
        commentaryText = `${structuralLead}<br><br><b>${LABELS.praise}:</b> ${praise.commentary}<br><br><b>${LABELS.goiMo}:</b> ${goiMo.commentary}`;
    } else {
        commentaryText = `<b>${LABELS.praise}:</b> ${praise.commentary}<br><br><b>${LABELS.goiMo}:</b> ${goiMo.commentary}`;
    }

    let strength = 'Vừa';
    if (ctx && ctx.isValid && ctx.prosody && ctx.prosody.total > 5) {
        strength = 'Mạnh';
    } else if (!ctx || !ctx.isValid) {
        strength = 'Yếu';
    }

    return {
        themes,
        commentaryText,
        praiseCommentary: praise.commentary,
        goiMoCommentary: goiMo.commentary,
        poemReport,
        evidence: {
            focus,
            context: ctx || {},
            poeticForm: poeticForm || {},
            structure: ctx?.structure || {},
            praise: praise.evidence || {},
            goiMo: goiMo.evidence || {}
        },
        strength
    };
}

export const AnalysisCapability = {
    /**
     * Phương thức phân tích — được gọi từ Mộc.
     *
     * @param {string|Object} input - ID, tên, hoặc object tác phẩm
     * @param {Object} options - Tùy chọn ngữ cảnh hội thoại (focus, question, understanding)
     * @returns {Promise<Object>} Kết quả chuẩn { answer, detail, source, meta }
     */
    async analyze(input, options = {}) {
        let work = null;

        if (typeof input === 'string') {
            work = {
                title: input,
                content: input
            };
        } else if (input && typeof input === 'object' && !Array.isArray(input)) {
            work = input;
        } else {
            return {
                answer: FALLBACK.noData,
                detail: '',
                source: 'analysis',
                meta: [],
                _raw: { themes: [], commentaryText: FALLBACK.noData, evidence: {}, strength: 'Yếu' }
            };
        }

        const result = await analyzeWork(work, options);

        return {
            answer: result.commentaryText,
            detail: `Mức độ nhận diện: ${result.strength}${result.evidence?.focus && result.evidence.focus !== 'general' ? ` · Trọng tâm: ${result.evidence.focus}` : ''}`,
            source: 'analysis',
            meta: [],
            _raw: result
        };
    }
};

AnalysisCapability.capabilityInfo = {
    key: 'analysis',
    name: 'Phân Tích AI',
    description: 'Chuyên trách Đọc hiểu văn bản, Tìm chủ đề, Biểu tượng (không chấm điểm).',

    capabilities: {
        'analyze-work': 'analyze'
    },

    canRead: ['work', 'author', 'symbol', 'allusion', 'term'],
    canDelegate: ['poetics', 'literature', 'khuc-tan-thuong', 'goi-mo'],

    intentPatterns: {
        'analyze-work': [
            'phan tich', 'binh giang', 'cam nhan',
            'danh gia', 'binh luan', 'mo xe',
            'doc hieu', 'tim chu de'
        ]
    }
};
