import { normalizeRouteText } from '../utils.js';

/**
 * Văn Hiến — local conversation memory.
 * Storage is best-effort: private browsing, quota limits or disabled storage
 * must never prevent the assistant from answering.
 */
const MEMORY_KEY = 'vandao_memory_v2';
const MAX_HISTORY = 10;
const MAX_LESSONS = 50;
const MAX_GAPS = 100;
const MAX_TEXT = 20000;
const emptyData = () => ({ history: [], lessons: [], gaps: [] });
const asText = (value, limit = MAX_TEXT) => String(value ?? '').slice(0, limit);

export const MemoryEngine = {
  saveTurn(query, result) {
    if (!result || typeof result !== 'object') return false;
    const data = this._loadData();
    const entities = Array.isArray(result.meta)
      ? result.meta.filter(item => item && item.id != null).slice(0, 30).map(item => asText(item.id, 200))
      : [];

    data.history.push({
      query: asText(query, 5000),
      answer: asText(result.answer ?? result.commentary ?? '', MAX_TEXT),
      entities,
      timestamp: Date.now()
    });
    if (data.history.length > MAX_HISTORY) data.history.splice(0, data.history.length - MAX_HISTORY);
    return this._saveData(data);
  },

  learnLesson(topic, lessonContent) {
    const data = this._loadData();
    data.lessons.push({
      topic: asText(topic, 500),
      content: asText(lessonContent, MAX_TEXT),
      timestamp: Date.now()
    });
    if (data.lessons.length > MAX_LESSONS) data.lessons.splice(0, data.lessons.length - MAX_LESSONS);
    return this._saveData(data);
  },

  logKnowledgeGap(query) {
    const value = asText(query, 5000).trim();
    if (!value) return false;
    const data = this._loadData();
    if (!data.gaps.includes(value)) data.gaps.push(value);
    if (data.gaps.length > MAX_GAPS) data.gaps.splice(0, data.gaps.length - MAX_GAPS);
    return this._saveData(data);
  },

  resolveContext(cleanQuery, options = {}) {
    const query = normalizeRouteText(asText(cleanQuery, 5000));
    const data = this._loadData();
    if (!data.history.length) return null;
    // In the render phase the current turn has already been persisted by
    // MasterAI. Skip it so dialogue context always refers to the prior turn.
    const offset = options && options.excludeLatest === true ? 2 : 1;
    const lastTurn = data.history[data.history.length - offset];
    if (!lastTurn) return null;
    if (/(^|\s)(no|ong ay|ba ay|co ay|anh ay|chi ay|tac pham (?:nay|do|ay|vua neu|noi tren)|tac gia (?:nay|do|ay|vua neu|noi tren)|bai tho (?:nay|do|ay|vua neu|noi tren)|noi dung (?:nay|do|ay|vua neu|noi tren)|van ban (?:nay|do|ay)|nhan vat (?:nay|do|ay)|nguoi (?:nay|do|ay))(?=\s|$)/.test(query)) {
      if (Array.isArray(lastTurn.entities) && lastTurn.entities.length) {
        return {
          targetEntity: lastTurn.entities[0],
          previousQuery: lastTurn.query
        };
      }
    }
    return null;
  },

  getData() {
    return this._loadData();
  },

  _loadData() {
    try {
      if (typeof localStorage === 'undefined') return emptyData();
      const raw = localStorage.getItem(MEMORY_KEY);
      if (!raw) return emptyData();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return emptyData();
      return {
        history: Array.isArray(parsed.history) ? parsed.history.filter(item => item && typeof item === 'object' && !Array.isArray(item)).slice(-MAX_HISTORY) : [],
        lessons: Array.isArray(parsed.lessons) ? parsed.lessons.filter(item => item && typeof item === 'object' && !Array.isArray(item)).slice(-MAX_LESSONS) : [],
        gaps: Array.isArray(parsed.gaps) ? parsed.gaps.filter(item => typeof item === 'string').slice(-MAX_GAPS) : []
      };
    } catch {
      return emptyData();
    }
  },

  _saveData(data) {
    try {
      if (typeof localStorage === 'undefined') return false;
      localStorage.setItem(MEMORY_KEY, JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }
};
