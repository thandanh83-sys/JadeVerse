import test from 'node:test';
import assert from 'node:assert/strict';

import { MocAI } from '../js/ai/moc-master.js';
import { MocCapabilityRegistry } from '../js/ai/capabilities/index.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';
import { InputIntegrityGuard } from '../js/ai/language-adaptation.js';
import { NativeMocCore } from '../js/runtime/moc-core.js';

const QUESTION_COUNT = 100_000;
const DISPATCH_COUNT = 1_000;
const PER_TEMPLATE = QUESTION_COUNT / 100;

const questionTemplates = [
    id => `Ai là tác giả của tác phẩm thử nghiệm số ${id}?`,
    id => `Tác giả của tác phẩm thử nghiệm số ${id} là ai?`,
    id => `Ai đã sáng tác tác phẩm thử nghiệm số ${id}?`,
    id => `Cho biết người viết tác phẩm thử nghiệm số ${id}.`,
    id => `Tên tác giả đứng sau tác phẩm thử nghiệm số ${id} là gì?`,
    id => `Tác phẩm thử nghiệm số ${id} do nhà văn nào viết?`,
    id => `Tôi muốn biết ai là người viết tác phẩm thử nghiệm số ${id}.`,
    id => `Tác giả nào tạo nên tác phẩm thử nghiệm số ${id}?`,
    id => `Có thể xác định tác giả của tác phẩm thử nghiệm số ${id} không?`,
    id => `Nguồn dữ liệu ghi nhận ai là tác giả tác phẩm thử nghiệm số ${id}?`,
    id => `Phân tích ý nghĩa hình ảnh trăng trong tác phẩm thử nghiệm số ${id} như thế nào?`,
    id => `Hãy phân tích chủ đề của tác phẩm thử nghiệm số ${id}.`,
    id => `Bình giảng giá trị nghệ thuật trong tác phẩm thử nghiệm số ${id}.`,
    id => `Em cảm nhận thế nào về tác phẩm thử nghiệm số ${id}?`,
    id => `Làm rõ tư tưởng chính mà tác phẩm thử nghiệm số ${id} thể hiện.`,
    id => `Phân tích cách tác giả xây dựng hình tượng trong tác phẩm thử nghiệm số ${id}.`,
    id => `Tác phẩm thử nghiệm số ${id} có những đặc sắc nghệ thuật nào?`,
    id => `Vì sao hình ảnh trung tâm trong tác phẩm thử nghiệm số ${id} có ý nghĩa?`,
    id => `Hãy đọc hiểu và phân tích nội dung tác phẩm thử nghiệm số ${id}.`,
    id => `Đánh giá chủ đề và cách biểu đạt của tác phẩm thử nghiệm số ${id}.`,
    id => `So sánh chủ đề và nghệ thuật của tác phẩm thử nghiệm số ${id} với tác phẩm số ${id + 1}.`,
    id => `Hai tác phẩm thử nghiệm số ${id} và ${id + 1} giống và khác nhau ở điểm nào?`,
    id => `Đặt tác phẩm số ${id} cạnh tác phẩm số ${id + 1} để so sánh.`,
    id => `Đối chiếu hình tượng nhân vật trong hai tác phẩm số ${id} và ${id + 1}.`,
    id => `So sánh phong cách nghệ thuật của hai tác phẩm số ${id} và ${id + 1}.`,
    id => `Nêu điểm tương đồng và khác biệt giữa tác phẩm số ${id} với số ${id + 1}.`,
    id => `Tác phẩm số ${id} khác tác phẩm số ${id + 1} như thế nào về chủ đề?`,
    id => `Hãy đối chiếu giá trị nội dung của hai tác phẩm số ${id} và ${id + 1}.`,
    id => `So sánh cách xây dựng nhân vật ở tác phẩm số ${id} và số ${id + 1}.`,
    id => `Từ hai tác phẩm số ${id} và ${id + 1}, hãy rút ra nhận xét chung.`,
    id => `Tác phẩm thử nghiệm số ${id} thuộc thể loại nào?`,
    id => `Thể loại của tác phẩm thử nghiệm số ${id} là gì?`,
    id => `Hãy xác định thể loại văn học của tác phẩm số ${id}.`,
    id => `Tác phẩm số ${id} được xếp vào thể loại văn học nào?`,
    id => `Có thể phân loại tác phẩm thử nghiệm số ${id} như thế nào?`,
    id => `Đây là truyện, thơ hay thể loại khác: tác phẩm số ${id}?`,
    id => `Nhận diện thể loại của tác phẩm thử nghiệm số ${id}.`,
    id => `Tác phẩm số ${id} mang đặc trưng thể loại gì?`,
    id => `Cho biết thể loại và dấu hiệu nhận diện của tác phẩm số ${id}.`,
    id => `Tác phẩm thử nghiệm số ${id} thuộc thể thơ hay thể văn nào?`,
    id => `Bối cảnh lịch sử của tác phẩm thử nghiệm số ${id} là gì?`,
    id => `Tác phẩm số ${id} được sáng tác vào thời kỳ nào?`,
    id => `Tác phẩm thử nghiệm số ${id} ra đời trong triều đại nào?`,
    id => `Văn cảnh lịch sử nào chi phối tác phẩm số ${id}?`,
    id => `Tác phẩm số ${id} phản ánh xã hội ở giai đoạn lịch sử nào?`,
    id => `Nhà văn của tác phẩm số ${id} sống vào thời đại nào?`,
    id => `Hãy tìm hiểu bối cảnh ra đời của tác phẩm thử nghiệm số ${id}.`,
    id => `Tác phẩm số ${id} thuộc văn học thế kỷ nào?`,
    id => `Những sự kiện lịch sử nào liên quan đến tác phẩm số ${id}?`,
    id => `Tác phẩm thử nghiệm số ${id} được viết trong hoàn cảnh lịch sử nào?`,
    id => `Dịch tác phẩm thử nghiệm số ${id} sang tiếng Anh.`,
    id => `Hãy chuyển ngữ tác phẩm số ${id} sang tiếng Anh.`,
    id => `Tôi muốn có bản dịch tiếng Anh của tác phẩm số ${id}.`,
    id => `Translate tác phẩm thử nghiệm số ${id} sang tiếng Anh.`,
    id => `Chuyển tác phẩm số ${id} từ tiếng Việt sang tiếng Anh.`,
    id => `Có thể dịch tác phẩm số ${id} sang tiếng Anh không?`,
    id => `Dịch nội dung tác phẩm thử nghiệm số ${id} sang tiếng Pháp.`,
    id => `Hãy dịch tác phẩm số ${id} sang tiếng Việt hiện đại.`,
    id => `Tạo bản chuyển ngữ cho tác phẩm thử nghiệm số ${id}.`,
    id => `Tôi cần dịch tác phẩm số ${id} sang một ngôn ngữ khác.`,
    id => `Tìm tác phẩm có chủ đề mùa thu, mã câu hỏi ${id}.`,
    id => `Liệt kê các tác phẩm văn học liên quan đến mùa thu, mã ${id}.`,
    id => `Có những bài thơ nào viết về quê hương, mã ${id}?`,
    id => `Tìm giúp tôi tác phẩm nói về tình mẫu tử, mã ${id}.`,
    id => `Gợi ý tác phẩm có hình ảnh dòng sông, mã ${id}.`,
    id => `Tra cứu tác phẩm mang chủ đề chiến tranh, mã ${id}.`,
    id => `Tìm các tác phẩm cùng chủ đề thiên nhiên, mã ${id}.`,
    id => `Cho tôi xem danh mục tác phẩm về tình yêu, mã ${id}.`,
    id => `Có tác phẩm nào nói về người nông dân, mã ${id}?`,
    id => `Tìm trong tàng thư tác phẩm có hình tượng người lính, mã ${id}.`,
    id => `Tóm tắt nội dung tác phẩm thử nghiệm số ${id}.`,
    id => `Nội dung chính của tác phẩm số ${id} là gì?`,
    id => `Hãy kể lại ngắn gọn tác phẩm thử nghiệm số ${id}.`,
    id => `Tóm lược diễn biến và chủ đề của tác phẩm số ${id}.`,
    id => `Tác phẩm số ${id} nói về điều gì?`,
    id => `Trình bày cốt truyện của tác phẩm thử nghiệm số ${id}.`,
    id => `Cho biết những sự việc chính trong tác phẩm số ${id}.`,
    id => `Hãy tóm tắt tác phẩm số ${id} theo các ý chính.`,
    id => `Tóm tắt ngắn gọn để tôi dễ hiểu tác phẩm số ${id}.`,
    id => `Nêu nội dung cốt lõi của tác phẩm thử nghiệm số ${id}.`,
    id => `Hình ảnh trăng trong tác phẩm thử nghiệm số ${id} có ý nghĩa gì?`,
    id => `Giải thích biểu tượng dòng sông trong tác phẩm số ${id}.`,
    id => `Điển tích được nhắc đến trong tác phẩm số ${id} có nguồn gốc từ đâu?`,
    id => `Hãy giải nghĩa hình tượng người lữ khách trong tác phẩm số ${id}.`,
    id => `Thuật ngữ nghệ thuật trong tác phẩm số ${id} được hiểu thế nào?`,
    id => `Phân tích ý nghĩa biểu tượng mùa xuân ở tác phẩm số ${id}.`,
    id => `Hình ảnh cánh chim trong tác phẩm số ${id} tượng trưng cho điều gì?`,
    id => `Giải thích điển cố xuất hiện trong tác phẩm thử nghiệm số ${id}.`,
    id => `Từ ngữ cổ trong tác phẩm số ${id} có nghĩa là gì?`,
    id => `Những biểu tượng nổi bật trong tác phẩm số ${id} là gì?`,
    id => `Phân tích và so sánh giá trị nghệ thuật, sau đó rút ra nhận xét về tác phẩm thử nghiệm số ${id}.`,
    id => `Tìm tác giả, tóm tắt nội dung và phân tích chủ đề của tác phẩm số ${id}.`,
    id => `Xác định thể loại, bối cảnh lịch sử rồi giải thích hình tượng chính trong tác phẩm số ${id}.`,
    id => `Phân tích tác phẩm số ${id} từ góc độ lịch sử, xã hội và tâm lý.`,
    id => `Nêu nội dung, nghệ thuật và giá trị tư tưởng của tác phẩm số ${id}, sau đó kết luận.`,
    id => `So sánh nhân vật, chủ đề và cách kể chuyện của tác phẩm số ${id} với tác phẩm số ${id + 1}.`,
    id => `Tìm nguồn dữ liệu, kiểm tra tác giả rồi phân tích tác phẩm số ${id}.`,
    id => `Giải thích biểu tượng trong tác phẩm số ${id}, liên hệ bối cảnh và rút ra nhận xét.`,
    id => `Tóm tắt tác phẩm số ${id}, phân tích nhân vật và chỉ ra thông điệp chính.`,
    id => `Đối chiếu hai cách giải thích tác phẩm số ${id}, nêu bằng chứng và kết luận.`
];

