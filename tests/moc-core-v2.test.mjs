import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeMocCore, LanguageEngine, EvidenceEngine, MOC_CORE_VERSION } from '../js/runtime/moc-core.js';
import { OutputAI } from '../js/ai/output-ai.js';

const sample = (id,title,fields={}) => ({
    id,title,type:'tinh-hoa',data:{title,desc:'Mô tả có căn cứ trong hồ sơ.',...fields}
});

test('Mộc v2 classifies Vietnamese literary concepts and extracts compound terms', () => {
    const result=LanguageEngine.understand('Phân tích thi pháp và bút pháp tả cảnh ngụ tình.');
    assert.equal(result.intent,'poetics');
    assert.ok(result.compounds.includes('thi phap'));
    assert.ok(result.compounds.includes('ta canh ngu tinh'));
});

test('Evidence selection excludes records with no lexical or contextual support', () => {
    const result=EvidenceEngine.select([
        sample('a','Truyện Kiều'),
        sample('b','Chinh phụ ngâm'),
        sample('c','Sóng')
    ],LanguageEngine.understand('Truyện Kiều'));
    assert.deepEqual(result.map(item=>item.id),['a']);
});

test('Mộc exposes only explicit relation fields in comparison results', () => {
    const result=new NativeMocCore().answer('So sánh Truyện A và Truyện B',[
        sample('work-a','Truyện A',{author:'Tác giả X',authorshipStatus:'verified',era:'Thế kỷ XIX',the_loai:['Truyện thơ']}),
        sample('work-b','Truyện B',{author:'Tác giả X',authorshipStatus:'verified',era:'Thế kỷ XIX',the_loai:['Truyện thơ']})
    ]);
    assert.equal(result.source,'moc-native-grounded');
    assert.match(result.answer,/Cùng tên tác giả được ghi/);
    assert.match(result.answer,/Thể loại cùng được ghi/);
    assert.ok(result.skillProfile.specialtySkills.includes('so-sanh-theo-tieu-chi'));
});

test('Mộc carries prior entity context into its internal interpretation without treating it as evidence', () => {
    const result=new NativeMocCore().answer('Ý nghĩa nhan đề của tác phẩm này?',[
        sample('work-a','Truyện A')
    ],{targetEntity:{id:'work-a',name:'Truyện A'},conversationContext:'Câu hỏi tiếp nối.'});
    assert.equal(result.internalContext.contextEntityId,'work-a');
    assert.equal(result.contextEntityId,'work-a');
    assert.equal(result.contextEntityGroup,'tinh-hoa');
    assert.equal(result.internalContext.hasConversationContext,true);
    assert.deepEqual(result.evidenceIds,['work-a']);
    assert.equal(result.engine,MOC_CORE_VERSION);
});

