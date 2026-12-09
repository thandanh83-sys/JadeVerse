import test from 'node:test';
import assert from 'node:assert/strict';
import { LanguageAdaptation, InputIntegrityGuard } from '../js/ai/language-adaptation.js';
import { InputUnderstanding } from '../js/ai/input-understanding.js';
import { SmartInputParser } from '../js/ai/smart-input-parser.js';

const BASE_QUERIES = [
    'Trăng trong Truyện Kiều được miêu tả như thế nào?',
    'Ánh trăng trong thơ Nguyễn Du',
    'Phân tích hình ảnh trăng trong thơ',
    'Trang sách trong tác phẩm văn học',
    'Thơ Xuân Diệu và Huy Cận',
    'Sử thi Việt Nam có đặc điểm gì?',
    'Mỹ thuật thời Lý',
    'Tác giả của Truyện Kiều là ai?',
    'Phân tích nhân vật Chí Phèo',
    'Tóm tắt tác phẩm Lão Hạc'
];

function buildInputMatrix() {
    const cases = [];
    const whitespace = ['', ' ', '  ', '\n', '\t', ' \n', '\u00a0', '   '];
    const punctuation = ['?', '？', '!', '.', '…', ' :', ' ;', ','];
    const wrappers = [
        value => value,
        value => value.toLowerCase(),
        value => value.replaceAll('?', ''),
        value => `“${value}”`,
        value => `<p>${value}</p>`,
        value => ` ${value} `,
        value => `${value} #input-check`,
        value => `${value} — Mộc`
    ];

    for (let seed = 0; seed < 100; seed++) {
        const base = BASE_QUERIES[seed % BASE_QUERIES.length];
        for (let variant = 0; variant < 100; variant++) {
            const left = whitespace[(seed + variant) % whitespace.length];
            const right = whitespace[(seed * 3 + variant) % whitespace.length];
            const mark = punctuation[(seed + variant * 3) % punctuation.length];
            const wrap = wrappers[(seed * 5 + variant) % wrappers.length];
            const unique = String(seed * 100 + variant).padStart(5, '0');
            const query = wrap(`${left}${base}${mark}${right} [case:${unique}]`);
            cases.push(query);
        }
    }

    return cases;
}

test('10,000-case input stability matrix: unique Vietnamese, punctuation, whitespace and markup variants', () => {
    const cases = buildInputMatrix();
    assert.equal(cases.length, 10_000);
    assert.equal(new Set(cases).size, 10_000, 'Every generated input must be unique');

    let checked = 0;
    for (const raw of cases) {
        const result = LanguageAdaptation.adapt(raw);
        assert.equal(result.inputEnvelope.raw, raw, `Original input changed at case ${checked}`);
        assert.equal(result.inputEnvelope.rawLength, raw.length, `Original length changed at case ${checked}`);
        assert.equal(InputIntegrityGuard.validate(result.inputEnvelope, raw).valid, true);
        assert.equal(Object.isFrozen(result.inputEnvelope), true);
        checked++;
    }

    assert.equal(checked, 10_000);
});

test('10,000-case matrix never turns the Vietnamese word “Trăng” into “Trang” in the preserved source', () => {
    const cases = buildInputMatrix();
    const moonCases = cases.filter(value => /trăng/i.test(value));
    assert.ok(moonCases.length >= 1_000);

    for (const [index, raw] of moonCases.entries()) {
        const result = LanguageAdaptation.adapt(raw);
        assert.match(result.inputEnvelope.raw, /trăng/i, `Lost diacritics in original source at moon case ${index}`);
        assert.doesNotMatch(result.inputEnvelope.raw, /Trang trong Truyện Kiều/i, `Unexpected source mutation at moon case ${index}`);
    }
});

test('End-to-end input understanding and parser preserve original Vietnamese text on representative matrix samples', () => {
    const cases = buildInputMatrix();
    const sampleIndexes = [0, 1, 7, 99, 100, 777, 1234, 2500, 4999, 7500, 9999];

    for (const index of sampleIndexes) {
        const raw = cases[index];
        const understood = InputUnderstanding.analyze(raw);
        const parsed = SmartInputParser.parse(raw);
        assert.equal(understood.inputEnvelope.raw, raw, `InputUnderstanding changed case ${index}`);
        assert.equal(parsed.inputEnvelope.raw, raw, `SmartInputParser changed case ${index}`);
        assert.equal(InputIntegrityGuard.validate(understood.inputEnvelope, raw).valid, true);
        assert.equal(InputIntegrityGuard.validate(parsed.inputEnvelope, raw).valid, true);
    }
});

test('Input integrity rejects altered candidates and accepts exact originals across 10,000 cases', () => {
    const cases = buildInputMatrix();
    for (let index = 0; index < cases.length; index++) {
        const envelope = InputIntegrityGuard.create(cases[index], cases[index], cases[index].toLowerCase());
        assert.equal(InputIntegrityGuard.validate(envelope, cases[index]).valid, true);
        assert.equal(
            InputIntegrityGuard.validate(envelope, cases[index] + ' ').code,
            'INPUT_MUTATION_DETECTED',
            `Mutation not detected at case ${index}`
        );
    }
});