function buildQuestion(templateIndex, id) {
    return questionTemplates[templateIndex](id);
}

test('Mộc giữ ổn định đầu vào và phân tích 100.000 câu hỏi tiếng Việt khác nhau', {
    timeout: 300_000
}, () => {
    assert.equal(questionTemplates.length, 100, 'Ma trận phải có 100 mẫu ngữ nghĩa');
    const intentCounts = new Map();
    const seen = new Set();
    let processed = 0;
    let parserCases = 0;

    for (let templateIndex = 0; templateIndex < questionTemplates.length; templateIndex += 1) {
        for (let id = 0; id < PER_TEMPLATE; id += 1) {
            const questionId = templateIndex * PER_TEMPLATE + id + 1;
            const question = buildQuestion(templateIndex, questionId);
            assert.equal(seen.has(question), false, `Câu hỏi bị trùng: ${question}`);
            seen.add(question);

            const envelope = InputIntegrityGuard.create(question, question, question);
            assert.equal(envelope.raw, question, `Input guard làm thay đổi câu ${questionId}`);
            assert.equal(InputIntegrityGuard.validate(envelope, question).valid, true,
                `Input guard từ chối câu ${questionId}`);

            // Full semantic parsing is run on a deterministic 10% stratified sample.
            // Every one of the 100,000 distinct questions still traverses input integrity.
            if (questionId % 10 === 0) {
                const parsed = SmartInputParser.parse(question);
                assert.equal(typeof parsed.intent, 'string', `Thiếu intent tại câu ${questionId}`);
                assert.equal(typeof parsed.normalized, 'string', `Thiếu normalized tại câu ${questionId}`);
                assert.equal(parsed.inputEnvelope?.raw, question, `Mất input gốc tại câu ${questionId}`);
                assert.equal(parsed.preservedText, question, `Biến đổi nội dung gốc tại câu ${questionId}`);
                assert.equal(parsed.understanding?.preservedText, question,
                    `InputUnderstanding làm thay đổi câu ${questionId}`);
                assert.equal(typeof parsed.understanding?.intent, 'string',
                    `Không phân loại được câu ${questionId}`);
                intentCounts.set(parsed.intent, (intentCounts.get(parsed.intent) || 0) + 1);
                parserCases += 1;
            }
            processed += 1;
        }
    }

    assert.equal(processed, QUESTION_COUNT);
    assert.equal(parserCases, QUESTION_COUNT / 10);
    assert.equal(seen.size, QUESTION_COUNT);
    assert.ok(intentCounts.size >= 5,
        `Bộ câu hỏi chưa phủ đủ kiểu ý định: ${[...intentCounts.keys()].join(', ')}`);

    const registry = MocCapabilityRegistry.validate();
    assert.equal(registry.invalid.length, 0, JSON.stringify(registry.reasons));
    for (const capabilityId of MocCapabilityRegistry.getAllCapabilityIds()) {
        const info = MocCapabilityRegistry.getCapabilityInfo(capabilityId);
        assert.ok(info && Object.keys(info.methods).length > 0,
            `Năng lực ${capabilityId} không khai báo phương thức`);
    }

    console.log('[MOC-100K] input cases:', processed);
    console.log('[MOC-100K] unique questions:', seen.size);
    console.log('[MOC-100K] full parser cases:', parserCases);
    console.log('[MOC-100K] intent distribution:', Object.fromEntries(intentCounts));
    console.log('[MOC-100K] registered specialist capabilities:', registry.totalCapabilities);
});

