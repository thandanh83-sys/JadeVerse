import { GAME_MODE_BY_KEY } from "../game-modes.js";

const clean = value => typeof value === "string" ? value.trim() : "";
const normalize = value => clean(value).toLocaleLowerCase("vi");

export class GameQuestionAgent {
  constructor({ knowledgeAgent, distractorAgent, questionWriter = null, random = Math.random } = {}) {
    if (!knowledgeAgent || !distractorAgent) throw new TypeError("GameQuestionAgent requires knowledgeAgent and distractorAgent.");
    this.knowledgeAgent = knowledgeAgent;
    this.distractorAgent = distractorAgent;
    this.questionWriter = typeof questionWriter === "function" ? questionWriter : null;
    this.random = random;
  }

  async createCandidate(modeKey, difficulty = "easy") {
    const mode = GAME_MODE_BY_KEY[modeKey];
    if (!mode || mode.status !== "ready") {
      return { ok: false, code: "GAME_MODE_NOT_READY", mode: modeKey };
    }

    const pairs = this.knowledgeAgent.getVerifiedAuthorWorkPairs();
    const works = this.knowledgeAgent.getVerifiedWorks();
    if (!pairs.length || works.length < 4) {
      return { ok: false, code: "INSUFFICIENT_VERIFIED_DATA" };
    }

    const kind = modeKey === "mixed"
      ? (this.random() < 0.5 ? "guess-work" : (this.random() < 0.5 ? "guess-author" : "literature-quiz"))
      : modeKey;

    if (kind === "guess-author") return this.#authorQuestion(pairs, difficulty);
    if (kind === "guess-work") return this.#workQuestion(pairs, difficulty);
    return this.#quizQuestion(works, difficulty);
  }

  async #authorQuestion(pairs, difficulty) {
    const pair = pairs[Math.floor(this.random() * pairs.length)];
    const pool = [...new Set(pairs.map(item => item.authorName))];
    const options = this.distractorAgent.buildOptions(pair.authorName, pool);
    if (!options) return { ok: false, code: "INSUFFICIENT_DISTRACTORS" };
    const question = `Tác giả của tác phẩm “${pair.workTitle}” là ai?`;
    const draft = {
      ok: true,
      mode: "guess-author",
      difficulty,
      question,
      options,
      correctValue: pair.authorName,
      explanation: `Dữ liệu tác phẩm “${pair.workTitle}” ghi nhận tác giả ${pair.authorName} và trạng thái quy thuộc đã xác minh.`,
      sources: { workId: pair.workId, authorId: pair.authorId },
      evidence: [{ id: pair.workId, field: "author", value: pair.authorName }, { id: pair.workId, field: "authorshipStatus", value: "verified" }]
    };
    return this.#rewriteQuestion(draft);
  }

  async #workQuestion(pairs, difficulty) {
    const pair = pairs[Math.floor(this.random() * pairs.length)];
    const correct = pair.workTitle;
    const otherWorksBySameAuthor = new Set(
      pairs.filter(item => item.authorId === pair.authorId).map(item => item.workId)
    );
    const pool = this.knowledgeAgent.getVerifiedWorks()
      .filter(work => !otherWorksBySameAuthor.has(clean(work.id)))
      .map(work => clean(work.title));
    const options = this.distractorAgent.buildOptions(correct, pool);
    if (!options) return { ok: false, code: "INSUFFICIENT_DISTRACTORS" };
    const clue = `Tác phẩm nào sau đây được dữ liệu xác minh ghi nhận là của ${pair.authorName}?`;
    const draft = {
      ok: true,
      mode: "guess-work",
      difficulty,
      question: clue,
      options,
      correctValue: correct,
      explanation: `Hồ sơ “${correct}” liên kết với tác giả ${pair.authorName}; trạng thái quy thuộc tác giả đã xác minh.`,
      sources: { workId: pair.workId, authorId: pair.authorId },
      evidence: [{ id: pair.workId, field: "title", value: correct }, { id: pair.workId, field: "author", value: pair.authorName }, { id: pair.workId, field: "authorshipStatus", value: "verified" }]
    };
    return this.#rewriteQuestion(draft);
  }

  async #quizQuestion(works, difficulty) {
    const candidates = works.filter(work => {
      const genres = Array.isArray(work.the_loai) ? work.the_loai : [work.the_loai];
      return genres.some(value => clean(value));
    });
    if (!candidates.length) return { ok: false, code: "NO_VERIFIED_QUIZ_FACTS" };
    const work = candidates[Math.floor(this.random() * candidates.length)];
    const genres = Array.isArray(work.the_loai) ? work.the_loai.map(clean).filter(Boolean) : [clean(work.the_loai)].filter(Boolean);
    const correct = genres[0];
    const pool = works.flatMap(item => Array.isArray(item.the_loai) ? item.the_loai : [item.the_loai]).map(clean);
    const options = this.distractorAgent.buildOptions(correct, pool);
    if (!options) return { ok: false, code: "INSUFFICIENT_DISTRACTORS" };
    const draft = {
      ok: true,
      mode: "literature-quiz",
      difficulty,
      question: `Theo dữ liệu đã xác minh của Mộc, “${clean(work.title)}” thuộc thể loại nào?`,
      options,
      correctValue: correct,
      explanation: `Hồ sơ “${clean(work.title)}” ghi thể loại “${correct}”.`,
      sources: { workId: clean(work.id), authorId: clean(work.authorId) || null },
      evidence: [{ id: clean(work.id), field: "the_loai", value: correct }]
    };
    return this.#rewriteQuestion(draft);
  }

  async #rewriteQuestion(draft) {
    if (!this.questionWriter) return draft;
    try {
      const rewritten = await this.questionWriter({
        mode: draft.mode,
        difficulty: draft.difficulty,
        question: draft.question,
        evidence: draft.evidence
      });
      if (typeof rewritten === "string" && rewritten.trim()) {
        return { ...draft, question: rewritten.trim() };
      }
    } catch {
      // A model failure must not invalidate the evidence-grounded template.
    }
    return draft;
  }
}
