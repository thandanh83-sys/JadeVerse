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

test('MemoryEngine resolves author-work follow-ups from the remembered author', () => {
    withStorage(() => {
        MemoryEngine.saveTurn('Nguyễn Du', {
            answer: 'Hồ sơ tác giả Nguyễn Du.',
            meta: [{ id: 'tac-gia-nguyen-du', title: 'Nguyễn Du' }]
        });
        const context = MemoryEngine.resolveContext('đã viết nhưng tác phẩm nào');
        assert.equal(context?.targetEntity, 'tac-gia-nguyen-du');
        assert.equal(context?.isFollowUp, true);
    });
});

test('MemoryEngine keeps the focal author when response evidence contains works', () => {
    withStorage(() => {
        MemoryEngine.saveTurn('đã viết nhưng tác phẩm nào', {
            answer: 'Theo hồ sơ hiện có, các mục liên quan đến Nguyễn Du gồm Truyện Kiều.',
            meta: [{ id: 'truyen-kieu', title: 'Truyện Kiều' }]
        }, {
            targetEntity: { id: 'tac-gia-nguyen-du', group: 'ky-tai', name: 'Nguyễn Du' }
        });
        const data = MemoryEngine.getData();
        assert.equal(data.history[0].targetEntity, 'tac-gia-nguyen-du');
        assert.equal(data.history[0].entities[0], 'tac-gia-nguyen-du');
        assert.equal(MemoryEngine.resolveContext('Tác giả này sinh năm bao nhiêu?')?.targetEntity, 'tac-gia-nguyen-du');
    });
});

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



test('MemoryEngine prefers a typed focal work when answer evidence contains related works', () => {
    withStorage(() => {
        MemoryEngine.saveTurn('Nguồn nào xác nhận thông tin về Truyện Kiều?', {
            answer: 'Truyện Kiều có các bản ghi liên quan.',
            meta: [
                { id: 'truyen-kieu', title: 'Truyện Kiều' },
                { id: 'luc-van-tien', title: 'Lục Vân Tiên' },
                { id: 'tac-gia-nguyen-du', title: 'Nguyễn Du' }
            ]
        }, {
            targetEntity: { id: 'truyen-kieu', group: 'tinh-hoa', name: 'Truyện Kiều' }
        });

        const saved = MemoryEngine.getData().history[0];
        assert.equal(saved.targetEntity, 'truyen-kieu');
        assert.equal(saved.targetEntityGroup, 'tinh-hoa');
        assert.equal(
            MemoryEngine.resolveContext('Tác phẩm này thuộc thể loại nào?')?.targetEntity,
            'truyen-kieu'
        );
    });
});



test('MemoryEngine persists the focal entity exposed by Native Mộc Core', () => {
    withStorage(() => {
        MemoryEngine.saveTurn('Phân tích Truyện Kiều', {
            answer: 'Phân tích dựa trên hồ sơ Truyện Kiều.',
            contextEntityId: 'truyen-kieu',
            contextEntityGroup: 'tinh-hoa',
            meta: [
                { id: 'truyen-kieu', title: 'Truyện Kiều' },
                { id: 'luc-van-tien', title: 'Lục Vân Tiên' },
                { id: 'tac-gia-nguyen-du', title: 'Nguyễn Du' }
            ]
        });

        assert.equal(
            MemoryEngine.resolveContext('Tác phẩm này thuộc thể loại nào?')?.targetEntity,
            'truyen-kieu'
        );
    });
});

test('MemoryEngine refuses to bind an explicit work follow-up to an author-only turn', () => {
    withStorage(() => {
        MemoryEngine.saveTurn('Nguồn nào xác nhận thông tin về Truyện Kiều?', {
            answer: 'Bản ghi tác giả liên quan.',
            meta: [
                { id: 'tac-gia-aesop', title: 'Aesop' },
                { id: 'tac-gia-lao-tu', title: 'Lão Tử' },
                { id: 'tac-gia-nguyen-du', title: 'Nguyễn Du' }
            ]
        }, {
            targetEntity: { id: 'tac-gia-nguyen-du', group: 'ky-tai', name: 'Nguyễn Du' }
        });
        assert.equal(MemoryEngine.resolveContext('Tác phẩm này thuộc thể loại nào?'), null);
    });
});