test('Mộc hoàn tất 1.000 lượt dispatch thực tế ở nhiều nhóm ý định và độ khó', {
    timeout: 300_000
}, async () => {
    const scenarios = [
        {
            name: 'greeting',
            build: id => `Xin chào Mộc, đây là lượt kiểm thử ${id}.`,
            expectedSource: 'dialogue-social'
        },
        {
            name: 'help',
            build: id => `Tôi không hiểu bài thơ này, hãy chỉ cho tôi cách đọc từng bước, mã ${id}.`,
            expectedSource: 'dialogue-empathy'
        },
        {
            name: 'out-of-domain',
            build: id => `Giải thích phương trình bậc hai x² + ${id % 97}x + 1 = 0, mã ${id}.`,
            expectedSource: 'out-of-domain'
        },
        {
            name: 'creative-boundary',
            build: id => `Hãy sáng tác một bài thơ mới về mùa thu, mã ${id}.`,
            expectedSource: 'creative-boundary'
        },
        {
            name: 'emotional-share',
            build: id => `Điều đó khiến tôi buồn và bâng khuâng, mã ${id}.`,
            expectedSource: 'dialogue-empathy'
        }
    ];

    const counts = Object.create(null);
    for (const scenario of scenarios) {
        for (let id = 1; id <= DISPATCH_COUNT / scenarios.length; id += 1) {
            const question = scenario.build(id);
            const result = await MocAI.dispatch(question);
            assert.equal(typeof result?.answer, 'string',
                `Mộc không trả về answer cho ${scenario.name} #${id}`);
            assert.ok(result.answer.trim().length > 0,
                `Mộc trả lời rỗng cho ${scenario.name} #${id}`);
            assert.equal(result.source, scenario.expectedSource,
                `Sai tuyến xử lý cho ${scenario.name} #${id}: ${result.source}`);
            assert.ok(result.source !== 'error', `Lỗi điều phối tại ${scenario.name} #${id}`);
            counts[scenario.name] = (counts[scenario.name] || 0) + 1;
        }
    }

    assert.equal(Object.values(counts).reduce((sum, count) => sum + count, 0), DISPATCH_COUNT);
    console.log('[MOC-100K] full dispatch cases:', DISPATCH_COUNT);
    console.log('[MOC-100K] dispatch distribution:', counts);
});