test('Native Mộc exposes retrieved source text for output quote verification', () => {
    const sourceText = 'Dòng sông lặng lẽ trôi qua miền ký ức.';
    const result = new NativeMocCore().answer('Truyện A', [
        sample('work-a', 'Truyện A', { content: sourceText, rightsStatus: 'public_domain' })
    ]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.ok(result.evidenceText.includes(sourceText));
    const supported = OutputAI.validateAnswerForDisplay('Ta tự hỏi: “Dòng sông lặng lẽ trôi qua miền ký ức.”', result.evidenceText);
    const unsupported = OutputAI.validateAnswerForDisplay('Ta tự hỏi: “Một câu không có trong văn bản.”', result.evidenceText);
    assert.equal(supported.valid, true);
    assert.equal(unsupported.valid, false);
});


test('Evidence selection matches whole normalized tokens, not substrings inside other words', () => {
    const result = EvidenceEngine.select([
        sample('khoa', 'Khoa học'),
        sample('hoa', 'Hoa sen')
    ], LanguageEngine.understand('hoa'));
    assert.deepEqual(result.map(item => item.id), ['hoa']);
});


test('Native Mộc includes recorded HTTPS source references in grounded answers without accepting unsafe URLs', () => {
    const result = new NativeMocCore().answer('Nguồn nào xác nhận thông tin về Truyện A?', [
        sample('work-a', 'Truyện A', {
            sourceReferences: ['https://example.org/source', 'javascript:alert(1)', 'http://insecure.example/source'],
            referenceStatus: 'verified'
        })
    ]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.match(result.answer, /Nguồn tham khảo được ghi trong hồ sơ/);
    assert.match(result.answer, /https:\/\/example\.org\/source/);
    assert.match(result.answer, /trạng thái ghi trong hồ sơ: verified/);
    assert.doesNotMatch(result.answer, /javascript:|http:\/\/insecure\.example/);
});

test('Mộc does not claim a shared era when one compared record has no era metadata', () => {
    const result = new NativeMocCore().answer('So sánh Truyện A và Truyện B', [
        sample('work-a', 'Truyện A', { era: 'Thế kỷ XIX' }),
        sample('work-b', 'Truyện B', {})
    ]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.doesNotMatch(result.answer, /Cùng thời kỳ được ghi/);
    assert.match(result.answer, /chưa đủ để kết luận điểm chung về nội dung hoặc phong cách/);
});


test('Native Mộc blocks restricted and unknown source text and never prints internal IDs', () => {
    const protectedText = 'Một câu thơ có nội dung được bảo vệ không thể xuất nguyên văn.';
    for (const rightsStatus of ['restricted', undefined]) {
        const result = new NativeMocCore().answer('Phân tích Truyện A', [
            sample('private-work-id', 'Truyện A', {
                content: protectedText,
                summary: 'Tóm tắt lấy trực tiếp từ nội dung nguồn.',
                rightsStatus,
                file: 'data/private/work-a.json',
                sourcePath: 'data/private/work-a.json'
            })
        ]);
        assert.equal(result.source, 'moc-native-grounded');
        assert.doesNotMatch(result.answer, /private-work-id/);
        assert.doesNotMatch(result.answer, /Một câu thơ có nội dung được bảo vệ/);
        assert.doesNotMatch(result.answer, /Tóm tắt lấy trực tiếp/);
        assert.equal(result.evidenceText, '');
        assert.equal(result.meta[0].sourcePath, undefined);
        assert.equal(result.meta[0].file, undefined);
    }
});

test('Native Mộc permits explicit public-domain source text but not IDs or paths', () => {
    const sourceText = 'Dòng sông đã lặng yên trong ánh trăng.';
    const result = new NativeMocCore().answer('Phân tích Truyện A', [
        sample('private-work-id', 'Truyện A', {
            content: sourceText,
            rightsStatus: 'public_domain',
            sourcePath: 'data/private/work-a.json'
        })
    ]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.ok(result.answer.includes(sourceText));
    assert.ok(result.evidenceText.includes(sourceText));
    assert.doesNotMatch(result.answer, /private-work-id/);
    assert.equal(result.meta[0].sourcePath, undefined);
});

test('Native Mộc does not infer export rights from a rights note or license-shaped metadata', () => {
    const sourceText = 'Văn bản này chưa có trạng thái quyền được xác minh.';
    const result = new NativeMocCore().answer('Phân tích Truyện A', [
        sample('work-a', 'Truyện A', {
            content: sourceText,
            rightsNote: 'Public domain',
            license: 'CC-BY',
            sourcePath: 'data/work-a.json'
        })
    ]);
    assert.doesNotMatch(result.answer, /Văn bản này chưa có trạng thái quyền/);
    assert.equal(result.evidenceText, '');
});

test('Native Mộc normalizes permission_granted as authorized', () => {
    const sourceText = 'Văn bản có quyền sử dụng được xác nhận.';
    const result = new NativeMocCore().answer('Phân tích Truyện A', [
        sample('work-a', 'Truyện A', { content: sourceText, rightsStatus: 'permission_granted' })
    ]);
    assert.ok(result.answer.includes(sourceText));
    assert.ok(result.evidenceText.includes(sourceText));
});