test('MemoryEngine refuses to bind an explicit author follow-up to a work-only turn', () => {
    withStorage(() => {
        MemoryEngine.saveTurn('Phân tích Truyện Kiều', {
            answer: 'Phân tích tác phẩm.',
            meta: [{ id: 'truyen-kieu', title: 'Truyện Kiều' }]
        });
        assert.equal(MemoryEngine.resolveContext('Tác giả này sinh năm bao nhiêu?'), null);
    });
});

test('MemoryEngine migrates the original array-only browser memory into v2', () => {
    withStorage(() => {
        localStorage.setItem('vandao_ai_memory', JSON.stringify([{
            query: 'Nguyễn Du',
            answer: 'Hồ sơ tác giả Nguyễn Du.',
            entities: ['tac-gia-nguyen-du'],
            timestamp: 1730000000000
        }]));

        const data = MemoryEngine.getData();
        assert.equal(data.history.length, 1);
        assert.equal(data.history[0].targetEntity, 'tac-gia-nguyen-du');
        assert.equal(data.history[0].targetEntityGroup, null);
        assert.equal(MemoryEngine.resolveContext('ông ấy sinh năm bao nhiêu?')?.targetEntity, 'tac-gia-nguyen-du');
        assert.equal(localStorage.getItem('vandao_ai_memory'), null);
        assert.ok(localStorage.getItem('vandao_memory_v2'));
    });
});

test('MemoryEngine preserves legacy history but refuses ambiguous first-entity fallback', () => {
    withStorage(() => {
        localStorage.setItem('vandao_ai_memory', JSON.stringify([{
            query: 'Các bản ghi liên quan',
            answer: 'Có nhiều kết quả.',
            entities: ['work-a', 'work-b'],
            timestamp: 1730000000000
        }]));

        const data = MemoryEngine.getData();
        assert.equal(data.history[0].targetEntity, null);
        assert.equal(data.history[0].entities.length, 2);
        assert.equal(MemoryEngine.resolveContext('Nó có đặc điểm gì?'), null);
    });
});

test('MemoryEngine does not discard legacy storage when migration write fails', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const values = new Map([['vandao_ai_memory', JSON.stringify([{
        query: 'Bài thơ A', answer: 'Thông tin', entities: ['work-a'], timestamp: 1730000000000
    }])]]);
    Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
            getItem: key => values.has(key) ? values.get(key) : null,
            setItem: () => { throw new Error('quota exceeded'); },
            removeItem: key => values.delete(key)
        }
    });
    try {
        assert.equal(MemoryEngine.getData().history[0].targetEntity, 'work-a');
        assert.ok(localStorage.getItem('vandao_ai_memory'), 'legacy copy must survive failed migration write');
    } finally {
        if (original) Object.defineProperty(globalThis, 'localStorage', original);
        else delete globalThis.localStorage;
    }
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


test('MemoryEngine clear removes both v2 data and a retained legacy backup', () => {
    withStorage(() => {
        localStorage.setItem('vandao_memory_v2', JSON.stringify({
            history: [{ query: 'V2 turn', answer: 'V2 answer', entities: ['work-v2'] }],
            lessons: [],
            gaps: []
        }));
        localStorage.setItem('vandao_ai_memory', JSON.stringify([{
            query: 'Legacy turn', answer: 'Legacy answer',
            entities: ['work-legacy'], timestamp: 1730000000000
        }]));

        assert.equal(MemoryEngine.clear(), true);
        assert.equal(localStorage.getItem('vandao_memory_v2'), null);
        assert.equal(localStorage.getItem('vandao_ai_memory'), null);
        assert.deepEqual(MemoryEngine.getData(), { history: [], lessons: [], gaps: [] });
    });
});