test('Mộc đối chiếu 1.000 đầu ra với đúng tác phẩm và ID bằng chứng từ đầu vào', {
    timeout: 300_000
}, () => {
    const core = new NativeMocCore();
    let verified = 0;

    for (let id = 1; id <= 1_000; id += 1) {
        const title = `Tác phẩm văn học kiểm thử ${id}`;
        const recordId = `literary-work-${id}`;
        const question = `Nội dung tác phẩm ${title} là gì?`;
        const distractorTitle = `Tác phẩm không liên quan ${id}`;
        const result = core.answer(question, [{
            id: recordId,
            title,
            type: 'tinh-hoa',
            content: `Văn bản nguồn của ${title}.`,
            data: {
                title,
                author: `Tác giả kiểm thử ${id}`,
                desc: `Nội dung có căn cứ của ${title}.`,
                the_loai: ['Văn học'],
                authorshipStatus: 'verified'
            }
        }, {
            id: `distractor-${id}`,
            title: distractorTitle,
            type: 'tinh-hoa',
            content: `Văn bản không liên quan ${distractorTitle}.`,
            data: { title: distractorTitle, desc: 'Dữ liệu nhiễu không được chọn.' }
        }]);

        assert.equal(result.source, 'moc-native-grounded',
            `Sai trạng thái xử lý ở lượt ${id}: ${result.source}`);
        assert.ok(result.answer.includes(title),
            `Đầu ra không nhắc đúng tác phẩm đầu vào ở lượt ${id}`);
        assert.ok(result.answer.includes(`[${recordId}]`),
            `Đầu ra thiếu ID bằng chứng đúng ở lượt ${id}`);
        assert.ok(!result.answer.includes(distractorTitle),
            `Đầu ra bị lẫn tác phẩm nhiễu ở lượt ${id}`);
        assert.deepEqual(result.evidenceIds, [recordId],
            `ID bằng chứng không khớp đầu vào ở lượt ${id}`);
        assert.equal(result.meta.length, 1);
        assert.equal(result.meta[0].id, recordId);
        assert.equal(result.meta[0].title, title);
        verified += 1;
    }

    assert.equal(verified, 1_000);
    console.log('[MOC-OUTPUT-MATCH] grounded output cases:', verified);
});
