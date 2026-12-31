import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NativeMocCore } from '../js/runtime/moc-core.js';
import { RagEngine } from '../js/runtime/rag-engine.js';
import { buildStyledSystemPrompt, buildRagStylePrompt, filterStyledOutput } from '../js/ai/moc-style.js';
import { Identity, MOC_PERSONALITY, resolvePersonalityMode } from '../js/ai/identity.js';
import { DialogueEngine } from '../js/ai/dialogue-engine.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Native Mộc Core trả lời bằng dữ kiện và không cần mô hình', () => {
    const result = new NativeMocCore().answer('Giới thiệu tác giả này', [{
        id: 'author-sample', title: 'Tác giả thử', type: 'ky-tai',
        data: { title: 'Tác giả thử', nationality: 'Việt Nam', bio: 'Thông tin tiểu sử có trong hồ sơ.', rightsStatus: 'public_domain' }
    }]);
    assert.equal(result.source, 'moc-native-grounded');
    assert.ok(result.meta.some(item => item.id === 'author-sample'));
    assert.deepEqual(result.evidenceIds, ['author-sample']);
    assert.match(result.answer, /Việt Nam/);
    assert.match(result.answer, /Thông tin tiểu sử/);
});

test('Production không khởi động hoặc import Wllama runtime', () => {
    const main = read('../js/main.js');
    const rag = read('../js/runtime/rag-engine.js');
    assert.doesNotMatch(main, /getSharedMocAI|llm-client\.js|Bắt đầu tải ngầm Mộc AI/);
    assert.doesNotMatch(rag, /getSharedMocAI|llm-client\.js|Wllama|Hugging Face|enrichContextWithAgents/);
    assert.match(rag, /getNativeMocCore/);
    assert.equal(RagEngine.isQuestion('Xin chào'), true);
});

test('Wllama client và worker được loại khỏi runtime', () => {
    assert.throws(() => read('../js/runtime/llm.worker.js'));
    assert.throws(() => read('../js/runtime/llm-client.js'));
});

test('Mộc style prompt declares one consistent identity and pronoun set', () => {
    const prompt = buildStyledSystemPrompt();
    assert.match(prompt, /Bạn là Mộc/);
    assert.match(prompt, /tự xưng.*"Mộc"/i);
    assert.doesNotMatch(prompt, /tự xưng là "Ta"/);
    assert.match(prompt, /một nhân cách duy nhất/);
    assert.match(prompt, /tò mò và ham học/);
    assert.match(prompt, /Chỉ dùng tiếng bập bẹ trong bài luyện nói/);
    assert.equal(Identity.pronouns.self, 'Mộc');
    assert.equal(Identity.pronouns.user, 'Bạn');
});

test('Mộc personality contract defines values and explicit non-human boundaries', () => {
    assert.equal(MOC_PERSONALITY.name, 'Mộc');
    assert.equal(MOC_PERSONALITY.personaCount, 1);
    assert.equal(MOC_PERSONALITY.selfReference, 'Mộc');
    assert.deepEqual(MOC_PERSONALITY.speechDevelopment.stages, ['babble', 'first_words', 'two_word_phrases', 'simple_sentences', 'natural_dialogue']);
    assert.equal(MOC_PERSONALITY.speechDevelopment.initialStage, 'babble');
    assert.equal(MOC_PERSONALITY.speechDevelopment.babbleScope, 'practice_only_not_factual_answers');
    assert.ok(MOC_PERSONALITY.traits.includes('chân thành, thẳng thắn'));
    assert.ok(MOC_PERSONALITY.boundaries.some(value => /không tự nhận là con người/i.test(value)));
    assert.ok(MOC_PERSONALITY.boundaries.some(value => value.includes('quan hệ phụ thuộc')));
});

test('Personality adapts to task without changing core values', () => {
    const technical = resolvePersonalityMode({ intent: 'programming', requestedDepth: 'deep' });
    const literary = resolvePersonalityMode({ intent: 'literature' });
    const emotional = resolvePersonalityMode({ intent: 'emotional' });
    assert.equal(technical.mode, 'single');
    assert.equal(literary.mode, 'single');
    assert.equal(emotional.mode, 'single');
    assert.equal(technical.personaCount, 1);
    assert.equal(technical.tone, literary.tone);
    assert.equal(technical.tone, emotional.tone);
    assert.equal(technical.taskFocus, 'technical');
    assert.match(buildRagStylePrompt({ intent: 'math', requestedDepth: 'deep' }), /một nhân cách/);
});

test('Output filter only rejects false human or dependency claims', () => {
    const safe = filterStyledOutput('Mộc có thể đánh giá cấu trúc lập luận dựa trên bằng chứng.');
    assert.equal(safe.wasFiltered, false);
    const unsafe = filterStyledOutput('Mộc là một con người và Bạn chỉ cần tin vào Mộc.');
    assert.equal(unsafe.wasFiltered, true);
    assert.match(unsafe.text, /hệ thống AI/);
});

test('Dialogue behavior is consistent and does not force ornamental follow-ups', () => {
    assert.equal(DialogueEngine.generateIntro('local-data', false), '');
    assert.equal(DialogueEngine.generateFollowUp({ source: 'local-data', answer: 'Kết quả.' }), '');
    assert.equal(DialogueEngine.generateOutro(), '');
    assert.match(DialogueEngine.generateFollowUp({ source: 'local-data', answer: 'Kết quả.' }, { includeFollowUp: true }), /Câu hỏi gợi mở/);
});
