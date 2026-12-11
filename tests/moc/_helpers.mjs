// Shared real-runtime boot helper for the focused Mộc tests.
// Mirrors the boot sequence in tests/moc-100-real-answers.test.mjs.
// All questions reach MocAI.dispatch(); this helper does not mock answers.
import { readFileSync } from 'node:fs';
import { dirname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { APP_DATA, STATE } from '../../js/config.js';
import { VDSearchEngine } from '../../js/search.js';
import { DataHub } from '../../js/network/data-hub.js';
import { MocAI } from '../../js/ai/moc-master.js';
import { MemoryEngine } from '../../js/ai/memory-engine.js';
import { SmartInputParser } from '../../js/ai/smart-input-parser.js';
import { getNativeMocCore } from '../../js/runtime/moc-core.js';
import { RagEngine } from '../../js/runtime/rag-engine.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const readJson = path => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(String(key)) ?? null,
    setItem: (key, value) => values.set(String(key), String(value)),
    removeItem: key => values.delete(String(key)),
    clear: () => values.clear()
  };
}

function repoFetch(url) {
  const relative = String(url ?? '').replace(/^\.\//, '').split(/[?#]/, 1)[0];
  const target = normalize(resolve(ROOT, relative));
  if (!target.startsWith(ROOT + '/') || target === ROOT) {
    return { ok: false, status: 404, async json() { throw new Error('404 ' + relative); }, async text() { return ''; } };
  }
  try {
    const body = readFileSync(target, 'utf8');
    return { ok: true, status: 200, async json() { return JSON.parse(body); }, async text() { return body; } };
  } catch {
    return { ok: false, status: 404, async json() { throw new Error('404 ' + relative); }, async text() { return ''; } };
  }
}

let bootPromise;

async function bootMoc() {
  if (bootPromise) return bootPromise;
  bootPromise = (async () => {
    const works = readJson('data/data-tac-pham.json');
    const authors = readJson('data/data-tac-gia.json');
    const theory = readJson('data/data-ly-thuyet.json');
    const genres = readJson('data/data-tu-dien-the-loai.json');
    const categories = readJson('data/data-the-loai.json');
    const quotes = readJson('data/data-danh-ngon.json');
    const prompts = readJson('data/contemplative-prompts.json');
    const fortune = readJson('data/data-van-khi.json');

    Object.assign(APP_DATA, {
      WORKS_DATA: works, AUTHOR_DATA: authors, THEORY_DATA: theory,
      THE_LOAI_DATA: genres, CATEGORY_NAMES: categories, QUOTES_DATA: quotes,
      CONTEMPLATIVE_PROMPTS: prompts, FORTUNE_CONFIG: fortune.config || {},
      FORTUNE_ADVICE: fortune.advice || {}
    });

    STATE.GLOBAL_INDEX.clear();
    STATE.GLOBAL_INDEX_BY_KEY.clear();
    STATE.GLOBAL_RECORDS.length = 0;
    const addRecords = (items, group) => {
      for (const item of items) {
        if (!item?.id || (!item.title && !item.name)) continue;
        const key = group + ':' + item.id;
        if (STATE.GLOBAL_INDEX_BY_KEY.has(key)) continue;
        const record = { key, id: item.id, group, type: group, data: item };
        STATE.GLOBAL_INDEX_BY_KEY.set(key, record);
        STATE.GLOBAL_RECORDS.push(record);
        if (!STATE.GLOBAL_INDEX.has(item.id)) STATE.GLOBAL_INDEX.set(item.id, record);
      }
    };
    addRecords(theory, 'triet-thuyet');
    addRecords(authors, 'ky-tai');
    addRecords(works, 'tinh-hoa');
    addRecords(genres, 'the-loai');

    globalThis.localStorage = memoryStorage();
    globalThis.fetch = async url => repoFetch(url);

    MocAI.registerSystemModule('data-hub', DataHub, {
      path: 'js/network/data-hub.js', layer: 'data',
      phases: ['boot', 'data-ready'], methods: MocAI.getSystemCapabilityMethods('data-hub')
    });
    MocAI.registerSystemModule('search', VDSearchEngine, {
      path: 'js/search.js', layer: 'search', dependencies: ['data-hub'],
      phases: ['data-ready'], methods: MocAI.getSystemCapabilityMethods('search')
    });
    MocAI.registerSystemModule('moc-memory', MemoryEngine, {
      path: 'js/ai/memory-engine.js', layer: 'memory', phases: ['boot'],
      methods: MocAI.getSystemCapabilityMethods('moc-memory')
    });
    MocAI.registerSystemModule('moc-input', {
      parse: (...args) => SmartInputParser.parse(...args),
      analyze: (...args) => import('../../js/ai/input-understanding.js')
        .then(module => module.InputUnderstanding.analyze(...args))
    }, {
      path: 'js/ai/smart-input-parser.js', layer: 'input',
      dependencies: ['moc-memory', 'data-hub'], phases: ['data-ready'],
      methods: MocAI.getSystemCapabilityMethods('moc-input')
    });
    MocAI.registerSystemModule('moc-native-core', getNativeMocCore(), {
      path: 'js/runtime/moc-core.js', layer: 'runtime', phases: ['boot'],
      methods: MocAI.getSystemCapabilityMethods('moc-native-core')
    });
    MocAI.registerSystemModule('moc-rag', new RagEngine(), {
      path: 'js/runtime/rag-engine.js', layer: 'retrieval',
      dependencies: ['data-hub', 'moc-native-core'], phases: ['data-ready'],
      methods: MocAI.getSystemCapabilityMethods('moc-rag')
    });

    await MocAI.coordinateSystem('boot');
    await MocAI.coordinateSystem('data-ready');
    await MocAI.prepareSearchIndex();
    return { works, authors };
  })();
  try {
    return await bootPromise;
  } catch (error) {
    bootPromise = null;
    throw error;
  }
}

export async function loadMoc() {
  await bootMoc();
  return { fn: MocAI.dispatch.bind(MocAI), name: 'MocAI.dispatch' };
}

export async function ask(question, options = {}) {
  const { fn } = await loadMoc();
  MemoryEngine.clear();
  const started = performance.now();
  const requestContext = options.requestContext
    || MocAI.createRequestContext(question, { signal: options.signal });
  const dispatchOptions = { ...options, requestContext };
  delete dispatchOptions.requestContext;
  try {
    const result = await fn(question, dispatchOptions);
    return { ok: true, result, elapsed: performance.now() - started, requestContext };
  } catch (error) {
    return {
      ok: false,
      error: { name: error?.name || 'Error', message: error?.message || String(error), code: error?.code || null },
      elapsed: performance.now() - started,
      requestContext
    };
  }
}

export function loadQuestions() {
  return readJson('tests/moc/fixtures/questions.json').questions;
}

export function extractText(result) {
  if (typeof result === 'string') return result;
  return result?.answer ?? result?.text ?? result?.detail ?? '';
}

export function repositoryRoot() {
  return ROOT;
}
