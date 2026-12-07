import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryEngine } from '../js/ai/memory-engine.js';
import { MocAI } from '../js/ai/moc-master.js';
import { DialogueEngine } from '../js/ai/dialogue-engine.js';
import { LiteraryEngine } from '../js/ai/literary-engine.js';

function withStorage(run) {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const values = new Map();
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
            getItem: key => values.has(key) ? values.get(key) : null,
            setItem: (key, value) => values.set(key, String(value)),
            removeItem: key => values.delete(key)
        }
    });
    try { run(); }
    finally {
        if (original) Object.defineProperty(globalThis, 'localStorage', original);
        else delete globalThis.localStorage;
    }
}

test('MemoryEngine resolves author and work follow-ups from saved entity IDs', () => {
    withStorage(() => {
        MemoryEngine.saveTurn('Tác phẩm này của ai?', {answer:'Thông tin', meta:[
            {id:'quyen-truyen-kieu',title:'Truyện Kiều'},
            {id:'tac-gia-nguyen-du',title:'Nguyễn Du'}
        ]});
        const author = MemoryEngine.resolveContext('Tác giả này sinh năm bao nhiêu?');
        const work = MemoryEngine.resolveContext('Ý nghĩa nhan đề của tác phẩm này?');
        assert.equal(author.targetEntity, 'tac-gia-nguyen-du');
        assert.equal(author.isFollowUp, true);
        assert.equal(work.targetEntity, 'quyen-truyen-kieu');
    });
});

test('MemoryEngine and Mộc can clear only local conversation memory', () => {
    withStorage(() => {
        MemoryEngine.saveTurn('Câu hỏi cần xóa', {answer:'Câu trả lời',meta:[{id:'quyen-a'}]});
        MemoryEngine.learnLesson('Chủ đề', 'Bài học cục bộ');
        MemoryEngine.logKnowledgeGap('Khoảng trống tri thức');
        assert.equal(MemoryEngine.getData().history.length, 1);
        assert.equal(MemoryEngine.clear(), true);
        assert.deepEqual(MemoryEngine.getData(), {history:[],lessons:[],gaps:[]});
        assert.equal(MocAI.clearConversationMemory(), true);
    });
});

test('MemoryEngine excludes the current persisted turn when requested', () => {
    withStorage(() => {
        MemoryEngine.saveTurn('Câu hỏi thứ nhất', {answer:'A',meta:[{id:'tac-gia-a'}]});
        MemoryEngine.saveTurn('Câu hỏi thứ hai', {answer:'B',meta:[{id:'quyen-b'}]});
        const context = MemoryEngine.resolveContext('Ông ấy là ai?', {excludeLatest:true});
        assert.equal(context.targetEntity, 'tac-gia-a');
    });
});

test('DialogueEngine produces a contextual intro and suppresses error follow-ups', () => {
    const intro = DialogueEngine.generateIntro('moc-native-grounded', true);
    assert.match(intro, /đàm đạo|suy tưởng|chiêm nghiệm|mạch văn/i);
    assert.equal(DialogueEngine.generateFollowUp({source:'error',answer:''}), '');
});

test('LiteraryEngine recognizes syllabic meter patterns and labels tone checks as preliminary', () => {
    const text = 'Trăm năm trong cõi người ta\nChữ tài chữ mệnh khéo là ghét nhau';
    assert.equal(LiteraryEngine.detectPoeticMeter(text).meter, 'luc-bat');
    const tone = LiteraryEngine.analyzeToneRule('Trăm năm trong cõi người ta');
    assert.equal(tone.pattern.split('-').length, 3);
    assert.match(tone.explanation, /cần xét thêm|không thể/i);
});
