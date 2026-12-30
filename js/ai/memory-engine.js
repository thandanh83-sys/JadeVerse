import { normalizeRouteText } from '../utils.js';

/**
 * Ngọc Thanh — local conversation memory.
 * Storage is best-effort: private browsing, quota limits or disabled storage
 * must never prevent the assistant from answering.
 */
const MEMORY_KEY = 'vandao_memory_v2';
const LEGACY_MEMORY_KEY = 'vandao_ai_memory';
const MAX_HISTORY = 10;
const MAX_LESSONS = 50;
const MAX_GAPS = 100;
const MAX_TEXT = 20000;
const emptyData = () => ({ history: [], lessons: [], gaps: [] });
const asText = (value, limit = MAX_TEXT) => String(value ?? '').slice(0, limit);
const isAuthorEntityId = value => {
  const id = String(value ?? '').toLowerCase();
  return id.startsWith('tac-gia') || id.startsWith('author-') || id === 'author';
};

export const MemoryEngine = {
  saveTurn(query, result, context = {}) {
    if (!result || typeof result !== 'object') return false;
    const data = this._loadData();
    const targetEntityId = typeof context?.targetEntity?.id === 'string'
      ? context.targetEntity.id.trim()
      : (typeof result.contextEntityId === 'string' ? result.contextEntityId.trim() : '');
    const targetEntityGroup = typeof context?.targetEntity?.group === 'string'
      ? context.targetEntity.group.trim()
      : (typeof result.contextEntityGroup === 'string' ? result.contextEntityGroup.trim() : '');
    const evidenceEntities = Array.isArray(result.meta)
      ? result.meta.filter(item => item && item.id != null).slice(0, 30).map(item => asText(item.id, 200))
      : [];
    const entities = [...new Set([targetEntityId, ...evidenceEntities].filter(Boolean))];

    data.history.push({
      query: asText(query, 5000),
      answer: asText(result.answer ?? result.commentary ?? '', MAX_TEXT),
      entities,
      targetEntity: targetEntityId || null,
      targetEntityGroup: targetEntityGroup || null,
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

    // Mộc persists the completed turn before rendering. RAG resolves before persistence.
    const offset = options && options.excludeLatest === true ? 2 : 1;
    const lastTurn = data.history[data.history.length - offset];
    if (!lastTurn) return null;

    const isPronounRef = /(^|\s)(no|ong ay|ba ay|co ay|anh ay|chi ay|cu|thi nhan|tac pham (?:nay|do|ay|vua neu|noi tren|tren)|tac gia (?:nay|do|ay|vua neu|noi tren|tren)|bai tho (?:nay|do|ay|vua neu|noi tren|tren)|thi pham (?:nay|do|ay|vua neu|noi tren|tren)|noi dung (?:nay|do|ay|vua neu|noi tren)|van ban (?:nay|do|ay)|nhan vat (?:nay|do|ay)|nguoi (?:nay|do|ay)|doan (?:nay|do|ay|vua roi)|cau (?:nay|do|ay|vua roi))(?=\s|$)/.test(query);

    const asksWorksByRememberedAuthor = /(?:^|\s)(?:(?:da\s+)?(?:viet|sang tac)\s+(?:(?:nhung|cac)\s+)?tac pham\s+(?:nao|gi)|(?:cac|nhung)\s+tac pham\s+(?:nao|gi)|liet ke\s+tac pham)(?=\s|$)/.test(query);
    const isEllipticalRef = /(^|\s)(viet (?:vao|nam|thoi|khi nao|bao gio|nam bao nhieu)|thuoc (?:thoi ky|thoi dai|the loai|phong trao)|co (?:nhung|cac) tac pham (?:nao|gi) (?:khac|nua)|con (?:ai|tac pham|bai tho) (?:nao|gi) (?:khac|cung thoi|nua)|but phap (?:chinh|la gi|the nao)|y nghia (?:nhan de|la gi|the nao)|hoan canh (?:sang tac|ra doi)|sinh nam bao nhieu|mat nam bao nhieu|que o dau|noi niem (?:gi|nhu the nao)|hinh tuong (?:trong do|trong bai)|so sanh voi)(?=\s|$)/.test(query);

    if (!isPronounRef && !isEllipticalRef && !asksWorksByRememberedAuthor) return null;
    if (!Array.isArray(lastTurn.entities) || !lastTurn.entities.length) return null;

    const wantsAuthor = /(?:^|\s)(?:tac gia|nha tho|nha van|ong ay|ba ay|cu|thi nhan|sinh nam|mat nam|que o dau)(?=\s|$)/.test(query)
      || asksWorksByRememberedAuthor;
    const wantsWork = /(?:^|\s)(?:tac pham|bai tho|thi pham|doan nay|cau nay|y nghia nhan de|hoan canh sang tac)(?=\s|$)/.test(query);
    let selectedEntity = null;

    if (wantsAuthor) {
      const rememberedAuthor = isAuthorEntityId(lastTurn.targetEntity) ? lastTurn.targetEntity : null;
      const authors = lastTurn.entities.filter(isAuthorEntityId);
      selectedEntity = rememberedAuthor || (authors.length === 1 ? authors[0] : null);
    } else if (wantsWork) {
      const rememberedWork = lastTurn.targetEntityGroup === 'tinh-hoa'
        && typeof lastTurn.targetEntity === 'string'
        && lastTurn.targetEntity.trim()
        ? lastTurn.targetEntity
        : null;
      const works = lastTurn.entities.filter(id => !isAuthorEntityId(id));
      selectedEntity = rememberedWork || (works.length === 1 ? works[0] : null);
    } else {
      const rememberedTarget = typeof lastTurn.targetEntity === 'string'
        && lastTurn.targetEntity.trim()
        && lastTurn.entities.includes(lastTurn.targetEntity)
        ? lastTurn.targetEntity
        : null;
      // Never select the first result when the preceding turn contains multiple
      // candidates and no typed focal entity was persisted.
      selectedEntity = rememberedTarget || (lastTurn.entities.length === 1 ? lastTurn.entities[0] : null);
    }

    // An explicit entity-type reference with no unique matching ID stays unresolved.
    if (!selectedEntity) return null;

        return {
      targetEntity: selectedEntity,
      previousQuery: lastTurn.query,
      entities: lastTurn.entities,
      isFollowUp: true
    };
  },

  getData() {
    return this._loadData();
  },

  clear() {
    if (typeof localStorage === 'undefined') return false;
    let cleared = true;
    // Remove both generations so a retained legacy backup cannot resurrect
    // conversation history after the user explicitly clears local memory.
    for (const key of [MEMORY_KEY, LEGACY_MEMORY_KEY]) {
      try {
        localStorage.removeItem(key);
      } catch {
        cleared = false;
      }
    }
    return cleared;
  },

  _loadData() {
    try {
      if (typeof localStorage === 'undefined') return emptyData();
      const raw = localStorage.getItem(MEMORY_KEY);
      if (raw) {
        let parsed = null;
        try {
          parsed = JSON.parse(raw);
        } catch {
          // A damaged v2 entry must not hide a still-preserved legacy backup.
        }
        // A short-lived legacy build stored the history array under the v2 key.
        if (Array.isArray(parsed)) {
          const migrated = this._migrateLegacyHistory(parsed);
          this._saveData(migrated);
          return migrated;
        }
        if (parsed && typeof parsed === 'object') {
          return {
            history: Array.isArray(parsed.history) ? parsed.history.filter(item => item && typeof item === 'object' && !Array.isArray(item)).slice(-MAX_HISTORY) : [],
            lessons: Array.isArray(parsed.lessons) ? parsed.lessons.filter(item => item && typeof item === 'object' && !Array.isArray(item)).slice(-MAX_LESSONS) : [],
            gaps: Array.isArray(parsed.gaps) ? parsed.gaps.filter(item => typeof item === 'string').slice(-MAX_GAPS) : []
          };
        }
      }

      // Migrate the original array-only browser store. Remove the legacy key
      // only after the v2 write succeeds, so quota/private-mode failures never
      // destroy the only surviving copy. This is also the recovery path for
      // malformed or otherwise unusable v2 data.
      const legacyRaw = localStorage.getItem(LEGACY_MEMORY_KEY);
      if (!legacyRaw) return emptyData();
      let legacy;
      try {
        legacy = JSON.parse(legacyRaw);
      } catch {
        return emptyData();
      }
      if (!Array.isArray(legacy)) return emptyData();
      const migrated = this._migrateLegacyHistory(legacy);
      if (this._saveData(migrated)) localStorage.removeItem(LEGACY_MEMORY_KEY);
      return migrated;
    } catch {
      return emptyData();
    }
  },

  _migrateLegacyHistory(history) {
    const migratedHistory = history
      .filter(item => item && typeof item === 'object' && !Array.isArray(item))
      .slice(-MAX_HISTORY)
      .map(item => {
        const entities = Array.isArray(item.entities)
          ? [...new Set(item.entities
            .filter(value => typeof value === 'string' && value.trim())
            .map(value => asText(value.trim(), 200)))]
          : [];
        return {
          query: asText(item.query, 5000),
          answer: asText(item.answer, MAX_TEXT),
          entities,
          targetEntity: entities.length === 1 ? entities[0] : null,
          targetEntityGroup: null,
          timestamp: Number.isFinite(item.timestamp) && item.timestamp > 0
            ? item.timestamp
            : 0
        };
      });
    return { history: migratedHistory, lessons: [], gaps: [] };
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
