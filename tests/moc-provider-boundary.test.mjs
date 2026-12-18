import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const runtimeFiles = [
    '../js/runtime/moc-core.js',
    '../js/runtime/rag-engine.js',
    '../js/runtime/README.md'
];

test('Mộc Native Runtime stays independent from Gemini/Groq development APIs', () => {
    const sources = runtimeFiles.map(path =>
        readFileSync(new URL(path, import.meta.url), 'utf8')
    );
    const runtimeSource = sources.join('\n');

    assert.doesNotMatch(
        runtimeSource,
        /GEMINI_API_KEY|GROQ_API_KEY|generativelanguage\.googleapis\.com|api\.groq\.com|GeminiAgent|GroqAgent/,
        'Runtime Mộc must not import or call development-only Gemini/Groq APIs.'
    );
    assert.match(
        sources[2],
        /không dùng mô hình trọng số, runtime suy luận bên thứ ba, API AI hoặc máy chủ suy luận/i,
        'Runtime documentation must preserve the native/offline architecture boundary.'
    );
});