test('MemoryEngine recovers a valid legacy backup when the v2 value is malformed', () => {
    withStorage(() => {
        localStorage.setItem('vandao_memory_v2', '{malformed-json');
        localStorage.setItem('vandao_ai_memory', JSON.stringify([{
            query: 'Nguyễn Du', answer: 'Hồ sơ tác giả Nguyễn Du.',
            entities: ['tac-gia-nguyen-du'], timestamp: 1730000000000
        }]));

        const data = MemoryEngine.getData();
        assert.equal(data.history.length, 1);
        assert.equal(data.history[0].targetEntity, 'tac-gia-nguyen-du');
        assert.ok(localStorage.getItem('vandao_memory_v2'));
        assert.equal(localStorage.getItem('vandao_ai_memory'), null);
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

test('DialogueEngine avoids scripted intros and suppresses error follow-ups', () => {
    const intro = DialogueEngine.generateIntro('moc-native-grounded', true);
    assert.equal(intro, '');
    assert.equal(DialogueEngine.generateFollowUp({source:'error',answer:''}), '');
});

test('LiteraryEngine recognizes syllabic meter patterns and labels tone checks as preliminary', () => {
    const text = 'Trăm năm trong cõi người ta\nChữ tài chữ mệnh khéo là ghét nhau';
    assert.equal(LiteraryEngine.detectPoeticMeter(text).meter, 'luc-bat');
    const tone = LiteraryEngine.analyzeToneRule('Trăm năm trong cõi người ta');
    assert.equal(tone.pattern.split('-').length, 3);
    assert.match(tone.explanation, /cần xét thêm|không thể/i);
});

test('LiteraryEngine poem report shares its Vietnamese tone and rhyme rules with full-text validation', () => {
    const text = 'Trăm năm trong cõi người ta\nChữ tài chữ mệnh khéo là ghét nhau';
    const validation = LiteraryEngine.validatePoeticForm(text);
    const report = LiteraryEngine.analyzePoemReport(text, validation);
    assert.equal(report.bangTrac.length, 2);
    assert.equal(report.bangTrac[0].count, 6);
    assert.equal(report.bangTrac[1].count, 8);
    assert.equal(report.bangTrac[0].pattern.split(' - ').length, 6);
    assert.equal(report.form.form, validation.name);
    assert.equal(report.form.confidence, validation.confidence);
    assert.ok(Array.isArray(report.rhymes.details.chan));
});

test('MemoryEngine keeps a rolling window of 10 turns and evicts turn 1 on turn 11', () => {
    withStorage(() => {
        for (let index = 1; index <= 10; index++) {
            assert.equal(MemoryEngine.saveTurn(`Lượt ${index}`, {
                answer: `Trả lời ${index}`,
                meta: [{ id: `work-${index}` }]
            }), true);
        }
        let history = MemoryEngine.getData().history;
        assert.equal(history.length, 10, 'Phải lưu đủ 10 lượt hội thoại');
        assert.equal(history[0].query, 'Lượt 1');
        assert.equal(history[9].query, 'Lượt 10');

        assert.equal(MemoryEngine.saveTurn('Lượt 11', {
            answer: 'Trả lời 11',
            meta: [{ id: 'work-11' }]
        }), true);
        history = MemoryEngine.getData().history;
        assert.equal(history.length, 10, 'Không được vượt quá 10 lượt');
        assert.equal(history[0].query, 'Lượt 2', 'Lượt 1 phải bị loại khi thêm lượt 11');
        assert.equal(history[9].query, 'Lượt 11');
        assert.equal(history.some(turn => turn.query === 'Lượt 1'), false);
    });
});
